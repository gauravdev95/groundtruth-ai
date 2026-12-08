"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Briefcase, CheckCircle2, ChevronDown, Search, XCircle } from "lucide-react";
import { formatMatchScore, type Application } from "@/lib/api";

/**
 * Application Tracker (Phase 7) — the real journey of every application
 * the student submitted, from GET /api/applications/mine.
 *
 * Real statuses only (DB CHECK): applied, reviewing, interview, offer,
 * rejected, withdrawn. There is NO "shortlisted" and NO "selected" in
 * this system — the journey is Applied → Under Review → Interview →
 * Offer, with Rejected / Withdrawn as terminal states. No status
 * history is stored, so a terminal application shows its end state
 * instead of a guessed step. "Last update" is the real `updated_at`.
 */

const JOURNEY = ["Applied", "Under Review", "Interview", "Offer"] as const;

const STATUS_STEP: Record<string, number> = {
  applied: 0,
  reviewing: 1,
  interview: 2,
  offer: 3,
};

const TERMINAL: Record<string, string> = {
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};

const NEXT_ACTION: Record<string, string> = {
  applied:
    "Application received — the recruiter is reviewing it. No action needed yet.",
  reviewing:
    "Under review — no action needed. Use the time to prepare for a possible interview.",
  interview:
    "Interview stage — check your messages for the schedule and details.",
  offer: "Offer received — check your messages for the offer details and next steps.",
  rejected:
    "This application was not successful. Your recommended jobs below have similar roles to try next.",
  withdrawn: "You withdrew this application.",
};

function statusChip(status: string): string {
  if (status === "offer") return "st-chip st-chip-green";
  if (status === "rejected" || status === "withdrawn") return "st-chip gt-chip-muted";
  return "st-chip st-chip-blue";
}

/** Status breakdown donut: real counts per status, drawn as SVG ring
 *  segments. Only statuses that actually occur are shown. */
const DONUT_ORDER = [
  { status: "reviewing", label: "Reviewing", color: "#394bff" },
  { status: "interview", label: "Interview", color: "#7655f5" },
  { status: "offer", label: "Offer", color: "#16a34a" },
  { status: "rejected", label: "Rejected", color: "#f97316" },
  { status: "applied", label: "Applied", color: "#94a3b8" },
  { status: "withdrawn", label: "Withdrawn", color: "#cbd5e1" },
] as const;

