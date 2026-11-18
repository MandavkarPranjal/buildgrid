import { db, sql, steps } from "@buildgrid/db";
import { env } from "@buildgrid/config";
import {
  pipelineSchema,
  estimatedCost,
  repositoryUrl,
  redact,
} from "@buildgrid/shared";
import type { Job } from "@buildgrid/pipeline-engine";
import type { RunnerProvider, SandboxRunner } from "./daytona";
import { logger } from "../logging";
import { collect, quote } from "../artifacts";
export async function execute(job: Job, provider: RunnerProvider) {
  const log = logger(job.id);
  let sandbox: SandboxRunner | undefined;
  let final: "SUCCESS" | "FAILED" | "CANCELLED" | "TIMED_OUT" = "FAILED";
  let exitCode = 1;
  let failureReason: string | null = null;
  const start = Date.now();
  const deadline =
    start + pipelineSchema.parse(job.config).timeoutMinutes * 60000;
  let interrupted = false;
  let busy = false;
  const monitor = setInterval(async () => {
    if (busy) return;
    busy = true;
    try {
      await sql`UPDATE worker_leases SET heartbeat_at=now() WHERE id=${job.id}`;
      const [b] =
        await sql`SELECT cancel_requested FROM builds WHERE id=${job.id}`;
      if (!interrupted && (b?.cancel_requested || Date.now() > deadline)) {
        interrupted = true;
        final = b?.cancel_requested ? "CANCELLED" : "TIMED_OUT";
        if (sandbox) await sandbox.remove();
      }
    } catch (e) {
      console.error("Build heartbeat failed", e);
    } finally {
      busy = false;
    }
  }, 2000);
  const check = () => {
    if (interrupted || Date.now() > deadline) {
      if (!interrupted) final = "TIMED_OUT";
      throw new Error(final);
    }
  };
  try {
    repositoryUrl.parse(job.repository_url);
    if (!/^[a-f0-9]{40}$/.test(job.commit_sha))
      throw new Error("Invalid commit SHA");
    sandbox = await provider.create(job.id);
    await sql`UPDATE builds SET sandbox_id=${sandbox.id} WHERE id=${job.id}`;
    await sql`UPDATE build_attempts SET sandbox_id=${sandbox.id} WHERE build_id=${job.id} AND finished_at IS NULL`;
    check();
    const exec = async (command: string) => {
      check();
      const r = await sandbox!.exec(
        command,
        Math.max(1, Math.floor((deadline - Date.now()) / 1000)),
      );
      await log(r.result);
      check();
      if (r.exitCode !== 0)
        throw new Error(`Command exited with code ${r.exitCode}`);
    };
    await log(
      "Sandbox created. Command output is delivered after each command completes.",
    );
    await exec(
      `command -v bun && bun --version && git clone --no-checkout ${quote(job.repository_url)} /tmp/buildgrid-repo && cd /tmp/buildgrid-repo && git checkout --detach ${quote(job.commit_sha)} && test "$(git rev-parse HEAD)" = ${quote(job.commit_sha)}`,
    );
    await sql`UPDATE builds SET status='RUNNING' WHERE id=${job.id}`;
    const [attempt] =
      await sql`SELECT id FROM build_attempts WHERE build_id=${job.id} AND finished_at IS NULL ORDER BY started_at DESC LIMIT 1`;
    for (const [position, step] of job.config.steps.entries()) {
      check();
      const stepId = crypto.randomUUID();
      await db.insert(steps).values({
        id: stepId,
        buildId: job.id,
        attemptId: attempt.id,
        position,
        name: step.name,
      });
      await log(`$ ${step.run}`, stepId);
      const r = await sandbox.exec(
        `cd /tmp/buildgrid-repo && sh -c ${quote(step.run)}`,
        Math.max(1, Math.floor((deadline - Date.now()) / 1000)),
      );
      await log(r.result, stepId);
      await sql`UPDATE build_steps SET exit_code=${r.exitCode},finished_at=now() WHERE id=${stepId}`;
      check();
      if (r.exitCode !== 0) {
        exitCode = r.exitCode;
        throw new Error(`Step failed: ${step.name}`);
      }
    }
    await sql`UPDATE builds SET status='COLLECTING' WHERE id=${job.id}`;
    await collect(sandbox, job.id, job.config.artifacts);
    check();
    final = "SUCCESS";
    exitCode = 0;
  } catch (e) {
    if (Date.now() > deadline && (final as string) !== "CANCELLED")
      final = "TIMED_OUT";
    failureReason = redact(e instanceof Error ? e.message : "Build failed", [
      env.BETTER_AUTH_SECRET,
      env.DATABASE_URL,
      process.env.DAYTONA_API_KEY || "",
      process.env.GITHUB_TOKEN || "",
    ]);
    await log(failureReason);
  } finally {
    clearInterval(monitor);
    let cleaned = false;
    if (sandbox) {
      try {
        await sandbox.remove();
        cleaned = true;
      } catch (e) {
        await log("Sandbox cleanup failed; reconciliation will retry");
        final = "FAILED";
        failureReason = "Sandbox cleanup failed; reconciliation will retry";
      }
    }
    await sql`UPDATE build_attempts SET finished_at=now(),cleaned_at=${cleaned ? new Date().toISOString() : null}::timestamptz WHERE build_id=${job.id} AND finished_at IS NULL`;
    await sql`UPDATE builds SET status=${final},error=${failureReason},exit_code=${exitCode},finished_at=now(),estimated_cost=${estimatedCost((Date.now() - start) / 1000, env.ESTIMATED_HOURLY_RATE)} WHERE id=${job.id}`;
    await sql`DELETE FROM worker_leases WHERE id=${job.id}`;
  }
}
