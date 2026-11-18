"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { loader } from "@monaco-editor/react";
loader.config({ paths: { vs: "/monaco/vs" } });
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  Blocks,
  LayoutDashboard,
  FolderGit2,
  GitBranch,
  Terminal,
  ChartNoAxesCombined,
  Settings,
  ArrowUpRight,
  Plus,
  Play,
  Check,
  Clock,
  LogOut,
  ChevronRight,
  ShieldCheck,
  Users,
  Package,
  Square,
  Search,
} from "lucide-react";
import { api, send } from "../lib/api";
import { authClient } from "../lib/auth";
import { Button } from "./ui/button";
import {
  defaultPipeline,
  pipelineSchema,
  type Pipeline,
} from "@buildgrid/shared";
const Editor = dynamic(() => import("@monaco-editor/react"), {
  ssr: false,
  loading: () => <p>Loading pipeline editor…</p>,
});
type Project = {
  id: string;
  name: string;
  description: string;
  role: string;
  archived: boolean;
};
type Build = {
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
type Analytics = {
  total: number;
  successful: number;
  failed: number;
  averageDuration: number;
  averageQueue: number;
  estimatedCost: number;
  daily: { day: string; builds: number; successful: number }[];
  workerEnabled: boolean;
};
const nav = [
  { url: "/", title: "Overview", icon: LayoutDashboard },
  { url: "/projects", title: "Projects", icon: FolderGit2 },
  { url: "/pipelines", title: "Pipelines", icon: GitBranch },
  { url: "/builds", title: "Build history", icon: Terminal },
  { url: "/analytics", title: "Analytics", icon: ChartNoAxesCombined },
  { url: "/team", title: "Team", icon: Users },
  { url: "/settings", title: "Settings", icon: Settings },
];
const duration = (b: Build) =>
  b.startedAt && b.finishedAt
    ? `${Math.round((+new Date(b.finishedAt) - +new Date(b.startedAt)) / 1000)}s`
    : "—";
function Badge({ status }: { status: string }) {
  return (
    <span className={`badge ${status.toLowerCase()}`}>
      <span />
      {status.toLowerCase().replaceAll("_", " ")}
    </span>
  );
}
function Empty({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="empty">
      <FolderGit2 size={28} />
      <h3>{title}</h3>
      <p>{children}</p>
    </div>
  );
}
function BuildTable({ rows }: { rows: Build[] }) {
  return rows.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Build / project</th>
            <th>Status</th>
            <th>Commit</th>
            <th>Duration</th>
            <th>Created</th>
            <th />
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
                <Badge status={b.status} />
              </td>
              <td>
                <code>{b.commitSha.slice(0, 7)}</code>
                <small>{b.branch}</small>
              </td>
              <td className="mono">{duration(b)}</td>
              <td>{new Date(b.createdAt).toLocaleString()}</td>
              <td>
                <Link aria-label="Open build" href={`/builds/${b.id}`}>
                  <ArrowUpRight size={16} />
                </Link>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty title="Your first build starts here">
      Create a project, approve its repository, and run a pipeline.
    </Empty>
  );
}
export function Dashboard() {
  const pathname = usePathname();
  const router = useRouter();
  const qc = useQueryClient();
  const session = authClient.useSession();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const enabled = !!session.data;
  const projects = useQuery({
    queryKey: ["projects"],
    queryFn: () => api<Project[]>("/projects"),
    enabled,
  });
  const builds = useQuery({
    queryKey: ["builds"],
    queryFn: () => api<Build[]>("/builds"),
    enabled,
    refetchInterval: 5000,
  });
  const analytics = useQuery({
    queryKey: ["analytics"],
    queryFn: () => api<Analytics>("/analytics"),
    enabled,
    refetchInterval: 10000,
  });
  async function act(fn: () => Promise<unknown>) {
    setError("");
    setPending(true);
    try {
      await fn();
      await qc.invalidateQueries();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed");
    } finally {
      setPending(false);
    }
  }
  if (session.isPending) return <div className="boot">Loading BuildGrid…</div>;
  if (!session.data) return <Auth />;
  const parts = pathname.split("/").filter(Boolean);
  const section = parts[0] || "overview";
  const detailId = parts[1];
  const active = nav.find((n) => n.url === `/${section}`) || nav[0]!;
  const a = analytics.data;
  const ps = projects.data || [];
  const bs = builds.data || [];
  return (
    <div className="shell">
      <aside>
        <Link href="/" className="brand">
          <span>
            <Blocks size={22} />
          </span>
          BuildGrid<span className="version">v0.1</span>
        </Link>
        <div className="workspace">
          <span className="avatar">
            {session.data.user.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            Team workspace<small>Private CI platform</small>
          </div>
          <ShieldCheck size={15} />
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {nav.map((n) => (
            <Link
              key={n.url}
              href={n.url}
              className={
                (n.url === "/" ? pathname === "/" : pathname.startsWith(n.url))
                  ? "selected"
                  : ""
              }
            >
              <n.icon size={17} />
              {n.title}
              {n.url === "/builds" && (
                <span className="nav-count">{a?.total ?? "—"}</span>
              )}
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="connection">
            <span className="dot" />
            Application authentication
            <small>Private networking via Tailscale</small>
          </div>
          <button
            className="profile"
            onClick={() => authClient.signOut().then(() => qc.clear())}
          >
            <span className="avatar">
              {session.data.user.name.slice(0, 1).toUpperCase()}
            </span>
            <span>
              {session.data.user.name}
              <small>Sign out</small>
            </span>
            <LogOut size={16} />
          </button>
        </div>
      </aside>
      <div className="content">
        <header>
          <div>
            Workspace <ChevronRight size={14} />
            <strong>{active.title}</strong>
          </div>
          <span className="header-note">
            <ShieldCheck size={14} /> Private workspace
          </span>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <div className="eyebrow">BUILDGRID / {section.toUpperCase()}</div>
              <h1>
                {detailId
                  ? section === "builds"
                    ? "Build details"
                    : "Project workspace"
                  : active.title}
              </h1>
              <p>
                {section === "overview"
                  ? "Your repositories, pipelines, and builds. In one place."
                  : section === "projects"
                    ? "Manage the repositories your team builds."
                    : section === "builds"
                      ? "Every execution, from queue to completion."
                      : section === "pipelines"
                        ? "Versioned commands. Predictable execution."
                        : section === "analytics"
                          ? "Measure delivery using recorded build data."
                          : "Manage your private development workspace."}
              </p>
            </div>
            <Button asChild>
              <Link href="/projects">
                <Plus size={15} /> Create a project
              </Link>
            </Button>
          </div>
          {(error || projects.error || builds.error || analytics.error) && (
            <div role="alert" className="alert">
              {error ||
                projects.error?.message ||
                builds.error?.message ||
                analytics.error?.message}
            </div>
          )}
          {(projects.isPending || builds.isPending) && (
            <p role="status">Loading workspace data…</p>
          )}
          {section === "overview" && (
            <>
              <div className="notice">
                <span className="notice-icon">
                  <Terminal size={18} />
                </span>
                <div>
                  <strong>
                    {a?.workerEnabled
                      ? "Build worker enabled"
                      : "Ready when you are"}
                  </strong>
                  <p>
                    {a?.workerEnabled
                      ? "Builds execute in isolated Daytona sandboxes."
                      : "Cloud execution is disabled. Configure a reviewed Bun snapshot before enabling the worker."}
                  </p>
                </div>
                <Link href="/settings">
                  View setup <ArrowUpRight size={15} />
                </Link>
              </div>
              <div className="metrics">
                {[
                  { label: "Total builds", value: a?.total, icon: Blocks },
                  {
                    label: "Success rate",
                    value: a?.total
                      ? `${Math.round((a.successful / a.total) * 100)}%`
                      : "—",
                    icon: Check,
                  },
                  {
                    label: "Average duration",
                    value: a?.total ? `${Math.round(a.averageDuration)}s` : "—",
                    icon: Clock,
                  },
                  {
                    label: "Estimated compute",
                    value: a ? `$${a.estimatedCost.toFixed(3)}` : "—",
                    icon: ChartNoAxesCombined,
                  },
                ].map((m) => (
                  <div className="metric" key={m.label}>
                    <div>
                      {m.label}
                      <m.icon size={16} />
                    </div>
                    <strong>{m.value ?? "—"}</strong>
                    <small>
                      {m.label === "Estimated compute"
                        ? "Estimate · not a billing balance"
                        : "From recorded builds"}
                    </small>
                  </div>
                ))}
              </div>
              <div className="panel">
                <div className="panel-heading">
                  <h2>
                    Recent builds <span>{bs.length}</span>
                  </h2>
                  <Link href="/builds">
                    View all builds <ArrowUpRight size={14} />
                  </Link>
                </div>
                <BuildTable rows={bs.slice(0, 6)} />
              </div>
              <div className="lower-grid">
                <div className="panel">
                  <div className="panel-heading">
                    <h2>Build activity</h2>
                    <span>Last 30 days · UTC</span>
                  </div>
                  <Activity data={a?.daily || []} />
                </div>
                <div className="panel">
                  <div className="panel-heading">
                    <h2>Your projects</h2>
                    <Link href="/projects">
                      <Plus size={16} />
                    </Link>
                  </div>
                  {ps.length ? (
                    ps.slice(0, 4).map((p) => (
                      <Link
                        className="project-row"
                        key={p.id}
                        href={`/projects/${p.id}`}
                      >
                        <FolderGit2 size={19} />
                        <div>
                          {p.name}
                          <small>{p.role.toLowerCase()}</small>
                        </div>
                        <ChevronRight size={15} />
                      </Link>
                    ))
                  ) : (
                    <Empty title="A clean workspace">
                      Add your first project to begin.
                    </Empty>
                  )}
                </div>
              </div>
            </>
          )}
          {section === "projects" && !detailId && (
            <>
              <form
                className="panel form-row"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void act(async () => {
                    const p = await api<{ id: string }>(
                      "/projects",
                      send("POST", {
                        name: f.get("name"),
                        description: f.get("description"),
                      }),
                    );
                    router.push(`/projects/${p.id}`);
                  });
                }}
              >
                <label>
                  Project name
                  <input
                    name="name"
                    required
                    maxLength={80}
                    placeholder="e.g. storefront"
                  />
                </label>
                <label>
                  Description
                  <input
                    name="description"
                    placeholder="What does this project build?"
                  />
                </label>
                <Button disabled={pending}>
                  <Plus size={15} /> Create project
                </Button>
              </form>
              <div className="project-grid">
                {ps.map((p) => (
                  <Link
                    className="panel project-card"
                    href={`/projects/${p.id}`}
                    key={p.id}
                  >
                    <FolderGit2 size={25} />
                    <Badge status={p.archived ? "ARCHIVED" : p.role} />
                    <h2>{p.name}</h2>
                    <p>{p.description || "No description yet"}</p>
                    <span>
                      Open project <ArrowUpRight size={15} />
                    </span>
                  </Link>
                ))}
              </div>
            </>
          )}
          {section === "projects" && detailId && (
            <ProjectDetail id={detailId} act={act} pending={pending} />
          )}
          {section === "pipelines" && (
            <div className="panel">
              <div className="panel-heading">
                <h2>Project pipelines</h2>
                <span>buildgrid.json · version 1</span>
              </div>
              {ps.length ? (
                ps.map((p) => (
                  <Link
                    className="project-row"
                    href={`/projects/${p.id}`}
                    key={p.id}
                  >
                    <GitBranch size={18} />
                    <div>
                      {p.name}
                      <small>Edit configuration and trigger builds</small>
                    </div>
                    <ArrowUpRight size={16} />
                  </Link>
                ))
              ) : (
                <Empty title="No pipelines yet">
                  Create a project to configure its pipeline.
                </Empty>
              )}
            </div>
          )}
          {section === "builds" && !detailId && (
            <div className="panel">
              <BuildTable rows={bs} />
            </div>
          )}
          {section === "builds" && detailId && (
            <BuildDetail id={detailId} act={act} />
          )}
          {section === "analytics" && (
            <>
              <div className="metrics">
                {[
                  ["Successful builds", a?.successful],
                  ["Failed builds", a?.failed],
                  [
                    "Average queue wait",
                    `${Math.round(a?.averageQueue || 0)}s`,
                  ],
                  [
                    "Estimated compute",
                    `$${(a?.estimatedCost || 0).toFixed(3)}`,
                  ],
                ].map(([label, value]) => (
                  <div className="metric" key={label}>
                    <div>{label}</div>
                    <strong>{value ?? "—"}</strong>
                  </div>
                ))}
              </div>
              <div className="panel">
                <div className="panel-heading">
                  <h2>Build outcomes</h2>
                  <span>Last 30 days · UTC</span>
                </div>
                <Activity data={a?.daily || []} />
              </div>
              <p className="muted">
                Compute estimates use the configured hourly rate. They do not
                reflect Daytona billing or remaining credits.
              </p>
            </>
          )}
          {section === "team" && (
            <div className="panel">
              <div className="panel-heading">
                <h2>Project access</h2>
              </div>
              {ps.map((p) => (
                <Link
                  className="project-row"
                  href={`/projects/${p.id}`}
                  key={p.id}
                >
                  <Users size={19} />
                  <div>
                    {p.name}
                    <small>
                      Your role: {p.role}. Manage members inside the project.
                    </small>
                  </div>
                  <ArrowUpRight size={16} />
                </Link>
              ))}
            </div>
          )}
          {section === "settings" && (
            <div className="panel settings">
              <h2>Instance settings</h2>
              <dl>
                <dt>Authentication</dt>
                <dd>Email and password · Better Auth</dd>
                <dt>Cloud execution</dt>
                <dd>{a?.workerEnabled ? "Enabled" : "Disabled"}</dd>
                <dt>Concurrency</dt>
                <dd>1 sandbox</dd>
                <dt>Maximum build duration</dt>
                <dd>10 minutes</dd>
                <dt>Artifact retention</dt>
                <dd>7 days</dd>
                <dt>Network</dt>
                <dd>
                  Localhost origin · configure Tailscale Serve on the host
                </dd>
              </dl>
              <p>
                Budget, snapshot, and credential settings are configured by the
                administrator through environment variables. See the repository
                README for setup.
              </p>
            </div>
          )}
          <footer>
            BuildGrid <span>Isolated execution. A clear build history.</span>
            <code>v0.1.0</code>
          </footer>
        </main>
      </div>
    </div>
  );
}
function Activity({ data }: { data: Analytics["daily"] }) {
  return data.length ? (
    <div className="chart">
      <ResponsiveContainer width="100%" height={220}>
        <AreaChart data={data}>
          <XAxis dataKey="day" stroke="#7a8493" fontSize={11} />
          <YAxis allowDecimals={false} stroke="#7a8493" fontSize={11} />
          <Tooltip
            contentStyle={{
              background: "#151a22",
              border: "1px solid #303845",
            }}
          />
          <Area
            dataKey="builds"
            stroke="#789bff"
            fill="#789bff"
            fillOpacity={0.08}
          />
          <Area
            dataKey="successful"
            stroke="#65c9a5"
            fill="#65c9a5"
            fillOpacity={0.08}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  ) : (
    <Empty title="No activity recorded">
      Build activity will appear after your first run.
    </Empty>
  );
}
function Auth() {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="auth">
      <div className="auth-intro">
        <Blocks size={38} />
        <h1>Build with clarity.</h1>
        <p>
          Private continuous integration for your team.
          <br />
          From commit to result, in one workspace.
        </p>
        <span>
          <ShieldCheck size={16} /> Application-level authentication
        </span>
      </div>
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError("");
          const f = new FormData(e.currentTarget);
          try {
            const result = register
              ? await authClient.signUp.email({
                  name: String(f.get("name")),
                  email: String(f.get("email")),
                  password: String(f.get("password")),
                })
              : await authClient.signIn.email({
                  email: String(f.get("email")),
                  password: String(f.get("password")),
                });
            if (result.error)
              setError(result.error.message || "Authentication failed");
          } catch {
            setError("Cannot reach authentication service");
          } finally {
            setBusy(false);
          }
        }}
      >
        <h2>{register ? "Create your account" : "Welcome to BuildGrid"}</h2>
        <p>
          {register
            ? "Join your team's private workspace."
            : "Sign in to manage your builds."}
        </p>
        {register && (
          <label>
            Your name
            <input name="name" required autoComplete="name" />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            name="password"
            type="password"
            required
            minLength={12}
            autoComplete={register ? "new-password" : "current-password"}
          />
        </label>
        <small>Use at least 12 characters.</small>
        {error && (
          <p role="alert" className="alert">
            {error}
          </p>
        )}
        <Button disabled={busy}>
          {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
          <ArrowUpRight size={16} />
        </Button>
        <button
          type="button"
          className="text-button"
          onClick={() => setRegister(!register)}
        >
          {register ? "Already registered? Sign in" : "Create an account"}
        </button>
      </form>
    </div>
  );
}
function ProjectDetail({
  id,
  act,
  pending,
}: {
  id: string;
  act: (fn: () => Promise<unknown>) => Promise<void>;
  pending: boolean;
}) {
  const q = useQuery({
    queryKey: ["project", id],
    queryFn: () =>
      api<{
        project: Project;
        repository: { url: string; branch: string; polling: boolean } | null;
        pipeline: { config: Pipeline };
        role: string;
      }>(`/projects/${id}`),
  });
  const m = useQuery({
    queryKey: ["members", id],
    queryFn: () =>
      api<{ id: string; name: string; email: string; role: string }[]>(
        `/projects/${id}/members`,
      ),
  });
  const [config, setConfig] = useState<string>();
  if (q.error) return <p role="alert">{q.error.message}</p>;
  if (!q.data) return <p>Loading project…</p>;
  const d = q.data;
  const owner = d.role === "OWNER";
  return (
    <>
      <div className="panel project-settings">
        <div className="panel-heading">
          <h2>{d.project.name}</h2>
          <Badge status={d.role} />
        </div>
        <p>{d.project.description}</p>
        <div className="actions">
          <Button
            disabled={pending || d.role === "VIEWER" || d.project.archived}
            onClick={() =>
              void act(() => api(`/projects/${id}/builds`, send("POST")))
            }
          >
            <Play size={15} /> Run build
          </Button>
          {owner && (
            <Button
              variant="outline"
              onClick={() =>
                void act(() =>
                  api(
                    `/projects/${id}`,
                    send("PATCH", { archived: !d.project.archived }),
                  ),
                )
              }
            >
              {d.project.archived ? "Restore project" : "Archive project"}
            </Button>
          )}
        </div>
      </div>
      <form
        className="panel form-row"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void act(() =>
            api(
              `/projects/${id}/repository`,
              send("PUT", {
                url: f.get("url"),
                branch: f.get("branch"),
                approved: true,
                polling: f.get("polling") === "on",
              }),
            ),
          );
        }}
      >
        <label>
          Public GitHub repository
          <input
            name="url"
            type="url"
            defaultValue={d.repository?.url}
            required
            placeholder="https://github.com/team/repository"
            disabled={!owner}
          />
        </label>
        <label>
          Branch
          <input
            name="branch"
            defaultValue={d.repository?.branch || "main"}
            required
            disabled={!owner}
          />
        </label>
        <label className="checkbox">
          <input
            type="checkbox"
            name="polling"
            defaultChecked={d.repository?.polling}
            disabled={!owner}
          />{" "}
          Poll commits every 5 minutes
        </label>
        {owner && <Button disabled={pending}>Approve repository</Button>}
      </form>
      <div className="panel">
        <div className="panel-heading">
          <h2>Pipeline configuration</h2>
          <code>buildgrid.json</code>
        </div>
        <Editor
          height="370px"
          language="json"
          theme="vs-dark"
          value={config ?? JSON.stringify(d.pipeline.config, null, 2)}
          onChange={setConfig}
          options={{
            readOnly: !owner,
            editContext: false,
            minimap: { enabled: false },
            fontSize: 13,
            padding: { top: 20 },
            scrollBeyondLastLine: false,
            automaticLayout: true,
          }}
        />
        {owner && (
          <div className="editor-actions">
            <span>Commands execute only inside an isolated sandbox.</span>
            <Button
              disabled={pending}
              onClick={() =>
                void act(async () => {
                  const parsed = pipelineSchema.parse(
                    JSON.parse(config ?? JSON.stringify(d.pipeline.config)),
                  );
                  await api(`/projects/${id}/pipeline`, send("PUT", parsed));
                })
              }
            >
              Save pipeline
            </Button>
          </div>
        )}
      </div>
      <div className="panel">
        <div className="panel-heading">
          <h2>Project members</h2>
        </div>
        {m.data?.map((member) => (
          <div className="project-row" key={member.id}>
            <Users size={16} />
            <div>
              {member.name}
              <small>{member.email}</small>
            </div>
            <Badge status={member.role} />
            {owner && member.role !== "OWNER" && (
              <Button
                variant="ghost"
                onClick={() =>
                  void act(() =>
                    api(`/projects/${id}/members/${member.id}`, send("DELETE")),
                  )
                }
              >
                Remove
              </Button>
            )}
          </div>
        ))}
        {m.error && <p role="alert">{m.error.message}</p>}
        {owner && (
          <form
            className="form-row"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void act(() =>
                api(
                  `/projects/${id}/members`,
                  send("POST", { email: f.get("email"), role: f.get("role") }),
                ),
              );
            }}
          >
            <label>
              Registered teammate
              <input type="email" name="email" required />
            </label>
            <label>
              Role
              <select name="role">
                <option>DEVELOPER</option>
                <option>VIEWER</option>
              </select>
            </label>
            <Button disabled={pending}>Add member</Button>
          </form>
        )}
      </div>
    </>
  );
}
function BuildDetail({
  id,
  act,
}: {
  id: string;
  act: (fn: () => Promise<unknown>) => Promise<void>;
}) {
  const q = useQuery({
    queryKey: ["build", id],
    queryFn: () =>
      api<{
        build: Build & { error: string | null; config: Pipeline };
        steps: {
          id: string;
          name: string;
          exit_code: number | null;
          started_at: string;
          finished_at: string | null;
        }[];
        artifacts: { id: string; name: string; size: number; sha256: string }[];
      }>(`/builds/${id}`),
    refetchInterval: 3000,
  });
  const [lines, setLines] = useState<
    { id: number; message: string; created_at: string }[]
  >([]);
  const [search, setSearch] = useState("");
  const [follow, setFollow] = useState(true);
  const end = useRef<HTMLDivElement>(null);
  const [connection, setConnection] = useState("Connecting");
  useEffect(() => {
    setLines([]);
    const source = new EventSource(`/api/builds/${id}/events`);
    source.onopen = () =>
      setConnection("Connected · output after each command");
    source.onerror = () => setConnection("Reconnecting…");
    source.addEventListener("log", (e) => {
      const row = JSON.parse(e.data);
      setLines((prev) =>
        prev.some((l) => l.id === row.id) ? prev : [...prev, row],
      );
    });
    source.addEventListener("status", (e) => {
      const state = JSON.parse(e.data);
      if (
        ["SUCCESS", "FAILED", "CANCELLED", "TIMED_OUT"].includes(state.status)
      ) {
        source.close();
        setConnection("Log complete");
      }
    });
    return () => source.close();
  }, [id]);
  useEffect(() => {
    if (follow)
      end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [lines, follow]);
  if (q.error) return <p role="alert">{q.error.message}</p>;
  if (!q.data) return <p>Loading build…</p>;
  const d = q.data;
  return (
    <>
      <div className="panel project-settings">
        <div className="panel-heading">
          <h2>Build #{id.slice(0, 8)}</h2>
          <Badge status={d.build.status} />
        </div>
        <p>
          <code>{d.build.commitSha}</code> · {d.build.branch}
        </p>
        <Button
          variant="outline"
          onClick={() =>
            void act(() => api(`/builds/${id}/cancel`, send("POST")))
          }
          disabled={["SUCCESS", "FAILED", "CANCELLED", "TIMED_OUT"].includes(
            d.build.status,
          )}
        >
          <Square size={13} /> Cancel build
        </Button>
        {d.build.error && <p role="alert">{d.build.error}</p>}
      </div>
      <div className="step-list">
        {d.build.config.steps.map((s, i) => {
          const run = d.steps.find((r) => r.name === s.name);
          return (
            <div className="panel step" key={i}>
              <span>
                {run?.exit_code === 0 ? (
                  <Check size={16} />
                ) : (
                  <Clock size={16} />
                )}
              </span>
              <strong>{s.name}</strong>
              <small>
                {run
                  ? run.exit_code === null
                    ? "Running"
                    : `Exit ${run.exit_code}`
                  : "Waiting"}
              </small>
            </div>
          );
        })}
      </div>
      <div className="panel">
        <div className="panel-heading">
          <h2>
            <Terminal size={16} /> Execution logs
          </h2>
          <a href={`/api/builds/${id}/logs?download=1`}>Download logs</a>
        </div>
        <div className="log-toolbar">
          <Search size={15} />
          <input
            aria-label="Search logs"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search output…"
          />
          <label className="checkbox">
            <input
              type="checkbox"
              checked={follow}
              onChange={(e) => setFollow(e.target.checked)}
            />
            Auto-scroll
          </label>
          <small>{connection}</small>
        </div>
        <div className="logs" tabIndex={0}>
          {lines.length ? (
            lines
              .filter((l) =>
                l.message.toLowerCase().includes(search.toLowerCase()),
              )
              .map((l) => (
                <pre
                  key={l.id}
                  className={
                    /error|failed|exception/i.test(l.message) ? "log-error" : ""
                  }
                >
                  <time>{new Date(l.created_at).toLocaleTimeString()}</time>
                  {l.message}
                </pre>
              ))
          ) : (
            <p>Waiting for persisted output…</p>
          )}
          <div ref={end} />
        </div>
      </div>
      <div className="panel">
        <div className="panel-heading">
          <h2>
            <Package size={16} /> Artifacts
          </h2>
          <span>SHA-256 verified downloads</span>
        </div>
        {d.artifacts.length ? (
          d.artifacts.map((a) => (
            <a
              className="project-row"
              key={a.id}
              href={`/api/artifacts/${a.id}/download`}
            >
              <Package size={16} />
              <div>
                {a.name}
                <small>
                  {(a.size / 1024).toFixed(1)} KiB · {a.sha256.slice(0, 16)}…
                </small>
              </div>
              <ArrowUpRight size={16} />
            </a>
          ))
        ) : (
          <Empty title="No artifacts collected">
            Configured outputs appear here after collection.
          </Empty>
        )}
      </div>
    </>
  );
}
