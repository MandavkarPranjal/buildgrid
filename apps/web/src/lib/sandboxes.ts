export type SandboxRun = {
  buildId: string;
  projectId: string;
  projectName: string;
  status: string;
  sandboxId: string | null;
  cleanedAt: string | null;
  commitSha: string;
  branch: string;
  createdAt: string;
};
export function sandboxLifecycle(
  run: Pick<SandboxRun, "status" | "sandboxId" | "cleanedAt">,
) {
  if (run.cleanedAt && run.sandboxId) return "Deleted";
  if (run.status === "QUEUED") return "Queued";
  if (run.status === "PROVISIONING") return "Provisioning";
  if (!run.sandboxId) return "Not created";
  if (["SUCCESS", "FAILED", "CANCELLED", "TIMED_OUT"].includes(run.status))
    return "Cleanup pending";
  return "In use";
}
