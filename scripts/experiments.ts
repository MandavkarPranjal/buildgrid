import { sql } from "@buildgrid/db";
const rows =
  await sql`SELECT id,status,trigger,created_at,extract(epoch FROM started_at-created_at) AS queue_seconds,extract(epoch FROM finished_at-started_at) AS execution_seconds,estimated_cost FROM builds ORDER BY created_at`;
const columns = [
  "id",
  "status",
  "trigger",
  "created_at",
  "queue_seconds",
  "execution_seconds",
  "estimated_cost",
];
console.log(columns.join(","));
for (const row of rows)
  console.log(columns.map((c) => JSON.stringify(row[c] ?? "")).join(","));
await sql.end();