function StatusDonut({ applications }: { applications: Application[] }) {
  const [mounted, setMounted] = useState(false);
  const reduced =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  useEffect(() => {
    if (reduced) {
      setMounted(true);
      return;
    }
    const raf = requestAnimationFrame(() => setMounted(true));
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  const total = applications.length;
  const counts = new Map<string, number>();
  for (const a of applications) {
    counts.set(a.status, (counts.get(a.status) ?? 0) + 1);
  }
  const parts = DONUT_ORDER.filter((p) => (counts.get(p.status) ?? 0) > 0).map(
    (p) => ({ ...p, count: counts.get(p.status) ?? 0 }),
  );

  const R = 56;
  const C = 2 * Math.PI * R;
  let offset = 0;
  const segments = parts.map((p) => {
    const len = (p.count / total) * C;
    const seg = { ...p, len, start: offset };
    offset += len;
    return seg;
  });

  return (
    <div className="gt-donut-wrap">
      <svg
        className="gt-donut"
        viewBox="0 0 140 140"
        role="img"
        aria-label={`${total} applications: ${parts
          .map((p) => `${p.count} ${p.label.toLowerCase()}`)
          .join(", ")}`}
      >
        <circle cx="70" cy="70" r={R} className="gt-donut-track" />
        <g transform="rotate(-90 70 70)">
          {segments.map((s) => (
            <circle
              key={s.status}
              cx="70"
              cy="70"
              r={R}
              className="gt-donut-seg"
              stroke={s.color}
              strokeDasharray={`${mounted ? s.len : 0} ${C}`}
              strokeDashoffset={-s.start}
            />
          ))}
        </g>
        <text x="70" y="66" textAnchor="middle" className="gt-donut-num">
          {total}
        </text>
        <text x="70" y="86" textAnchor="middle" className="gt-donut-cap">
          Applications
        </text>
      </svg>
      <ul className="gt-donut-legend">
        {parts.map((p) => (
          <li key={p.status}>
            <span
              className="gt-donut-dot"
              style={{ background: p.color }}
              aria-hidden="true"
            />
            {p.label}
            <strong>{p.count}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Journey({ status }: { status: string }) {
  const step = STATUS_STEP[status];
  const terminal = TERMINAL[status];
  if (terminal) {
    return (
      <p className="gt-tracker-terminal">
        <XCircle size={15} aria-hidden="true" /> Ended: {terminal}
      </p>
    );
  }
  if (step === undefined) {
    // Unknown status value — show it as-is rather than guessing a step.
    return <p className="gt-tracker-terminal">Status: {status}</p>;
  }
  return (
    <ol className="gt-tracker-steps" aria-label={`Application progress: ${JOURNEY[step]}`}>
      {JOURNEY.map((label, i) => (
        <li
          key={label}
          className={
            i < step ? "done" : i === step ? "current" : ""
          }
          aria-current={i === step ? "step" : undefined}
        >
          <span className="gt-tracker-dot" aria-hidden="true">
            {i < step ? <CheckCircle2 size={16} /> : null}
          </span>
          <span className="gt-tracker-step-label">{label}</span>
        </li>
      ))}
    </ol>
  );
}

function ApplicationCard({ app }: { app: Application }) {
  const score = formatMatchScore(app.match_score);
  return (
    <article className="gt-tracker-card" aria-label={`${app.job_title} application`}>
      <div className="gt-tracker-head">
        <div style={{ minWidth: 0, flex: 1 }}>
          <h3>
            <Link href={`/jobs/${app.job_id}`}>{app.job_title}</Link>
          </h3>
          <p className="gt-job-meta">
            {app.company_name ?? "Unknown company"}
            {app.job_location ? ` · ${app.job_location}` : ""}
            {score ? ` · ${score} match` : ""}
          </p>
        </div>
        <span className={statusChip(app.status)}>{app.status}</span>
      </div>

      <Journey status={app.status} />

      <div className="gt-tracker-meta">
        <span>
          Applied {new Date(app.created_at).toLocaleDateString()}
        </span>
        <span>
          Last update {new Date(app.updated_at).toLocaleDateString()}
        </span>
      </div>

      <p className="gt-tracker-next">
        <strong>Next:</strong> {NEXT_ACTION[app.status] ?? "No further action listed."}
      </p>
    </article>
  );
}

export function ApplicationTracker({
  applications,
}: {
  applications: Application[];
}) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? applications : applications.slice(0, 5);

  return (
    <section id="applications" className="st-section-gap" aria-label="Application tracker">
      <div className="st-panel-head">
        <div>
          <h2>Application Tracker</h2>
          <p className="st-panel-desc">
            Every application you have submitted, newest first — with its real
            status and last update.
          </p>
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
          <p>
            You haven&apos;t applied to any role yet. Browse the open roles and
            apply — your applications show up here with their status.
          </p>
          <Link href="/jobs" className="st-btn st-btn-blue st-btn-sm">
            <Search size={15} aria-hidden="true" /> Browse open roles
          </Link>
        </div>
      ) : (
        <>
          <StatusDonut applications={applications} />
          <div className="gt-tracker-list">
            {shown.map((a) => (
              <ApplicationCard key={a.id} app={a} />
            ))}
          </div>
          {applications.length > 5 ? (
            <button
              type="button"
              className="st-btn st-btn-outline st-btn-sm"
              aria-expanded={expanded}
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded
                ? "Show less"
                : `View all (${applications.length})`}
              <ChevronDown
                size={15}
                aria-hidden="true"
                style={{
                  transform: expanded ? "rotate(180deg)" : "none",
                  transition: "transform 0.2s ease",
                }}
              />
            </button>
          ) : null}
        </>
      )}
    </section>
  );
}
