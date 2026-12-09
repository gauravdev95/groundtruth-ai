"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Code2,
  Github,
  Search,
  Send,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { StudentShell } from "@/components/student/StudentShell";
import {
  AiMonitoringCard,
  ProfileStrengthCard,
} from "@/components/student/ProfileStrength";
import { SkillVerificationCenter } from "@/components/student/SkillVerificationCenter";
import { CareerReportModal } from "@/components/student/CareerReportModal";
import { RecommendedJobs } from "@/components/student/RecommendedJobs";
import { ApplicationTracker } from "@/components/student/ApplicationTracker";
import { CareerInsights } from "@/components/student/CareerInsights";
import { useAuth } from "@/lib/auth-context";
import { firstNameOf } from "@/lib/auth";
import { fetchMyApplications, type Application } from "@/lib/api";
import {
  fetchDashboard,
  fetchSavedJobs,
  firstIncompleteStage,
  saveJob,
  stagePath,
  unsaveJob,
  type DashboardData,
  type SavedJob,
} from "@/lib/student";

/** Smooth count-up for a stat number. Reduced motion shows the final
 *  value at once. */
function useCountUp(target: number, duration = 900) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setValue(Math.round(target * eased));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

function StatCard({
  icon: Icon,
  tone,
  value,
  suffix,
  label,
  sub,
  href,
  link,
  index,
}: {
  icon: typeof Briefcase;
  tone: string;
  value: number;
  suffix?: string;
  label: string;
  sub: string;
  href: string;
  link: string;
  index: number;
}) {
  const shown = useCountUp(value);
  return (
    <Link
      href={href}
      className="gt-stat"
      style={{ "--i": index } as React.CSSProperties}
    >
      <span className={`gt-stat-icon ${tone}`} aria-hidden="true">
        <Icon size={20} />
      </span>
      <span className="gt-stat-num">
        {shown}
        {suffix}
      </span>
      <span className="gt-stat-label">{label}</span>
      <span className="gt-stat-sub">{sub}</span>
      <span className="gt-stat-link">
        {link} <ArrowRight size={14} aria-hidden="true" />
      </span>
    </Link>
  );
}

/** Saved Jobs on the dashboard: the real saved list (already fetched
 *  for the save buttons), with an unsave action and an honest empty
 *  state. Full details live on /student/saved-jobs. */
function SavedJobsSection({
  saved,
  savingId,
  onToggleSave,
}: {
  saved: SavedJob[];
  savingId: string | null;
  onToggleSave: (jobId: string) => void;
}) {
  return (
    <section className="st-panel" aria-label="Saved jobs">
      <div className="st-panel-head">
        <div>
          <h2>Saved Jobs</h2>
          <p className="st-panel-desc">
            Roles you bookmarked to come back to.
          </p>
        </div>
        <Link href="/student/saved-jobs" className="st-link">
          View all <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </div>
      {saved.length === 0 ? (
        <div className="st-empty-inline">
          <span className="st-empty-icon" aria-hidden="true">
            <Bookmark size={22} />
          </span>
          <h3>No saved jobs yet</h3>
          <p>
            Bookmark a role from your recommendations and it shows up here.
          </p>
          <Link href="/jobs" className="st-btn st-btn-blue st-btn-sm">
            <Search size={15} aria-hidden="true" /> Browse open roles
          </Link>
        </div>
      ) : (
        <div className="gt-saved-list">
          {saved.slice(0, 5).map((job) => (
            <article className="gt-saved-row" key={job.job_id}>
              <div style={{ minWidth: 0, flex: 1 }}>
                <h3>
                  <Link href={`/jobs/${job.job_id}`}>{job.job_title}</Link>
                </h3>
                <p className="gt-job-meta">
                  {job.company_name ?? "Unknown company"}
                  {job.job_location ? ` · ${job.job_location}` : ""}
                  {job.employment_type ? ` · ${job.employment_type}` : ""}
                </p>
              </div>
              <button
                type="button"
                className="st-btn st-btn-outline st-btn-sm"
                onClick={() => onToggleSave(job.job_id)}
                disabled={savingId === job.job_id}
                aria-label={`Remove ${job.job_title} from saved jobs`}
              >
                <BookmarkCheck size={15} aria-hidden="true" /> Saved
              </button>
            </article>
          ))}
        </div>
      )}
      {saved.length > 5 ? (
        <p className="gt-saved-more">
          And {saved.length - 5} more —{" "}
          <Link href="/student/saved-jobs">view all saved jobs</Link>.
        </p>
      ) : null}
    </section>
  );
}

