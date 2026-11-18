import { sql } from "@buildgrid/db";

// A worker's process heartbeat is separate from the lease on its current build.
export async function startPresence(workerId: string) {
  const id = `worker:${workerId}`;
  const beat = () =>
    sql`INSERT INTO worker_leases(id,worker_id,heartbeat_at) VALUES (${id},${workerId},now()) ON CONFLICT(id) DO UPDATE SET heartbeat_at=now()`;
  await beat();
  let pending = Promise.resolve();
  const timer = setInterval(() => {
    pending = Promise.resolve(beat()).then(
      () => {},
      (e) => console.error("Worker presence heartbeat failed", e),
    );
  }, 10000);
  return async () => {
    clearInterval(timer);
    await pending;
    await sql`DELETE FROM worker_leases WHERE id=${id}`;
  };
}
