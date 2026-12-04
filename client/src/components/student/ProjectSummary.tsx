import type { Project } from "@/lib/student";

/** One selected project, rendered the same everywhere it appears
 *  (onboarding stages, student profile page, recruiter evidence view
 *  uses its own layout). The profile page additionally shows the date
 *  range and repository link — opt in with `showDates` / `showRepoUrl`. */
export function ProjectSummary({
  project,
  showDates = false,
  showRepoUrl = false,
}: {
  project: Project;
  showDates?: boolean;
  showRepoUrl?: boolean;
}) {
  return (
    <div style={{ flex: 1, minWidth: 0 }}>
      <h3>{project.title}</h3>
      <p className="st-list-meta">
        {project.kind === "repository" ? "Linked repository" : "Described project"}
        {project.role ? ` · ${project.role}` : ""}
        {showDates && project.started_at ? ` · ${project.started_at.slice(0, 4)}` : ""}
        {showDates && project.ended_at ? `–${project.ended_at.slice(0, 4)}` : ""}
      </p>
      {project.description ? <p className="st-list-meta">{project.description}</p> : null}
      {project.technologies.length ? (
        <div className="st-chip-row">
          {project.technologies.map((t) => (
            <span key={t} className="st-chip">{t}</span>
          ))}
        </div>
      ) : null}
      {showRepoUrl && project.repo_url ? (
        <p className="st-list-meta">
          <a
            href={project.repo_url}
            target="_blank"
            rel="noreferrer"
            style={{ color: "var(--blue)", fontWeight: 700 }}
          >
            {project.repo_url}
          </a>
        </p>
      ) : null}
    </div>
  );
}
