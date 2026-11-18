import { sql } from "@buildgrid/db";
import { env } from "@buildgrid/config";
import type { Pipeline } from "@buildgrid/shared";
export type Job = {
  id: string;
  project_id: string;
  repository_url: string;
  branch: string;
  commit_sha: string;
  config: Pipeline;
  sandbox_id: string | null;
  created_at: Date;
};
export async function claim(workerId: string): Promise<Job | null> {
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(741930)`;
    const active =
      await tx`SELECT id FROM builds WHERE status IN ('PROVISIONING','RUNNING','COLLECTING') LIMIT 1`;
    if (active.length) return null;
    const rows = await tx<
      Job[]
    >`SELECT * FROM builds WHERE status='QUEUED' ORDER BY created_at,id FOR UPDATE SKIP LOCKED LIMIT 1`;
    const job = rows[0];
    if (!job) return null;
    await tx`UPDATE builds SET status='PROVISIONING',started_at=now() WHERE id=${job.id}`;
    await tx`INSERT INTO build_attempts (id,build_id,worker_id) VALUES (${crypto.randomUUID()},${job.id},${workerId})`;
    await tx`INSERT INTO worker_leases(id,worker_id,heartbeat_at) VALUES (${job.id},${workerId},now()) ON CONFLICT(id) DO UPDATE SET worker_id=EXCLUDED.worker_id,heartbeat_at=now()`;
    return job;
  });
}
export async function enqueue(
  projectId: string,
  sha: string,
  trigger = "manual",
) {
  return sql.begin(async (tx) => {
    await tx`SELECT pg_advisory_xact_lock(741931)`;
    const [r] =
      await tx`SELECT r.*,p.config FROM repositories r JOIN pipelines p ON p.project_id=r.project_id JOIN projects j ON j.id=r.project_id WHERE r.project_id=${projectId} AND r.approved=true AND j.archived=false`;
    if (!r)
      throw new Error(
        "An active project, approved repository, and pipeline are required",
      );
    const [usage] =
      await tx`SELECT count(*)::int AS count,coalesce(sum(greatest(estimated_cost, (config->>'timeoutMinutes')::numeric*${env.ESTIMATED_HOURLY_RATE}/60)),0)::float AS cost FROM builds WHERE created_at>=date_trunc('day',now() AT TIME ZONE 'UTC') AT TIME ZONE 'UTC'`;
    if (
      usage.count >= env.DAILY_BUILD_LIMIT ||
      usage.cost + (r.config.timeoutMinutes * env.ESTIMATED_HOURLY_RATE) / 60 >
        env.ESTIMATED_DAILY_BUDGET
    )
      throw new Error("Daily build or estimated-spend limit reached");
    const id = crypto.randomUUID();
    const rows =
      await tx`INSERT INTO builds(id,project_id,repository_url,branch,commit_sha,config,trigger) VALUES(${id},${projectId},${r.url},${r.branch},${sha},${JSON.stringify(r.config)}::jsonb,${trigger}) ON CONFLICT(project_id,commit_sha) DO NOTHING RETURNING id`;
    if (!rows.length) throw new Error("This commit already has a build");
    return id;
  });
}
