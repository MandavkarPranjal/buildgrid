import { test, expect } from "bun:test";
import {
  filterBuilds,
  buildDuration,
  stepState,
  type Build,
} from "../../../apps/web/src/lib/builds";
const base: Build = {
  id: "a1",
  projectId: "p1",
  projectName: "API service",
  status: "SUCCESS",
  commitSha: "abc123",
  branch: "main",
  createdAt: "2026-11-18T10:00:00Z",
  startedAt: "2026-11-18T10:00:05Z",
  finishedAt: "2026-11-18T10:01:10Z",
  estimatedCost: 0,
};
test("build filters combine status, project, and case-insensitive source search", () => {
  const rows = [
    base,
    {
      ...base,
      id: "b2",
      projectId: "p2",
      branch: "feature/auth",
      status: "FAILED",
    },
  ];
  expect(
    filterBuilds(rows, {
      search: "FEATURE/auth",
      status: "FAILED",
      project: "p2",
    }),
  ).toHaveLength(1);
  expect(
    filterBuilds(rows, { search: "abc", status: "FAILED", project: "p1" }),
  ).toHaveLength(0);
  expect(
    filterBuilds(rows, { search: "", status: "all", project: "all" }),
  ).toHaveLength(2);
});
test("terminal pipelines distinguish failed, interrupted, and skipped steps", () => {
  expect(stepState({ exit_code: 1 }, "FAILED")).toBe("Failed");
  expect(stepState({ exit_code: null }, "CANCELLED")).toBe("Interrupted");
  expect(stepState(undefined, "FAILED")).toBe("Skipped");
  expect(stepState({ exit_code: 0 }, "FAILED")).toBe("Passed");
  expect(stepState({ exit_code: null }, "RUNNING")).toBe("Running");
});
test("durations show minutes and avoid inventing a running duration", () => {
  expect(buildDuration(base)).toBe("1m 5s");
  expect(buildDuration({ ...base, finishedAt: null })).toBe("—");
});
