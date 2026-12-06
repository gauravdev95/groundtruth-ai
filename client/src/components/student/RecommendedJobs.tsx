"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  CheckCircle2,
  MapPin,
  Sparkles,
} from "lucide-react";
import {
  applyToJob,
  employmentTypeLabel,
  formatMatchScore,
  formatSalaryRange,
} from "@/lib/api";
import {
  targetRoleLabel,
  type DashboardMatch,
  type DashboardOpenJob,
  type FullProfile,
  type JobSkillRef,
} from "@/lib/student";

interface RecJob {
  jobId: string;
  title: string;
  company: string | null;
  location: string | null;
  employmentType: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  createdAt: string;
  /** Cosine match score from the matching engine, or null when the pair
   * has not been scored yet (never invented). */
  score: string | null;
  skills: JobSkillRef[];
}

function norm(s: string): string {
  return s.toLowerCase().trim();
}

function initialsFor(name: string | null): string {
  if (!name) return "?";
  const parts = name.trim().split(/\s+/);
  return (parts[0]?.[0] ?? "?").toUpperCase() + (parts[1]?.[0] ?? "").toUpperCase();
}

function JobCard({
  job,
  profile,
  appliedStatus,
  saved,
  saving,
  onToggleSave,
  onApplied,
}: {
  job: RecJob;
  profile: FullProfile;
  appliedStatus: string | null;
  saved: boolean;
  saving: boolean;
  onToggleSave: (jobId: string) => void;
  onApplied: (jobId: string) => void;
}) {
  const [whyOpen, setWhyOpen] = useState(false);
  const [applying, setApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);

  const mine = useMemo(
    () => new Set(profile.skills.map((s) => norm(s.name))),
    [profile.skills],
  );
  const matched = job.skills.filter((s) => mine.has(norm(s.name)));
  const missing = job.skills.filter((s) => !mine.has(norm(s.name)));

  // "Why it matches" signals — every line is derived from real data:
  // skill overlap, project evidence for those skills, target-role words
  // in the title, and location. The score itself is the embedding
  // similarity; it is never decomposed into these signals.
  const signals: string[] = [];
  for (const s of matched.slice(0, 3)) {
    signals.push(`Your ${s.name} skill is required here.`);
  }
  const demonstrated = matched.filter((s) =>
    profile.projects.some((p) =>
      p.technologies.some((t) => norm(t) === norm(s.name)),
    ),
  );
  if (demonstrated.length > 0) {
    const project = profile.projects.find((p) =>
      p.technologies.some((t) => norm(t) === norm(demonstrated[0].name)),
    );
    signals.push(
      `${demonstrated[0].name} is demonstrated in your project “${project?.title ?? ""}”.`,
    );
  }
  const roleHit = profile.candidate.target_roles.find((r) =>
    norm(job.title).includes(norm(r)) ||
    norm(job.title).includes(norm(targetRoleLabel(r)).split(" ")[0]),
  );
  if (roleHit) {
    signals.push(`Matches your target role: ${targetRoleLabel(roleHit)}.`);
  }
  const loc = job.location ?? "";
  if (
    profile.candidate.location &&
    loc &&
    (norm(loc).includes(norm(profile.candidate.location)) ||
      norm(profile.candidate.location).includes(norm(loc)))
  ) {
    signals.push(`Location fits your preference: ${loc}.`);
  } else if (norm(loc).includes("remote")) {
    signals.push("Remote role — no relocation needed.");
  }
  if (signals.length === 0) {
    signals.push(
      "No direct skill overlap yet — this ranking comes from your overall profile embedding.",
    );
  }

  const salary = formatSalaryRange({
    salary_min: job.salaryMin,
    salary_max: job.salaryMax,
    salary_currency: "INR",
  });

  return (
    <article className="gt-job-card" aria-label={job.title}>
      <div className="gt-job-head">
        <span className="gt-company-mark" aria-hidden="true">
          {initialsFor(job.company)}
        </span>
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3>
            <Link href={`/jobs/${job.jobId}`}>{job.title}</Link>
          </h3>
          <p className="gt-job-meta">
            {job.company ?? "Unknown company"}
            {job.location ? ` · ${job.location}` : ""}
          </p>
        </div>
        {job.score !== null ? (
          <span className="gt-match-badge" title="Cosine similarity from the matching engine">
            <Sparkles size={14} aria-hidden="true" />
            {formatMatchScore(job.score)} match
          </span>
        ) : (
          <span className="gt-match-badge unscored">Not scored yet</span>
        )}
      </div>

      <div className="gt-job-tags">
        {job.employmentType ? (
          <span className="st-chip">{employmentTypeLabel(job.employmentType)}</span>
        ) : null}
        <span className="st-chip">{salary ?? "Salary not listed"}</span>
      </div>

      {matched.length > 0 ? (
        <p className="gt-job-skills">
          <strong>Matched skills:</strong>{" "}
          {matched.map((s) => (
            <span key={s.name} className="gt-skill-chip">
              {s.name}
            </span>
          ))}
        </p>
      ) : null}
      {missing.length > 0 ? (
        <p className="gt-job-skills">
          <strong>Missing skills:</strong>{" "}
          {missing.map((s) => (
            <span key={s.name} className="gt-skill-chip missing">
              {s.name}
            </span>
          ))}
        </p>
      ) : null}
      {job.skills.length === 0 ? (
        <p className="gt-job-skills">
          <strong>Skills:</strong> the recruiter didn&apos;t list any
          required skills for this role.
        </p>
      ) : null}

      <div className="gt-why">
        <p style={{ fontWeight: 800, fontSize: 13.5, color: "var(--gt-ink)" }}>
          Why it matches you
        </p>
        <ul>
          {signals.slice(0, whyOpen ? undefined : 2).map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ul>
        <button
          type="button"
          className="gt-why-toggle"
          aria-expanded={whyOpen}
          onClick={() => setWhyOpen((v) => !v)}
        >
          {whyOpen ? "Hide details" : "Why This Job?"}
        </button>
        {whyOpen ? (
          <p className="st-note" style={{ marginTop: 8 }}>
            The {job.score !== null ? `${formatMatchScore(job.score)} ` : ""}match
            score is the cosine similarity between your profile embedding and
            this job&apos;s embedding. It ranks roles for you — it is not a
            guarantee of selection.
          </p>
        ) : null}
      </div>

      <div className="gt-job-actions">
        <Link href={`/jobs/${job.jobId}`} className="st-btn st-btn-outline st-btn-sm">
          View Details <ArrowRight size={14} aria-hidden="true" />
        </Link>
        <button
          type="button"
          className="st-btn st-btn-outline st-btn-sm"
          disabled={saving}
          aria-pressed={saved}
          onClick={() => onToggleSave(job.jobId)}
        >
          {saved ? (
            <>
              <BookmarkCheck size={15} aria-hidden="true" /> Saved
            </>
          ) : (
            <>
              <Bookmark size={15} aria-hidden="true" /> Save Job
            </>
          )}
        </button>
        {appliedStatus !== null ? (
          <span className="st-chip st-chip-green">
            <CheckCircle2 size={14} aria-hidden="true" /> Applied
            {` · ${appliedStatus}`}
          </span>
        ) : (
          <button
            type="button"
            className="st-btn st-btn-blue st-btn-sm"
            disabled={applying}
            onClick={async () => {
              setApplying(true);
              setApplyError(null);
              try {
                await applyToJob(job.jobId);
                onApplied(job.jobId);
              } catch (err) {
                setApplyError(
                  err instanceof Error ? err.message : "Could not apply.",
                );
              } finally {
                setApplying(false);
              }
            }}
          >
            {applying ? "Applying…" : "Apply Now"}
          </button>
        )}
      </div>
      {applyError ? (
        <p className="st-error-text" role="alert">
          {applyError}
        </p>
      ) : null}
    </article>
  );
}

/**
 * Recommended Jobs For You — matches first (scored by the real matching
 * engine), then open roles the engine hasn't scored yet, labelled as
 * such. Filters are client-side over real data only.
 */
export function RecommendedJobs({
  matches,
  openJobs,
  profile,
  applied,
  savedIds,
  savingId,
  onToggleSave,
  onApplied,
}: {
  matches: DashboardMatch[];
  openJobs: DashboardOpenJob[];
  profile: FullProfile;
  /** jobId → application status for jobs the student already applied to. */
  applied: Map<string, string>;
  savedIds: Set<string>;
  savingId: string | null;
  onToggleSave: (jobId: string) => void;
  /** Called after a successful apply so the parent can refresh its real
   * application list (the new row comes from the server, never built
   * locally). */
  onApplied: (jobId: string) => void;
}) {
  const [sort, setSort] = useState<"best" | "latest">("best");
  const [chip, setChip] = useState<"all" | "remote" | "onsite" | "internship" | "salary">("all");
  const [place, setPlace] = useState("all");

  const jobs = useMemo<RecJob[]>(() => {
    const matchedIds = new Set(matches.map((m) => m.job_id));
    const list: RecJob[] = matches.map((m) => ({
      jobId: m.job_id,
      title: m.job_title,
      company: m.company_name,
      location: m.job_location,
      employmentType: null,
      salaryMin: null,
      salaryMax: null,
      createdAt: m.created_at,
      score: m.score,
      skills: m.skills,
    }));
    // Open jobs carry their own employment type + salary; matches join
    // the job row for those fields.
    const byId = new Map(openJobs.map((j) => [j.id, j]));
    for (const job of list) {
      const full = byId.get(job.jobId);
      if (full) {
        job.employmentType = full.employment_type;
        job.salaryMin = full.salary_min;
        job.salaryMax = full.salary_max;
        job.location = full.location ?? job.location;
      }
    }
    for (const j of openJobs) {
      if (!matchedIds.has(j.id)) {
        list.push({
          jobId: j.id,
          title: j.title,
          company: j.company_name,
          location: j.location,
          employmentType: j.employment_type,
          salaryMin: j.salary_min,
          salaryMax: j.salary_max,
          createdAt: j.created_at,
          score: null,
          skills: j.skills,
        });
      }
    }
    return list;
  }, [matches, openJobs]);

  const locations = useMemo(
    () =>
      [...new Set(jobs.map((j) => j.location).filter((l): l is string => Boolean(l)))].sort(),
    [jobs],
  );

  const filtered = useMemo(() => {
    let list = jobs.filter((j) => {
      if (place !== "all" && j.location !== place) return false;
      if (chip === "remote") return norm(j.location ?? "").includes("remote");
      if (chip === "onsite")
        return Boolean(j.location) && !norm(j.location ?? "").includes("remote");
      if (chip === "internship") return j.employmentType === "internship";
      if (chip === "salary") return j.salaryMin !== null || j.salaryMax !== null;
      return true;
    });
    list = [...list].sort((a, b) => {
      if (sort === "latest") return +new Date(b.createdAt) - +new Date(a.createdAt);
      const sa = a.score === null ? -1 : Number(a.score);
      const sb = b.score === null ? -1 : Number(b.score);
      return sb - sa;
    });
    return list;
  }, [jobs, chip, place, sort]);

  const chips: { value: typeof chip; label: string }[] = [
    { value: "all", label: "All" },
    { value: "remote", label: "Remote" },
    { value: "onsite", label: "On-site" },
    { value: "internship", label: "Internship" },
    { value: "salary", label: "Has salary" },
  ];

  return (
    <section id="recommended" className="st-section-gap" aria-label="Recommended jobs for you">
      <div className="st-panel-head">
        <div>
          <h2>Recommended Jobs For You</h2>
          <p className="st-panel-desc">
            AI-matched opportunities based on your skills, projects and career
            preferences. A match score ranks roles for you — it is not a
            guarantee of selection.
          </p>
        </div>
        <span className="st-panel-icon" aria-hidden="true">
          <Sparkles size={20} />
        </span>
      </div>

      {jobs.length === 0 ? (
        <div className="st-empty-inline">
          <span className="st-empty-icon" aria-hidden="true">
            <Briefcase size={22} />
          </span>
          <h3>No recommendations yet</h3>
          <p>
            Recommendations appear once roles are live and the matching engine
            has scored them against your profile. Complete your profile and
            check back.
          </p>
          <Link href="/jobs" className="st-btn st-btn-blue st-btn-sm">
            Browse all open roles
          </Link>
        </div>
      ) : (
        <>
          <div className="gt-filters" role="group" aria-label="Filter recommendations">
            <select
              className="st-input st-select"
              aria-label="Sort recommendations"
              value={sort}
              onChange={(e) => setSort(e.target.value as "best" | "latest")}
              style={{ maxWidth: 170 }}
            >
              <option value="best">Best Match</option>
              <option value="latest">Latest</option>
            </select>
            {chips.map((c) => (
              <button
                key={c.value}
                type="button"
                className={`gt-filter-chip${chip === c.value ? " active" : ""}`}
                aria-pressed={chip === c.value}
                onClick={() => setChip(c.value)}
              >
                {c.label}
              </button>
            ))}
            <span style={{ position: "relative", display: "inline-flex", alignItems: "center" }}>
              <MapPin size={15} aria-hidden="true" style={{ position: "absolute", left: 10, color: "var(--gt-slate)" }} />
              <select
                className="st-input st-select"
                aria-label="Filter by location"
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                style={{ maxWidth: 190, paddingLeft: 32 }}
              >
                <option value="all">All locations</option>
                {locations.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </span>
          </div>

          <p style={{ color: "var(--gt-slate)", fontSize: 13.5, fontWeight: 600, margin: "14px 0" }}>
            {filtered.length} recommendation{filtered.length === 1 ? "" : "s"}
            {matches.length === 0 ? " — none scored by the matching engine yet" : ""}
          </p>

          {filtered.length === 0 ? (
            <div className="st-empty-inline">
              <h3>No roles match these filters</h3>
              <p>Try a different filter or location.</p>
              <button
                type="button"
                className="st-btn st-btn-outline st-btn-sm"
                onClick={() => {
                  setChip("all");
                  setPlace("all");
                  setSort("best");
                }}
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="gt-job-grid">
              {filtered.map((job) => (
                <JobCard
                  key={job.jobId}
                  job={job}
                  profile={profile}
                  appliedStatus={applied.get(job.jobId) ?? null}
                  saved={savedIds.has(job.jobId)}
                  saving={savingId === job.jobId}
                  onToggleSave={onToggleSave}
                  onApplied={onApplied}
                />
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
