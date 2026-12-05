import { bodyLimit } from "hono/body-limit";
import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { streamSSE } from "hono/streaming";
import { z } from "zod";
import { eq, and, desc, sql as expr } from "drizzle-orm";
import {
  db,
  sql,
  projects,
  members,
  repositories,
  pipelines,
  builds,
  logs,
  artifacts,
  auditLogs,
  user,
} from "@buildgrid/db";
import { auth } from "@buildgrid/auth";
import { env } from "@buildgrid/config";
import {
  can,
  pipelineSchema,
  defaultPipeline,
  repositoryUrl,
  branchSchema,
  terminal,
} from "@buildgrid/shared";
import { enqueue } from "@buildgrid/pipeline-engine";
import { latestCommit, verifyPublicRepository } from "./services/github";
import { resolve, sep } from "node:path";
export const app = new Hono<{ Variables: { userId: string } }>();
app.use("*", secureHeaders());
app.use("/api/*", bodyLimit({ maxSize: 65536 }));
app.onError((err, c) => {
  if (err instanceof HTTPException)
    return c.json({ error: err.message }, err.status);
  if (err instanceof z.ZodError)
    return c.json({ error: "Validation failed", issues: err.issues }, 400);
  console.error(
    JSON.stringify({ level: "error", message: err.message, path: c.req.path }),
  );
  return c.json({ error: "Request failed; check server logs" }, 500);
});
app.get("/api/health", async (c) => {
  try {
    await sql`SELECT 1`;
    return c.json({ status: "ok" });
  } catch {
    return c.json({ status: "database unavailable" }, 503);
  }
});
app.all("/api/auth/*", (c) => auth.handler(c.req.raw));
app.use("/api/*", async (c, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(c.req.method) &&
    c.req.header("origin") !== env.APP_URL
  )
    throw new HTTPException(403, { message: "Untrusted origin" });
  const session = await auth.api.getSession({ headers: c.req.raw.headers });
  if (!session) throw new HTTPException(401, { message: "Sign in required" });
  c.set("userId", session.user.id);
  await next();
});
// Per-user minute buckets; expired entries are removed to bound memory.
const buckets = new Map<string, { count: number; until: number }>();
app.use("/api/*", async (c, next) => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.until < now) buckets.delete(k);
  const key = c.get("userId");
  const bucket = buckets.get(key) || { count: 0, until: now + 60000 };
  buckets.set(key, bucket);
  if (++bucket.count > 120)
    throw new HTTPException(429, { message: "Rate limit exceeded" });
  await next();
});
async function access(
  projectId: string,
  userId: string,
  action: "read" | "build" | "manage" = "read",
) {
  const [m] = await db
    .select()
    .from(members)
    .where(and(eq(members.projectId, projectId), eq(members.userId, userId)));
  if (!m || !can(m.role, action))
    throw new HTTPException(404, { message: "Project not found" });
  return m;
}
async function audit(userId: string, projectId: string, action: string) {
  await db.insert(auditLogs).values({ userId, projectId, action });
}
app.get("/api/projects", async (c) =>
  c.json(
    await db
      .select({
        id: projects.id,
        name: projects.name,
        description: projects.description,
        archived: projects.archived,
        role: members.role,
      })
      .from(projects)
      .innerJoin(
        members,
        and(
          eq(members.projectId, projects.id),
          eq(members.userId, c.get("userId")),
        ),
      )
      .orderBy(desc(projects.createdAt)),
  ),
);
app.post("/api/projects", async (c) => {
  const input = z
    .object({
      name: z.string().trim().min(1).max(80),
      description: z.string().max(500).default(""),
    })
    .parse(await c.req.json());
  const id = crypto.randomUUID();
  await db.transaction(async (tx) => {
    await tx
      .insert(projects)
      .values({ id, ...input, ownerId: c.get("userId") });
    await tx.insert(members).values({
      id: crypto.randomUUID(),
      projectId: id,
      userId: c.get("userId"),
      role: "OWNER",
    });
    await tx.insert(pipelines).values({
      id: crypto.randomUUID(),
      projectId: id,
      config: defaultPipeline,
    });
    await tx.insert(auditLogs).values({
      userId: c.get("userId"),
      projectId: id,
      action: "project.created",
    });
  });
  return c.json({ id }, 201);
});
app.get("/api/projects/:id", async (c) => {
  const id = c.req.param("id");
  const m = await access(id, c.get("userId"));
  const [project] = await db.select().from(projects).where(eq(projects.id, id));
  const [repository] = await db
    .select()
    .from(repositories)
    .where(eq(repositories.projectId, id));
  const [pipeline] = await db
    .select()
    .from(pipelines)
    .where(eq(pipelines.projectId, id));
  return c.json({
    project,
    repository: repository ?? null,
    pipeline,
    role: m.role,
  });
});
app.patch("/api/projects/:id", async (c) => {
  const id = c.req.param("id");
  await access(id, c.get("userId"), "manage");
  const data = z
    .object({
      name: z.string().trim().min(1).max(80).optional(),
      description: z.string().max(500).optional(),
      archived: z.boolean().optional(),
    })
    .parse(await c.req.json());
  await db.update(projects).set(data).where(eq(projects.id, id));
  await audit(c.get("userId"), id, "project.updated");
  return c.json({ ok: true });
});
app.put("/api/projects/:id/repository", async (c) => {
  const id = c.req.param("id");
  await access(id, c.get("userId"), "manage");
  const data = z
    .object({
      url: repositoryUrl,
      branch: branchSchema,
      approved: z.literal(true),
      polling: z.boolean().default(false),
    })
    .parse(await c.req.json());
  await verifyPublicRepository(data.url);
  await latestCommit(data.url, data.branch);
  await db
    .insert(repositories)
    .values({ id: crypto.randomUUID(), projectId: id, ...data })
    .onConflictDoUpdate({
      target: repositories.projectId,
      set: { ...data, lastCommit: null },
    });
  await audit(c.get("userId"), id, "repository.approved");
  return c.json({ ok: true });
});
app.get("/api/projects/:id/commit", async (c) => {
  await access(c.req.param("id"), c.get("userId"));
  const [r] = await db
    .select()
    .from(repositories)
    .where(eq(repositories.projectId, c.req.param("id")));
  if (!r) throw new HTTPException(404);
  return c.json(await latestCommit(r.url, r.branch));
});
app.put("/api/projects/:id/pipeline", async (c) => {
  const id = c.req.param("id");
  await access(id, c.get("userId"), "manage");
  const config = pipelineSchema.parse(await c.req.json());
  await db
    .update(pipelines)
    .set({ config, updatedAt: new Date() })
    .where(eq(pipelines.projectId, id));
  await audit(c.get("userId"), id, "pipeline.updated");
  return c.json({ config });
});
app.get("/api/projects/:id/members", async (c) => {
  await access(c.req.param("id"), c.get("userId"));
  return c.json(
    await db
      .select({
        id: members.id,
        userId: user.id,
        name: user.name,
        email: user.email,
        role: members.role,
      })
      .from(members)
      .innerJoin(user, eq(user.id, members.userId))
      .where(eq(members.projectId, c.req.param("id"))),
  );
});
app.post("/api/projects/:id/members", async (c) => {
  const id = c.req.param("id");
  await access(id, c.get("userId"), "manage");
  const data = z
    .object({
      email: z.string().trim().toLowerCase().pipe(z.email()),
      role: z.enum(["DEVELOPER", "VIEWER"]),
    })
    .parse(await c.req.json());
  const [u] = await db.select().from(user).where(eq(user.email, data.email));
  if (!u)
    throw new HTTPException(400, { message: "Teammate must register first" });
  const [existing] = await db
    .select()
    .from(members)
    .where(and(eq(members.projectId, id), eq(members.userId, u.id)));
  if (existing?.role === "OWNER")
    throw new HTTPException(400, { message: "Owner role cannot be changed" });
  await db
    .insert(members)
    .values({
      id: crypto.randomUUID(),
      projectId: id,
      userId: u.id,
      role: data.role,
    })
    .onConflictDoUpdate({
      target: [members.projectId, members.userId],
      set: { role: data.role },
    });
  await audit(c.get("userId"), id, "member.updated");
  return c.json({ ok: true });
});
app.delete("/api/projects/:id/members/:memberId", async (c) => {
  const id = c.req.param("id");
  await access(id, c.get("userId"), "manage");
  await db
    .delete(members)
    .where(
      and(
        eq(members.projectId, id),
        eq(members.id, c.req.param("memberId")),
        expr`${members.role} != 'OWNER'`,
      ),
    );
  await audit(c.get("userId"), id, "member.removed");
  return c.json({ ok: true });
});
app.post("/api/projects/:id/builds", async (c) => {
  const id = c.req.param("id");
  await access(id, c.get("userId"), "build");
  const [r] = await db
    .select()
    .from(repositories)
    .where(eq(repositories.projectId, id));
  if (!r)
    throw new HTTPException(400, { message: "Register a repository first" });
  try {
    const commit = await latestCommit(r.url, r.branch);
    const buildId = await enqueue(id, commit.sha);
    await audit(c.get("userId"), id, "build.queued");
    return c.json({ id: buildId }, 201);
  } catch (e) {
    throw new HTTPException(409, {
      message: e instanceof Error ? e.message : "Build scheduling failed",
    });
  }
});
app.get("/api/builds", async (c) =>
  c.json(
    await sql`SELECT b.id,b.project_id AS "projectId",p.name AS "projectName",b.status,b.commit_sha AS "commitSha",b.branch,b.created_at AS "createdAt",b.started_at AS "startedAt",b.finished_at AS "finishedAt",b.estimated_cost AS "estimatedCost" FROM builds b JOIN project_members m ON m.project_id=b.project_id JOIN projects p ON p.id=b.project_id WHERE m.user_id=${c.get("userId")} ORDER BY b.created_at DESC LIMIT 100`,
  ),
);
async function buildAccess(
  id: string,
  uid: string,
  action: "read" | "build" = "read",
) {
  const [b] = await db.select().from(builds).where(eq(builds.id, id));
  if (!b) throw new HTTPException(404);
  await access(b.projectId, uid, action);
  return b;
}
app.get("/api/builds/:id", async (c) => {
  const b = await buildAccess(c.req.param("id"), c.get("userId"));
  const stepRows =
    await sql`SELECT * FROM build_steps WHERE build_id=${b.id} ORDER BY position`;
  return c.json({
    build: b,
    steps: stepRows,
    artifacts: await db
      .select()
      .from(artifacts)
      .where(eq(artifacts.buildId, b.id)),
  });
});
app.post("/api/builds/:id/cancel", async (c) => {
  const b = await buildAccess(c.req.param("id"), c.get("userId"), "build");
  await sql`UPDATE builds SET cancel_requested=true,status=CASE WHEN status='QUEUED' THEN 'CANCELLED'::build_status ELSE status END,finished_at=CASE WHEN status='QUEUED' THEN now() ELSE finished_at END WHERE id=${b.id} AND status NOT IN ('SUCCESS','FAILED','CANCELLED','TIMED_OUT')`;
  await audit(c.get("userId"), b.projectId, "build.cancel_requested");
  return c.json({ ok: true });
});
app.get("/api/builds/:id/logs", async (c) => {
  const b = await buildAccess(c.req.param("id"), c.get("userId"));
  const cursor = z.coerce
    .number()
    .int()
    .nonnegative()
    .parse(c.req.query("after") || 0);
  const rows =
    await sql`SELECT * FROM build_logs WHERE build_id=${b.id} AND id>${cursor} ORDER BY id LIMIT 500`;
  if (c.req.query("download"))
    return new Response(
      rows.map((r) => `${r.created_at} ${r.message}`).join("\n"),
      {
        headers: {
          "Content-Type": "text/plain",
          "Content-Disposition": 'attachment; filename="build.log"',
        },
      },
    );
  return c.json(rows);
});
app.get("/api/builds/:id/events", async (c) => {
  const b = await buildAccess(c.req.param("id"), c.get("userId"));
  let cursor = z.coerce
    .number()
    .int()
    .nonnegative()
    .parse(c.req.header("last-event-id") || c.req.query("after") || 0);
  return streamSSE(c, async (stream) => {
    while (!stream.aborted) {
      const rows =
        await sql`SELECT * FROM build_logs WHERE build_id=${b.id} AND id>${cursor} ORDER BY id LIMIT 500`;
      for (const row of rows) {
        await stream.writeSSE({
          event: "log",
          id: String(row.id),
          data: JSON.stringify(row),
        });
        cursor = Number(row.id);
      }
      const [state] = await db
        .select({ status: builds.status })
        .from(builds)
        .where(eq(builds.id, b.id));
      await stream.writeSSE({ event: "status", data: JSON.stringify(state) });
      if (state && terminal.has(state.status) && rows.length < 500) break;
      await stream.sleep(1500);
    }
  });
});
app.get("/api/artifacts/:id/download", async (c) => {
  const [a] = await db
    .select()
    .from(artifacts)
    .where(eq(artifacts.id, c.req.param("id")));
  if (!a || a.expiresAt < new Date()) throw new HTTPException(404);
  await buildAccess(a.buildId, c.get("userId"));
  const root = resolve(env.ARTIFACT_ROOT);
  const path = resolve(root, a.storageKey);
  if (!path.startsWith(root + sep)) throw new HTTPException(403);
  const file = Bun.file(path);
  if (!(await file.exists())) throw new HTTPException(404);
  const data = await file.arrayBuffer();
  if (new Bun.CryptoHasher("sha256").update(data).digest("hex") !== a.sha256)
    throw new HTTPException(409, {
      message: "Artifact integrity check failed",
    });
  return new Response(data, {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${a.name.replace(/[^a-zA-Z0-9_.-]/g, "_")}"`,
    },
  });
});
app.get("/api/analytics", async (c) => {
  const [row] =
    await sql`SELECT count(*)::int AS total,count(*) FILTER(WHERE status='SUCCESS')::int AS successful,count(*) FILTER(WHERE status IN ('FAILED','TIMED_OUT'))::int AS failed,coalesce(avg(extract(epoch FROM finished_at-started_at)),0)::float AS "averageDuration",coalesce(avg(extract(epoch FROM started_at-created_at)),0)::float AS "averageQueue",coalesce(sum(estimated_cost),0)::float AS "estimatedCost" FROM builds WHERE project_id IN (SELECT project_id FROM project_members WHERE user_id=${c.get("userId")})`;
  const daily =
    await sql`SELECT to_char(created_at AT TIME ZONE 'UTC','YYYY-MM-DD') AS day,count(*)::int AS builds,count(*) FILTER(WHERE status='SUCCESS')::int AS successful FROM builds WHERE project_id IN(SELECT project_id FROM project_members WHERE user_id=${c.get("userId")}) AND created_at>now()-interval '30 days' GROUP BY 1 ORDER BY 1`;
  const [presence] =
    await sql`SELECT max(heartbeat_at) AS "heartbeatAt" FROM worker_leases WHERE id LIKE 'worker:%' AND heartbeat_at > now()-interval '35 seconds'`;
  const [queue] =
    await sql`SELECT count(*) FILTER(WHERE status='QUEUED')::int AS queued,count(*) FILTER(WHERE status IN('PROVISIONING','RUNNING','COLLECTING'))::int AS active FROM builds WHERE project_id IN (SELECT project_id FROM project_members WHERE user_id=${c.get("userId")})`;
  return c.json({
    ...row,
    daily,
    queue,
    worker: {
      state: presence.heartbeatAt
        ? "online"
        : env.WORKER_ENABLED === "true"
          ? "offline"
          : "disabled",
      heartbeatAt: presence.heartbeatAt,
    },
    workerEnabled: env.WORKER_ENABLED === "true",
  });
});

app.get("/api/sandboxes", async (c) =>
  c.json(
    await sql`
 SELECT b.id AS "buildId",b.project_id AS "projectId",p.name AS "projectName",b.status,b.sandbox_id AS "sandboxId",a.cleaned_at AS "cleanedAt",b.commit_sha AS "commitSha",b.branch,b.created_at AS "createdAt"
 FROM builds b JOIN projects p ON p.id=b.project_id JOIN project_members m ON m.project_id=b.project_id
 LEFT JOIN LATERAL (SELECT cleaned_at FROM build_attempts WHERE build_id=b.id ORDER BY started_at DESC LIMIT 1) a ON true
 WHERE m.user_id=${c.get("userId")} ORDER BY b.created_at DESC LIMIT 100
`,
  ),
);
