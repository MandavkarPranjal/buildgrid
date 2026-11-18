import { describe, test, expect } from "bun:test";
import {
  pipelineSchema,
  defaultPipeline,
  canTransition,
  can,
  estimatedCost,
  artifactPattern,
  repositoryUrl,
  redact,
} from "./index";
describe("pipeline configuration", () => {
  test("validates Bun config", () =>
    expect(pipelineSchema.parse(defaultPipeline)).toEqual(defaultPipeline));
  test("rejects invalid runtime, timeout, excessive steps, and traversal", () => {
    for (const config of [
      { ...defaultPipeline, runtime: "node" },
      { ...defaultPipeline, timeoutMinutes: 11 },
      { ...defaultPipeline, steps: Array(21).fill(defaultPipeline.steps[0]) },
      { ...defaultPipeline, artifacts: ["dist/../secret"] },
    ])
      expect(pipelineSchema.safeParse(config).success).toBe(false);
  });
});
test("state machine forbids resurrection and skips", () => {
  expect(canTransition("QUEUED", "PROVISIONING")).toBe(true);
  expect(canTransition("SUCCESS", "RUNNING")).toBe(false);
  expect(canTransition("QUEUED", "SUCCESS")).toBe(false);
  expect(canTransition("RUNNING", "TIMED_OUT")).toBe(true);
});
test("roles enforce least privilege", () => {
  expect(can("VIEWER", "build")).toBe(false);
  expect(can("DEVELOPER", "manage")).toBe(false);
  expect(can("OWNER", "manage")).toBe(true);
  expect(can("VIEWER", "read")).toBe(true);
});
test("budget uses seconds and never negative", () => {
  expect(estimatedCost(600, 0.1)).toBeCloseTo(1 / 60);
  expect(estimatedCost(-1, 0.1)).toBe(0);
});
test("artifact paths reject host paths and traversal", () => {
  for (const p of [
    "/etc/passwd",
    "dist/../../x",
    "dist//x",
    ".env",
    "dist/a;rm -rf /",
  ])
    expect(artifactPattern.safeParse(p).success).toBe(false);
  expect(artifactPattern.safeParse("dist/**").success).toBe(true);
});
test("repository URLs are GitHub HTTPS only", () => {
  expect(
    repositoryUrl.safeParse("https://github.com/oven-sh/bun").success,
  ).toBe(true);
  for (const p of [
    "file:///tmp/repo",
    "https://github.com.evil/a/b",
    "https://github.com/a/b.git?x=1",
    "https://github.com/a/../b",
  ])
    expect(repositoryUrl.safeParse(p).success).toBe(false);
});
test("known credentials and bearer tokens are redacted", () =>
  expect(redact("my-credential Bearer xyz secret=abc", ["my-credential"])).toBe(
    "[REDACTED] Bearer [REDACTED] secret=[REDACTED]",
  ));
