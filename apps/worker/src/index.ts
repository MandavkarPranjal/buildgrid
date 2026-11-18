import { env } from "@buildgrid/config";
import { sql } from "@buildgrid/db";
import { claim } from "@buildgrid/pipeline-engine";
import { DaytonaProvider } from "./runners/daytona";
import { execute } from "./runners/execute";
import { recover } from "./recovery";
import { prune } from "./artifacts";
import { startPresence } from "./logging/presence";
import { poll } from "./scheduler/poll";
if (env.WORKER_ENABLED !== "true") {
  console.log("Worker disabled. No sandbox calls or builds will execute.");
  await new Promise(() => {});
} else {
  if (
    !process.env.DAYTONA_API_KEY ||
    !process.env.DAYTONA_SNAPSHOT ||
    !process.env.DAYTONA_CONTROLLER_ID
  )
    throw new Error(
      "Worker requires Daytona API key, reviewed Bun snapshot, and unique DAYTONA_CONTROLLER_ID",
    );
  const provider = new DaytonaProvider();
  const workerId = crypto.randomUUID();
  const stopPresence = await startPresence(workerId);
  let stop = false;
  process.on("SIGTERM", () => {
    stop = true;
  });
  process.on("SIGINT", () => {
    stop = true;
  });
  let reconciledAt = 0;
  while (!stop) {
    try {
      await recover(provider);
      if (Date.now() - reconciledAt > 60000) {
        await provider.reconcile();
        reconciledAt = Date.now();
      }
      await prune();
      await poll();
      const job = await claim(workerId);
      if (job) await execute(job, provider);
      else await Bun.sleep(2000);
    } catch (e) {
      console.error(e);
      await Bun.sleep(5000);
    }
  }
  await stopPresence();
  await sql.end();
}
