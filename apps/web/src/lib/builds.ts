export type Build = {
  id: string;
  projectId: string;
  projectName: string;
  status: string;
  commitSha: string;
  branch: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  estimatedCost: number;
};
export function filterBuilds(
  builds: Build[],
  filters: { search: string; status: string; project: string },
) {
  const search = filters.search.trim().toLowerCase();
  return builds.filter(
    (b) =>
      (filters.status === "all" || b.status === filters.status) &&
      (filters.project === "all" || b.projectId === filters.project) &&
      (!search ||
        [b.id, b.projectName, b.commitSha, b.branch].some((v) =>
          v.toLowerCase().includes(search),
        )),
  );
}
export function buildDuration(b: Pick<Build, "startedAt" | "finishedAt">) {
  if (!b.startedAt || !b.finishedAt) return "—";
  const seconds = Math.max(
    0,
    Math.round((+new Date(b.finishedAt) - +new Date(b.startedAt)) / 1000),
  );
  return seconds >= 60
    ? `${Math.floor(seconds / 60)}m ${seconds % 60}s`
    : `${seconds}s`;
}
export function stepState(
  run: { exit_code: number | null } | undefined,
  buildStatus: string,
) {
  if (run?.exit_code === 0) return "Passed";
  if (run?.exit_code != null) return "Failed";
  const done = ["SUCCESS", "FAILED", "CANCELLED", "TIMED_OUT"].includes(
    buildStatus,
  );
  return run
    ? done
      ? "Interrupted"
      : "Running"
    : done
      ? "Skipped"
      : "Waiting";
}
