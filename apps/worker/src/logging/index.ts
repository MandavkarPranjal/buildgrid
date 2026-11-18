import { db, logs } from "@buildgrid/db";
import { redact } from "@buildgrid/shared";
const limit = 1024 * 1024;
export function logger(buildId: string) {
  let remaining = limit;
  return async (message: string, stepId?: string) => {
    if (remaining <= 0) return;
    const clean = redact(message, [
      process.env.DAYTONA_API_KEY || "",
      process.env.GITHUB_TOKEN || "",
      process.env.BETTER_AUTH_SECRET || "",
      process.env.DATABASE_URL || "",
    ]);
    const bytes = Buffer.from(clean);
    const clipped = bytes.subarray(0, remaining).toString("utf8");
    remaining -= Math.min(bytes.length, remaining);
    await db.insert(logs).values({
      buildId,
      stepId,
      message: clipped + (remaining === 0 ? "\n[Build log limit reached]" : ""),
    });
  };
}
