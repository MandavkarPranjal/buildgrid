import { sql } from "@buildgrid/db";
import { latestCommit } from "../../../api/src/services/github";
import { enqueue } from "@buildgrid/pipeline-engine";
export async function poll() {
  const repos =
    await sql`UPDATE repositories SET last_polled_at=now() WHERE id IN (SELECT r.id FROM repositories r JOIN projects p ON p.id=r.project_id WHERE r.polling=true AND r.approved=true AND p.archived=false AND (r.last_polled_at IS NULL OR r.last_polled_at<now()-interval '5 minutes') ORDER BY r.last_polled_at NULLS FIRST LIMIT 5 FOR UPDATE SKIP LOCKED) RETURNING *`;
  for (const r of repos) {
    try {
      const commit = await latestCommit(r.url, r.branch);
      if (commit.sha !== r.last_commit) {
        await enqueue(r.project_id, commit.sha, "poll");
        await sql`UPDATE repositories SET last_commit=${commit.sha} WHERE id=${r.id}`;
      }
    } catch (e) {
      console.error(
        "Repository poll failed",
        e instanceof Error ? e.message : "unknown",
      );
    }
  }
}
