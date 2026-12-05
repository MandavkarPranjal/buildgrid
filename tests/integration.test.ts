import { describe, test, expect, afterAll } from "bun:test";
const enabled = process.env.BUILDGRID_INTEGRATION === "1";
if (
  enabled &&
  (!process.env.DATABASE_URL ||
    !new URL(process.env.DATABASE_URL).pathname.startsWith(
      "/buildgrid_test_",
    ) ||
    process.env.WORKER_ENABLED !== "false")
)
  throw new Error(
    "Integration tests require an isolated database. Use bun run test:integration.",
  );
describe.skipIf(!enabled)("PostgreSQL API and worker integration", () => {
  let cleanup: (() => Promise<void>) | undefined;
  afterAll(async () => {
    await cleanup?.();
  });
  test("authenticated project workflow, queue exclusivity, failure, cleanup, authorization", async () => {
    const { app } = await import("../apps/api/src/app");
    const { sql } = await import("@buildgrid/db");
    const { claim } = await import("@buildgrid/pipeline-engine");
    const { execute } = await import("../apps/worker/src/runners/execute");
    const { recover } = await import("../apps/worker/src/recovery");
    const { defaultPipeline } = await import("@buildgrid/shared");
    const origin = process.env.APP_URL || "http://localhost:3000";
    const email = `test-${crypto.randomUUID()}@example.com`;
    const email2 = `test-${crypto.randomUUID()}@example.com`;
    async function register(email: string) {
      const r = await app.request("/api/auth/sign-up/email", {
        method: "POST",
        headers: { "content-type": "application/json", origin },
        body: JSON.stringify({
          name: "Test engineer",
          email,
          password: "a-test-password-12345",
        }),
      });
      expect(r.status).toBe(200);
      return r.headers
        .getSetCookie()
        .map((x) => x.split(";")[0])
        .join("; ");
    }
    const cookie = await register(email);
    const otherCookie = await register(email2);
    const request = (
      path: string,
      method = "GET",
      body?: unknown,
      auth = cookie,
    ) =>
      app.request(`/api${path}`, {
        method,
        headers: { cookie: auth, origin, "content-type": "application/json" },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
    const { startPresence } =
      await import("../apps/worker/src/logging/presence");
    const stopPresence = await startPresence("integration-presence");
    try {
      const health = (await (await request("/analytics")).json()) as {
        worker: { state: string };
      };
      expect(health.worker.state).toBe("online");
    } finally {
      await stopPresence();
    }
    const offline = (await (await request("/analytics")).json()) as {
      worker: { state: string };
    };
    expect(offline.worker.state).toBe("disabled");
    const created = await request("/projects", "POST", {
      name: "Integration project",
    });
    expect(created.status).toBe(201);
    const { id } = (await created.json()) as { id: string };
    cleanup = async () => {
      await sql`DELETE FROM build_logs WHERE build_id IN (SELECT id FROM builds WHERE project_id=${id})`;
      await sql`DELETE FROM build_steps WHERE build_id IN (SELECT id FROM builds WHERE project_id=${id})`;
      await sql`DELETE FROM worker_leases WHERE id IN (SELECT id FROM builds WHERE project_id=${id})`;
      await sql`DELETE FROM build_attempts WHERE build_id IN (SELECT id FROM builds WHERE project_id=${id})`;
      await sql`DELETE FROM builds WHERE project_id=${id}`;
      await sql`DELETE FROM audit_logs WHERE project_id=${id}`;
      await sql`DELETE FROM project_members WHERE project_id=${id}`;
      await sql`DELETE FROM pipelines WHERE project_id=${id}`;
      await sql`DELETE FROM repositories WHERE project_id=${id}`;
      await sql`DELETE FROM projects WHERE id=${id}`;
      await sql`DELETE FROM users WHERE email IN (${email},${email2})`;
      await sql.end();
    };
    expect(
      (await request(`/projects/${id}`, "GET", undefined, otherCookie)).status,
    ).toBe(404);
    expect(
      (
        await request(`/projects/${id}/pipeline`, "PUT", {
          ...defaultPipeline,
          timeoutMinutes: 11,
        })
      ).status,
    ).toBe(400);
    expect(
      (await request(`/projects/${id}/pipeline`, "PUT", defaultPipeline))
        .status,
    ).toBe(200);
    // Fixture inserts avoid network dependencies; production enqueue uses the same approved-repository query.
    await sql`INSERT INTO repositories(id,project_id,url,branch,approved) VALUES(${crypto.randomUUID()},${id},'https://github.com/oven-sh/bun','main',true)`;
    const { enqueue } = await import("@buildgrid/pipeline-engine");
    const buildId = await enqueue(id, "a".repeat(40));
    expect(buildId).toBeString();
    await expect(enqueue(id, "a".repeat(40))).rejects.toThrow("already");
    const claimed = await Promise.all([
      claim("test-worker-a"),
      claim("test-worker-b"),
    ]);
    expect(claimed.filter(Boolean)).toHaveLength(1);
    const job = claimed.find(Boolean)!;
    expect(job.id).toBe(buildId);
    let removed = 0;
    await execute(job, {
      create: async () => ({
        id: "mock-sandbox",
        exec: async (command) => ({
          exitCode: command.includes("sh -c") ? 1 : 0,
          result: "mock output",
        }),
        download: async () => new Uint8Array(),
        remove: async () => {
          removed++;
        },
      }),
      remove: async () => {
        removed++;
      },
    });
    const [failed] =
      await sql`SELECT status,error FROM builds WHERE id=${buildId}`;
    expect(failed.status).toBe("FAILED");
    expect(failed.error).toBe("Step failed: Install");
    expect(removed).toBe(1);
    const next = await enqueue(id, "b".repeat(40));
    await claim("stale-worker");
    await sql`UPDATE worker_leases SET heartbeat_at=now()-interval '3 minutes' WHERE id=${next}`;
    await sql`UPDATE builds SET sandbox_id='orphan' WHERE id=${next}`;
    await recover({
      create: async () => {
        throw Error("must not create");
      },
      remove: async () => {
        removed++;
      },
    });
    const [recovered] = await sql`SELECT status FROM builds WHERE id=${next}`;
    expect(recovered.status).toBe("FAILED");
    expect(removed).toBe(2);
    expect(
      (
        await request(`/projects/${id}/members`, "POST", {
          email: email2,
          role: "VIEWER",
        })
      ).status,
    ).toBe(200);
    expect(
      (await request(`/projects/${id}`, "GET", undefined, otherCookie)).status,
    ).toBe(200);
    expect(
      (await request(`/projects/${id}/builds`, "POST", undefined, otherCookie))
        .status,
    ).toBe(404);
    expect(
      (
        await request(
          `/projects/${id}/pipeline`,
          "PUT",
          defaultPipeline,
          otherCookie,
        )
      ).status,
    ).toBe(404);
    const cancelled = await enqueue(id, "c".repeat(40));
    expect((await request(`/builds/${cancelled}/cancel`, "POST")).status).toBe(
      200,
    );
    const [cancelState] =
      await sql`SELECT status FROM builds WHERE id=${cancelled}`;
    expect(cancelState.status).toBe("CANCELLED");
    expect(await claim("empty-worker")).toBeNull();
    const successId = await enqueue(id, "d".repeat(40));
    const successfulJob = await claim("success-worker");
    await execute(successfulJob!, {
      create: async () => ({
        id: "success-sandbox",
        exec: async () => ({ exitCode: 0, result: "ok" }),
        download: async () => new Uint8Array(),
        remove: async () => {
          removed++;
        },
      }),
      remove: async () => {
        removed++;
      },
    });
    const [success] =
      await sql`SELECT status,exit_code FROM builds WHERE id=${successId}`;
    expect(success.status).toBe("SUCCESS");
    expect(success.exit_code).toBe(0);
    expect(removed).toBe(3);
    const resources = (await (await request("/sandboxes")).json()) as {
      buildId: string;
      sandboxId: string | null;
      cleanedAt: string | null;
    }[];
    expect(resources.find((r) => r.buildId === successId)?.sandboxId).toBe(
      "success-sandbox",
    );
    expect(
      resources.find((r) => r.buildId === successId)?.cleanedAt,
    ).toBeTruthy();
    expect(resources.find((r) => r.buildId === buildId)?.sandboxId).toBe(
      "mock-sandbox",
    );
    const visibleToViewer = (await (
      await request("/sandboxes", "GET", undefined, otherCookie)
    ).json()) as { buildId: string }[];
    expect(visibleToViewer.some((r) => r.buildId === successId)).toBe(true);
  }, 30000);
});
