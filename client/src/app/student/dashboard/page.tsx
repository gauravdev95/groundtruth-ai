"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  Search,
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
import { useAuth } from "@/lib/auth-context";
import { firstNameOf } from "@/lib/auth";
import { fetchMyApplications, formatMatchScore, type Application } from "@/lib/api";
import {
  fetchDashboard,
  fetchSavedJobs,
  firstIncompleteStage,
  saveJob,
  stagePath,
  unsaveJob,
  type DashboardData,
} from "@/lib/student";

function DashboardContent() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [myApplications, setMyApplications] = useState<Application[]>([]);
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
      } else {
        await saveJob(jobId);
        setSavedIds((prev) => new Set(prev).add(jobId));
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

  const { profile, counts, applications, matches, open_jobs } = data;
  const c = profile.candidate;
  const completeness = profile.completeness;
  const firstName = firstNameOf(user?.full_name ?? c.full_name);
  const done = completeness.percent === 100;
  const improveStage = firstIncompleteStage(profile);

  const stats = [
    {
      icon: UserCheck,
      tone: "blue",
      num: `${completeness.percent}%`,
      label: "Profile complete",
      sub: done
        ? "Every section filled in."
        : `${completeness.missing.length} section${completeness.missing.length === 1 ? "" : "s"} still to fill.`,
      href: "/student/profile",
      link: "View profile",
    },
    {
      icon: Briefcase,
      tone: "purple",
      num: String(counts.applications),
      label: "Total applications",
      sub: "Roles you have applied to.",
      href: "#applications",
      link: "View applications",
    },
    {
      icon: Sparkles,
      tone: "green",
      num: String(counts.matches),
      label: "AI job matches",
      sub: "Roles matched to your profile.",
      href: "#recommended",
      link: "See matches",
    },
    {
      icon: Search,
      tone: "amber",
      num: String(counts.open_jobs),
      label: "Available open roles",
      sub: "Live on the platform right now.",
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
            Hi {firstName} —{" "}
            <span className="blue">here&apos;s your career progress.</span>
          </h1>
          <p className="gt-head-sub">
            Your profile, applications and matches — with AI-matched roles
            picked for you. Nothing here is a placeholder: an empty section
            means there is nothing in the database yet.
          </p>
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
      </header>

      <div className="gt-stats">
        {stats.map((s) => (
          <Link key={s.label} href={s.href} className="gt-stat">
            <span className={`gt-stat-icon ${s.tone}`} aria-hidden="true">
              <s.icon size={20} />
            </span>
            <span className="gt-stat-num">{s.num}</span>
            <span className="gt-stat-label">{s.label}</span>
            <span className="gt-stat-sub">{s.sub}</span>
            <span className="gt-stat-link">
              {s.link} <ArrowRight size={14} aria-hidden="true" />
            </span>
          </Link>
        ))}
      </div>

      <CareerReportModal open={reportOpen} onClose={() => setReportOpen(false)} />

      <div className="st-grid st-grid-2 st-section-gap">
        {/* Profile strength (real server score + what to improve) */}
        <ProfileStrengthCard profile={profile} />

        {/* Skill verification center (real engine statuses only) */}
        <SkillVerificationCenter profile={profile} />
      </div>

      {/* Online AI Monitoring (real stored data only) */}
      <div className="st-section-gap">
        <AiMonitoringCard profile={profile} />
      </div>

      {/* Applications */}
      <section id="applications" className="st-panel st-section-gap" aria-label="My applications">
        <div className="st-panel-head">
          <div>
            <h2>My applications</h2>
            <p className="st-panel-desc">Every application you have submitted through GroundTruth, newest first.</p>
          </div>
          <span className="st-panel-icon" aria-hidden="true">
            <Briefcase size={20} />
          </span>
        </div>
        {applications.length === 0 ? (
          <div className="st-empty-inline">
            <span className="st-empty-icon" aria-hidden="true">
              <Briefcase size={22} />
            </span>
            <h3>No applications yet</h3>
            <p>You haven&apos;t applied to any role yet. Browse the open roles and apply — your applications show up here with their status.</p>
            <Link href="/jobs" className="st-btn st-btn-blue st-btn-sm">
              <Search size={15} aria-hidden="true" /> Browse open roles
            </Link>
          </div>
        ) : (
          <table className="st-table">
            <thead>
              <tr>
                <th>Role</th>
                <th>Company</th>
                <th>Match</th>
                <th>Status</th>
                <th>Applied</th>
              </tr>
            </thead>
            <tbody>
              {applications.map((a) => (
                <tr key={a.id}>
                  <td>
                    <Link href={`/jobs/${a.job_id}`}>{a.job_title}</Link>
                  </td>
                  <td>{a.company_name ?? "—"}</td>
                  <td>{formatMatchScore(a.match_score) ?? "No score yet"}</td>
                  <td>
                    <span className="st-chip st-chip-blue">{a.status}</span>
                  </td>
                  <td>{new Date(a.created_at).toLocaleDateString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {saveError ? (
        <p className="st-error-text" role="alert" style={{ marginBottom: 12 }}>
          {saveError}
        </p>
      ) : null}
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
