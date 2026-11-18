import { z } from "zod";
export const env = z
  .object({
    DATABASE_URL: z.string().startsWith("postgres"),
    BETTER_AUTH_SECRET: z.string().min(32),
    APP_URL: z.url().default("http://localhost:3000"),
    API_PORT: z.coerce.number().default(3001),
    DAILY_BUILD_LIMIT: z.coerce.number().int().positive().default(20),
    ESTIMATED_DAILY_BUDGET: z.coerce.number().positive().default(2),
    ESTIMATED_HOURLY_RATE: z.coerce.number().positive().default(0.1),
    ARTIFACT_ROOT: z.string().default("./var/artifacts"),
    WORKER_ENABLED: z.enum(["true", "false"]).default("false"),
  })
  .parse(process.env);
