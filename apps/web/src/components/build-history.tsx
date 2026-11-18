"use client";
import Link from "next/link";
import { useState } from "react";
import {
  ArrowUpRight,
  Search,
  GitBranch,
  Terminal,
  CheckCircle2,
  XCircle,
  LoaderCircle,
  Clock,
  MinusCircle,
} from "lucide-react";
import { statuses } from "@buildgrid/shared";
import { filterBuilds, buildDuration, type Build } from "../lib/builds";
import { Button } from "./ui/button";
export function StatusBadge({ status }: { status: string }) {
  if (!statuses.some((s) => s === status))
    return <span className="badge">{status.toLowerCase()}</span>;
  const Icon =
    status === "SUCCESS"
      ? CheckCircle2
      : ["FAILED", "TIMED_OUT"].includes(status)
        ? XCircle
        : ["RUNNING", "PROVISIONING", "COLLECTING"].includes(status)
          ? LoaderCircle
          : status === "CANCELLED"
            ? MinusCircle
            : Clock;
  return (
    <span className={`badge ${status.toLowerCase()}`}>
      <Icon size={12} aria-hidden="true" />
      {status.toLowerCase().replaceAll("_", " ")}
    </span>
  );
}
export function BuildTable({
  rows,
  filtered = false,
}: {
  rows: Build[];
  filtered?: boolean;
}) {
  if (!rows.length)
    return (
      <div className="empty">
        <Terminal size={28} />
        <h3>
          {filtered ? "No matching builds" : "Your first build starts here"}
        </h3>
        <p>
          {filtered
            ? "Try a different project, status, or search term."
            : "Create a project, approve its repository, and run a pipeline."}
        </p>
      </div>
    );
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Build / project</th>
            <th>Status</th>
            <th>Source</th>
            <th>Duration</th>
            <th>Started</th>
            <th>
              <span className="sr-only">Details</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              <td>
                <Link href={`/builds/${b.id}`} className="row-title">
                  {b.projectName}
                  <small>#{b.id.slice(0, 8)}</small>
                </Link>
              </td>
              <td>
                <StatusBadge status={b.status} />
              </td>
              <td>
                <span className="source-branch">
                  <GitBranch size={12} />
                  {b.branch}
                </span>
                <small>
                  <code>{b.commitSha.slice(0, 7)}</code>
                </small>
              </td>
              <td className="mono">{buildDuration(b)}</td>
              <td>
                <time dateTime={b.createdAt}>
                  {new Date(b.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric",
                  })}
                </time>
                <small>
                  {new Date(b.createdAt).toLocaleTimeString(undefined, {
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                </small>
              </td>
              <td>
                <Link
                  aria-label={`Open build ${b.id.slice(0, 8)}`}
                  href={`/builds/${b.id}`}
                >
                  <ArrowUpRight size={16} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function BuildHistory({
  rows,
  projects,
}: {
  rows: Build[];
  projects: { id: string; name: string }[];
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [project, setProject] = useState("all");
  const visible = filterBuilds(rows, { search, status, project });
  const filtering = !!search || status !== "all" || project !== "all";
  return (
    <div className="panel">
      <div className="history-toolbar">
        <label className="history-search">
          <Search size={16} />
          <input
            aria-label="Search builds"
            placeholder="Search project, branch, or commit…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter build status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
        >
          <option value="all">All statuses</option>
          {statuses.map((s) => (
            <option key={s} value={s}>
              {s.toLowerCase().replaceAll("_", " ")}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter build project"
          value={project}
          onChange={(e) => setProject(e.target.value)}
        >
          <option value="all">All projects</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        {filtering && (
          <Button
            variant="ghost"
            onClick={() => {
              setSearch("");
              setStatus("all");
              setProject("all");
            }}
          >
            Clear filters
          </Button>
        )}
      </div>
      <div className="history-count">
        <span>
          {visible.length} {visible.length === 1 ? "build" : "builds"}
          {filtering ? ` matching ${rows.length} loaded` : " · latest 100"}
        </span>
        <span className="live-caption">Updates every 5 seconds</span>
      </div>
      <BuildTable rows={visible} filtered={filtering} />
    </div>
  );
}
