"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  Briefcase,
  Code2,
  Github,
  Search,
  Sparkles,
  UserCheck,
} from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { StudentShell } from "@/components/student/StudentShell";
import { ProfileStrengthCard } from "@/components/student/ProfileStrength";
import { CareerReportModal } from "@/components/student/CareerReportModal";
import { ApplicationTracker } from "@/components/student/ApplicationTracker";
import { useAuth } from "@/lib/auth-context";
import { firstNameOf } from "@/lib/auth";
import { fetchMyApplications, type Application } from "@/lib/api";
import {
  fetchDashboard,
  firstIncompleteStage,
  stagePath,
  type DashboardData,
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

function DashboardContent() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [myApplications, setMyApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);

  useEffect(() => {
    Promise.all([fetchDashboard(), fetchMyApplications()])
      .then(([dashboard, apps]) => {
        setData(dashboard);
        setMyApplications(apps);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your dashboard."))
      .finally(() => setLoading(false));
  }, []);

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

  const { profile, counts } = data;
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
      href: "/student/applications",
      link: "View applications",
    },
    {
      icon: Sparkles,
      tone: "green",
      value: counts.matches,
      label: "AI Job Matches",
      sub: "Roles matched to your skills and profile.",
      href: "/student/matches",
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

      {/* Overview keeps only the important parts: profile strength and
          the application tracker. Everything else lives on its own
          page — Jobs, AI Matches, Applications, Learning, Career
          Insights, Saved Jobs, Assessments, Profile. */}
      <div className="gt-dash-col">
        {/* Profile strength (real server score + what to improve) */}
        <ProfileStrengthCard profile={profile} />

        {/* Applications — real journey from GET /api/applications/mine */}
        <ApplicationTracker applications={myApplications} />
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
