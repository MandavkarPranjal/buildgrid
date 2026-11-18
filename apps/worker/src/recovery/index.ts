import { sql } from "@buildgrid/db";
import type { RunnerProvider } from "../runners/daytona";
export async function recover(provider: RunnerProvider) {
  const stale =
    await sql`SELECT b.id,b.sandbox_id FROM builds b LEFT JOIN worker_leases l ON l.id=b.id WHERE b.status IN('PROVISIONING','RUNNING','COLLECTING') AND (l.heartbeat_at<now()-interval '90 seconds' OR l.id IS NULL)`;
  for (const b of stale) {
    if (b.sandbox_id) await provider.remove(b.sandbox_id);
    await sql.begin(async (tx) => {
      await tx`UPDATE builds SET status='FAILED',error='Worker lease expired',finished_at=now() WHERE id=${b.id}`;
      await tx`UPDATE build_attempts SET finished_at=now(),cleaned_at=now() WHERE build_id=${b.id} AND finished_at IS NULL`;
      await tx`DELETE FROM worker_leases WHERE id=${b.id}`;
    });
  }
  const dirty =
    await sql`SELECT id,sandbox_id FROM build_attempts WHERE finished_at IS NOT NULL AND cleaned_at IS NULL AND sandbox_id IS NOT NULL`;
  for (const a of dirty) {
    await provider.remove(a.sandbox_id);
    await sql`UPDATE build_attempts SET cleaned_at=now() WHERE id=${a.id}`;
  }
}
