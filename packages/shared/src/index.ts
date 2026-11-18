import { z } from "zod";
export const statuses = [
  "QUEUED",
  "PROVISIONING",
  "RUNNING",
  "COLLECTING",
  "SUCCESS",
  "FAILED",
  "CANCELLED",
  "TIMED_OUT",
] as const;
export type BuildStatus = (typeof statuses)[number];
export const terminal = new Set<BuildStatus>([
  "SUCCESS",
  "FAILED",
  "CANCELLED",
  "TIMED_OUT",
]);
export const artifactPattern = z
  .string()
  .min(1)
  .max(200)
  .refine(
    (p) =>
      /^(dist|build|coverage)\/[a-zA-Z0-9_./*?-]+$/.test(p) &&
      !p.includes("..") &&
      !p.includes("//"),
    "Use relative dist/, build/, or coverage/ patterns without traversal",
  );
export const pipelineSchema = z
  .object({
    version: z.literal(1),
    name: z.string().min(1).max(100),
    runtime: z.literal("bun"),
    timeoutMinutes: z.number().int().min(1).max(10).default(10),
    steps: z
      .array(
        z
          .object({
            name: z.string().min(1).max(80),
            run: z.string().min(1).max(4000),
          })
          .strict(),
      )
      .min(1)
      .max(20),
    artifacts: z.array(artifactPattern).max(10).default([]),
  })
  .strict();
export type Pipeline = z.infer<typeof pipelineSchema>;
export const defaultPipeline: Pipeline = {
  version: 1,
  name: "Bun CI",
  runtime: "bun",
  timeoutMinutes: 10,
  steps: [
    { name: "Install", run: "bun install --frozen-lockfile" },
    { name: "Test", run: "bun test" },
  ],
  artifacts: [],
};
export const repositoryUrl = z
  .string()
  .regex(/^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/)
  .refine((s) => !s.endsWith(".") && !s.includes(".."));
export const branchSchema = z
  .string()
  .min(1)
  .max(200)
  .regex(/^[A-Za-z0-9_./-]+$/)
  .refine((s) => !s.includes("..") && !s.startsWith("-") && !s.endsWith("/"));
export type Role = "OWNER" | "DEVELOPER" | "VIEWER";
export function can(role: Role, action: "read" | "build" | "manage") {
  return (
    action === "read" ||
    role === "OWNER" ||
    (action === "build" && role === "DEVELOPER")
  );
}
export function estimatedCost(seconds: number, hourly: number) {
  return (Math.max(0, seconds) * hourly) / 3600;
}
export function canTransition(from: BuildStatus, to: BuildStatus) {
  const edges: Record<BuildStatus, BuildStatus[]> = {
    QUEUED: ["PROVISIONING", "CANCELLED"],
    PROVISIONING: ["RUNNING", "FAILED", "CANCELLED", "TIMED_OUT"],
    RUNNING: ["COLLECTING", "FAILED", "CANCELLED", "TIMED_OUT"],
    COLLECTING: ["SUCCESS", "FAILED", "CANCELLED", "TIMED_OUT"],
    SUCCESS: [],
    FAILED: [],
    CANCELLED: [],
    TIMED_OUT: [],
  };
  return edges[from].includes(to);
}
export function redact(text: string, secrets: string[]) {
  return secrets
    .filter((s) => s.length > 3)
    .reduce((v, s) => v.replaceAll(s, "[REDACTED]"), text)
    .replace(/(Bearer |(?:token|password|secret)=)[^\s]+/gi, "$1[REDACTED]");
}