/** AI Assistant card: a question box on the dashboard. Submitting opens
 *  the assistant panel and sends the question as a real message; an
 *  empty submit just opens the panel. */
function AiAssistantCard() {
  const [question, setQuestion] = useState("");
  function ask(e: FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (q) {
      window.dispatchEvent(
        new CustomEvent("gt:assistant-ask", { detail: { prompt: q } }),
      );
      setQuestion("");
    } else {
      window.dispatchEvent(new CustomEvent("gt:open-assistant"));
    }
  }
  return (
    <section className="st-panel gt-assistant-card" aria-label="AI Assistant">
      <div className="st-panel-head">
        <div>
          <h2>AI Assistant</h2>
          <p className="st-panel-desc">
            Get personalized help for your career, skills and job search.
          </p>
        </div>
        <span className="st-panel-icon" aria-hidden="true">
          <Sparkles size={20} />
        </span>
      </div>
      <form className="gt-assistant-form" onSubmit={ask}>
        <Sparkles size={17} aria-hidden="true" />
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about jobs, skills, interviews or your profile…"
          aria-label="Ask the AI assistant"
        />
        <button type="submit" aria-label="Send to AI Assistant">
          <Send size={17} aria-hidden="true" />
        </button>
      </form>
    </section>
  );
}

function DashboardContent() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [myApplications, setMyApplications] = useState<Application[]>([]);
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    Promise.all([fetchDashboard(), fetchMyApplications(), fetchSavedJobs()])
      .then(([dashboard, apps, saved]) => {
        setData(dashboard);
        setMyApplications(apps);
        setSavedJobs(saved);
        setSavedIds(new Set(saved.map((s) => s.job_id)));
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your dashboard."))
      .finally(() => setLoading(false));
  }, []);

  const appliedMap = useMemo(
    () => new Map(myApplications.map((a) => [a.job_id, a.status])),
    [myApplications],
  );

  async function toggleSave(jobId: string) {
    if (savingId !== null) return;
    setSaveError(null);
    setSavingId(jobId);
    try {
      if (savedIds.has(jobId)) {
        await unsaveJob(jobId);
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
        setSavedJobs((prev) => prev.filter((j) => j.job_id !== jobId));
      } else {
        // saveJob returns the created row, so the saved list stays real.
        const saved = await saveJob(jobId);
        setSavedIds((prev) => new Set(prev).add(jobId));
        setSavedJobs((prev) => [saved, ...prev]);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not update saved jobs.",
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleApplied() {
    // Re-fetch the real list — the new row comes from the server.
    try {
      setMyApplications(await fetchMyApplications());
    } catch {
      // The apply itself succeeded; the list refreshes on next load.
    }
  }

  if (loading) {
    return (
      <div className="st-loading" role="status" aria-label="Loading">
        <span className="st-spinner" aria-hidden="true" />
        <p>Loading your dashboard…</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="st-empty">
        <h2>Couldn&apos;t load your dashboard</h2>
        <p>{error ?? "Something went wrong."}</p>
        <button type="button" className="st-btn st-btn-blue" onClick={() => window.location.reload()}>
          Try again
        </button>
      </div>
    );
  }

  const { profile, counts, matches, open_jobs } = data;
  const c = profile.candidate;
  const completeness = profile.completeness;
  const firstName = firstNameOf(user?.full_name ?? c.full_name);
  const done = completeness.percent === 100;
  const improveStage = firstIncompleteStage(profile);

  const stats = [
    {
      icon: UserCheck,
      tone: "blue",
      value: completeness.percent,
      suffix: "%",
      label: "Profile Completion",
      sub: done
        ? "Every section filled in."
        : `${completeness.missing.length} section${completeness.missing.length === 1 ? "" : "s"} still to fill.`,
      href: "/student/profile",
      link: "View profile",
    },
    {
      icon: Briefcase,
      tone: "purple",
      value: counts.applications,
      label: "Total Applications",
      sub: "Jobs you have applied to.",
      href: "#applications",
      link: "View applications",
    },
    {
      icon: Sparkles,
      tone: "green",
      value: counts.matches,
      label: "AI Job Matches",
      sub: "Roles matched to your skills and profile.",
      href: "#recommended",
      link: "See matches",
    },
    {
      icon: Search,
      tone: "amber",
      value: counts.open_jobs,
      label: "Available Open Roles",
      sub: "Live opportunities on the platform.",
      href: "/jobs",
      link: "Browse roles",
    },
  ];

  return (
    <>
      <header className="gt-head">
        <div>
          <p className="gt-eyebrow">Student dashboard</p>
          <h1>
            Welcome back, <span className="blue">{firstName}!</span>{" "}
            <span aria-hidden="true">👋</span>
          </h1>
          <p className="gt-head-sub">
            Your career journey, applications and verified skills — all in
            one place.
          </p>
        </div>
        <div className="gt-head-right">
          <div className="gt-head-deco" aria-hidden="true">
            <span className="gt-deco-chip gt-deco-a">
              <Github size={20} />
            </span>
            <span className="gt-deco-chip gt-deco-b">
              <Code2 size={24} />
            </span>
            <span className="gt-deco-chip gt-deco-c">
              <BadgeCheck size={20} />
            </span>
          </div>
          <div className="gt-head-actions">
            <button
              type="button"
              className="st-btn st-btn-blue"
              onClick={() => setReportOpen(true)}
            >
              <Sparkles size={16} aria-hidden="true" /> AI Career Report
            </button>
            <Link
              href={stagePath(improveStage)}
              className="st-btn st-btn-outline"
            >
              Improve My Profile <ArrowRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <div className="gt-stats">
        {stats.map((s, i) => (
          <StatCard key={s.label} {...s} index={i} />
        ))}
      </div>

      <CareerReportModal open={reportOpen} onClose={() => setReportOpen(false)} />

      {saveError ? (
        <p className="st-error-text" role="alert" style={{ marginBottom: 12 }}>
          {saveError}
        </p>
      ) : null}

      <div className="gt-dash-grid">
        <div className="gt-dash-col">
          {/* Profile strength (real server score + what to improve) */}
          <ProfileStrengthCard profile={profile} />

          {/* Applications — real journey from GET /api/applications/mine */}
          <ApplicationTracker applications={myApplications} />

          <RecommendedJobs
            matches={matches}
            openJobs={open_jobs}
            profile={profile}
            applied={appliedMap}
            savedIds={savedIds}
            savingId={savingId}
            onToggleSave={toggleSave}
            onApplied={handleApplied}
          />

          <SavedJobsSection
            saved={savedJobs}
            savingId={savingId}
            onToggleSave={toggleSave}
          />
        </div>
        <div className="gt-dash-col">
          {/* Skill verification center (real engine statuses only) */}
          <SkillVerificationCenter profile={profile} />

          <AiAssistantCard />

          <CareerInsights profile={profile} openJobs={open_jobs} />
        </div>
      </div>

      {/* Online AI Monitoring (real stored data only) */}
      <div className="st-section-gap">
        <AiMonitoringCard profile={profile} />
      </div>
    </>
  );
}

export default function StudentDashboardPage() {
  return (
    <RequireAuth roles={["candidate"]}>
      <StudentShell>
        <DashboardContent />
      </StudentShell>
    </RequireAuth>
  );
}
