"use client";
import { useState } from "react";
import Link from "next/link";
import { Users, UserPlus } from "lucide-react";
import { Button } from "./ui/button";
import { useTeam } from "../hooks/use-team";

type Project = { id: string; name: string; role: string };
export function TeamManagement({ projects }: { projects: Project[] }) {
  const [selected, setSelected] = useState("");
  const project =
    projects.find((p) => p.id === selected) ||
    projects.find((p) => p.role === "OWNER") ||
    projects[0];
  if (!project)
    return (
      <div className="panel empty">
        <Users size={28} />
        <h2>No project team yet</h2>
        <p>Create a project to add teammates and manage their access.</p>
        <Link href="/projects">Create a project</Link>
      </div>
    );
  return (
    <>
      <div className="panel form-row">
        <label>
          Project team
          <select
            value={project.id}
            onChange={(e) => setSelected(e.target.value)}
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <p className="muted">Access is managed separately for each project.</p>
      </div>
      <ProjectTeam key={project.id} project={project} />
    </>
  );
}
function ProjectTeam({ project }: { project: Project }) {
  const { members, change } = useTeam(project.id);
  const [notice, setNotice] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"DEVELOPER" | "VIEWER">("DEVELOPER");
  const owner = project.role === "OWNER";
  return (
    <>
      {notice && (
        <p className="team-notice" role="status">
          {notice}
        </p>
      )}
      {change.error && (
        <p className="alert" role="alert">
          {change.error.message}
        </p>
      )}
      {owner ? (
        <form
          className="panel"
          onSubmit={async (e) => {
            e.preventDefault();
            setNotice("");
            try {
              await change.mutateAsync({ email: email.trim(), role });
              setEmail("");
              setNotice("Teammate added. Project access is active.");
            } catch {
              /* Mutation error is displayed above. */
            }
          }}
        >
          <div className="panel-heading">
            <h2>
              <UserPlus size={17} /> Add teammate
            </h2>
          </div>
          <p className="team-help">
            Ask your teammate to create a BuildGrid account first, then add
            their email here. No invitation email is sent.
          </p>
          <div className="form-row">
            <label>
              Teammate email
              <input
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@example.com"
              />
            </label>
            <label>
              Project role
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as typeof role)}
              >
                <option value="DEVELOPER">
                  Developer — run builds and view results
                </option>
                <option value="VIEWER">Viewer — view results only</option>
              </select>
            </label>
            <Button disabled={change.isPending}>
              <UserPlus size={15} />
              {change.isPending ? "Adding…" : "Add teammate"}
            </Button>
          </div>
        </form>
      ) : (
        <p className="team-help">
          Only the project owner can add teammates or change their access.
        </p>
      )}
      <div className="panel">
        <div className="panel-heading">
          <h2>{project.name} members</h2>
          <span>{members.data?.length ?? "—"} members</span>
        </div>
        {members.isPending && (
          <p className="team-help" role="status">
            Loading teammates…
          </p>
        )}
        {members.error && (
          <p className="alert" role="alert">
            {members.error.message}
          </p>
        )}
        {members.data?.map((member) => (
          <div className="project-row team-member" key={member.id}>
            <Users size={18} />
            <div>
              {member.name}
              <small>{member.email}</small>
            </div>
            {owner && member.role !== "OWNER" ? (
              <>
                <select
                  aria-label={`Role for ${member.email}`}
                  value={member.role}
                  disabled={change.isPending}
                  onChange={async (e) => {
                    setNotice("");
                    try {
                      await change.mutateAsync({
                        email: member.email,
                        role: e.target.value as "DEVELOPER" | "VIEWER",
                      });
                      setNotice("Teammate role updated.");
                    } catch {
                      /* Display mutation error. */
                    }
                  }}
                >
                  <option value="DEVELOPER">Developer</option>
                  <option value="VIEWER">Viewer</option>
                </select>
                <Button
                  variant="ghost"
                  disabled={change.isPending}
                  aria-label={`Remove ${member.email}`}
                  onClick={async () => {
                    setNotice("");
                    try {
                      await change.mutateAsync({ memberId: member.id });
                      setNotice("Teammate removed from this project.");
                    } catch {
                      /* Display mutation error. */
                    }
                  }}
                >
                  Remove
                </Button>
              </>
            ) : (
              <span className="badge">{member.role.toLowerCase()}</span>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
