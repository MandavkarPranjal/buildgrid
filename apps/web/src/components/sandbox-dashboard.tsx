"use client";
import Link from "next/link";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Box, ArrowUpRight, Play, GitBranch, ShieldCheck } from "lucide-react";
import { api, send } from "../lib/api";
import { Button } from "./ui/button";
import { StatusBadge } from "./build-history";
import { sandboxLifecycle, type SandboxRun } from "../lib/sandboxes";
import type { Pipeline } from "@buildgrid/shared";

type Project = { id: string; name: string; role: string; archived: boolean };
export function SandboxDashboard({
  projects,
  workerState,
}: {
  projects: Project[];
  workerState: string;
}) {
  const [selected, setSelected] = useState("");
  const runs = useQuery({
    queryKey: ["sandboxes"],
    queryFn: () => api<SandboxRun[]>("/sandboxes"),
    refetchInterval: 5000,
  });
  const project =
    projects.find((p) => p.id === selected) ||
    projects.find((p) => !p.archived && p.role !== "VIEWER") ||
    projects[0];
  return (
    <>
      <div className="sandbox-intro">
        <Box size={22} />
        <div>
          <h2>A fresh environment for every build</h2>
          <p>
            Start a CI build in an isolated Daytona CPU sandbox. The worker
            deletes it when execution finishes, including failures and
            cancellations.
          </p>
        </div>
      </div>
      {project ? (
        <>
          <div className="panel form-row">
            <label>
              Build project
              <select
                value={project.id}
                onChange={(e) => setSelected(e.target.value)}
              >
                {projects.map((p) => (
                  <option value={p.id} key={p.id}>
                    {p.name}
                    {p.archived ? " (archived)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <span className="muted">
              Uses the project’s approved repository and saved pipeline.
            </span>
          </div>
          <LaunchSandbox
            key={project.id}
            project={project}
            workerState={workerState}
          />
        </>
      ) : (
        <div className="panel empty">
          <Box size={28} />
          <h2>No projects available</h2>
          <p>
            Create a project and approve its repository before starting a
            sandbox.
          </p>
          <Button asChild>
            <Link href="/projects">Create a project</Link>
          </Button>
        </div>
      )}
      <div className="panel">
        <div className="panel-heading">
          <h2>Sandbox history</h2>
          <span>Latest 100 builds · updates every 5 seconds</span>
        </div>
        {runs.error ? (
          <p role="alert" className="alert">
            {runs.error.message}
          </p>
        ) : runs.isPending ? (
          <p className="team-help" role="status">
            Loading sandbox history…
          </p>
        ) : runs.data?.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Project / build</th>
                  <th>Sandbox lifecycle</th>
                  <th>Build status</th>
                  <th>Sandbox ID</th>
                  <th>Source</th>
                  <th>
                    <span className="sr-only">Details</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {runs.data.map((run) => (
                  <tr key={run.buildId}>
                    <td>
                      <Link
                        className="row-title"
                        href={`/builds/${run.buildId}`}
                      >
                        {run.projectName}
                        <small>#{run.buildId.slice(0, 8)}</small>
                      </Link>
                    </td>
                    <td>
                      <span
                        className={`sandbox-state sandbox-${sandboxLifecycle(run).toLowerCase().replaceAll(" ", "-")}`}
                      >
                        {sandboxLifecycle(run)}
                      </span>
                      {run.cleanedAt && <small>Cleanup confirmed</small>}
                    </td>
                    <td>
                      <StatusBadge status={run.status} />
                    </td>
                    <td>
                      <code title={run.sandboxId || undefined}>
                        {run.sandboxId
                          ? `${run.sandboxId.slice(0, 12)}…`
                          : "Not assigned"}
                      </code>
                    </td>
                    <td>
                      <span className="source-branch">
                        <GitBranch size={12} />
                        {run.branch}
                      </span>
                      <small>{run.commitSha.slice(0, 7)}</small>
                    </td>
                    <td>
                      <Link
                        aria-label={`Open sandbox build ${run.buildId.slice(0, 8)}`}
                        href={`/builds/${run.buildId}`}
                      >
                        <ArrowUpRight size={16} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty">
            <Box size={28} />
            <h3>No sandbox runs yet</h3>
            <p>
              Your first build will appear here with its provisioning and
              cleanup status.
            </p>
          </div>
        )}
      </div>
    </>
  );
}
function LaunchSandbox({
  project,
  workerState,
}: {
  project: Project;
  workerState: string;
}) {
  const client = useQueryClient();
  const details = useQuery({
    queryKey: ["project", project.id],
    queryFn: () =>
      api<{
        repository: { url: string; branch: string; approved: boolean } | null;
        pipeline: { config: Pipeline };
      }>(`/projects/${project.id}`),
  });
  const create = useMutation({
    mutationFn: () =>
      api<{ id: string }>(`/projects/${project.id}/builds`, send("POST")),
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: ["sandboxes"] }),
        client.invalidateQueries({ queryKey: ["builds"] }),
        client.invalidateQueries({ queryKey: ["analytics"] }),
      ]);
    },
  });
  const d = details.data;
  const allowed =
    project.role !== "VIEWER" && !project.archived && !!d?.repository?.approved;
  return (
    <div className="panel sandbox-launch">
      <div className="panel-heading">
        <h2>Create build sandbox</h2>
        <span>
          <ShieldCheck size={14} /> Isolated execution
        </span>
      </div>
      {details.error ? (
        <p role="alert" className="alert">
          {details.error.message}
        </p>
      ) : !d ? (
        <p className="team-help" role="status">
          Loading project pipeline…
        </p>
      ) : (
        <>
          <div className="sandbox-config">
            <div>
              <span>Repository</span>
              <strong>
                {d.repository?.url.replace("https://github.com/", "") ||
                  "Not configured"}
              </strong>
            </div>
            <div>
              <span>Branch</span>
              <strong>{d.repository?.branch || "—"}</strong>
            </div>
            <div>
              <span>Pipeline</span>
              <strong>{d.pipeline.config.name}</strong>
            </div>
            <div>
              <span>Time limit</span>
              <strong>{d.pipeline.config.timeoutMinutes} minutes</strong>
            </div>
          </div>
          <ol className="sandbox-steps">
            {d.pipeline.config.steps.map((s, i) => (
              <li key={i}>
                <span>{i + 1}</span>
                {s.name}
              </li>
            ))}
          </ol>
          {!d.repository?.approved && (
            <p className="team-help">
              An owner must{" "}
              <Link href={`/projects/${project.id}`}>
                approve the repository
              </Link>{" "}
              before builds can run.
            </p>
          )}
          {project.role === "VIEWER" && (
            <p className="team-help">
              Your Viewer role can inspect sandbox history. An Owner or
              Developer can start builds.
            </p>
          )}
          {project.archived && (
            <p className="team-help">
              Restore this project before starting another build.
            </p>
          )}
          {workerState !== "online" && (
            <p className="team-help">
              The worker is {workerState}. Submitted builds will wait in the
              queue until it is online.
            </p>
          )}
          <div className="editor-actions">
            <span>
              Creates cloud compute and uses Daytona credits. Daily instance
              limits apply.
            </span>
            <Button
              disabled={!allowed || create.isPending}
              onClick={() => create.mutate()}
            >
              <Play size={14} />
              {create.isPending
                ? "Queuing build…"
                : "Create sandbox & run build"}
            </Button>
          </div>
        </>
      )}
      {create.error && (
        <p className="alert" role="alert">
          {create.error.message}
        </p>
      )}
      {create.data && (
        <p className="team-notice" role="status">
          Build queued. A fresh sandbox will be created when the worker claims
          it.{" "}
          <Link href={`/builds/${create.data.id}`}>
            View build <ArrowUpRight size={13} />
          </Link>
        </p>
      )}
    </div>
  );
}
