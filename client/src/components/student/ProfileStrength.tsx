"use client";

import Link from "next/link";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Circle,
  Radar,
  Target,
} from "lucide-react";
import {
  aiMonitoring,
  firstIncompleteStage,
  IMPROVE_META,
  improveProfileItems,
  stagePath,
  type FullProfile,
  type SectionKey,
} from "@/lib/student";

/**
 * Profile Strength — the score is the server's completeness percent
 * (never invented), and every section below is one of the server's five
 * real sections with its real weight (basic 35, project 35, coding 10,
 * certificates 5, experience 15). Education, technical skills and career
 * preferences live inside "Basic info" (degree/branch/year, skills,
 * target roles) — they are sub-items, not separate sections. A resume is
 * shown separately: it is real and useful, but it is NOT counted in the
 * completeness percent. Completing an item changes the server response,
 * which raises the score shown here.
 */
export function ProfileStrengthCard({ profile }: { profile: FullProfile }) {
  const completeness = profile.completeness;
  const items = improveProfileItems(profile);
  const done = completeness.percent === 100;
  const improveStage = firstIncompleteStage(profile);
  const sectionOrder: SectionKey[] = [
    "basic",
    "projects",
    "coding",
    "certificates",
    "experience",
  ];
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - completeness.percent / 100);
  const resumeCount = profile.resumes.length;

  return (
    <section className="st-panel" aria-label="Profile strength">
      <div className="st-panel-head">
        <div>
          <h2>Profile strength</h2>
          <p className="st-panel-desc">
            {done
              ? "Every section filled in — this is your strongest profile."
              : "Your real strength score from the server. Each item below raises it when you complete it."}
          </p>
        </div>
        <span className="st-panel-icon" aria-hidden="true">
          <Target size={20} />
        </span>
      </div>

      <div className="gt-ring-wrap">
        <svg
          className="gt-ring"
          width="128"
          height="128"
          viewBox="0 0 128 128"
          role="progressbar"
          aria-valuenow={completeness.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Profile strength"
        >
          <circle cx="64" cy="64" r={radius} className="gt-ring-track" />
          <circle
            cx="64"
            cy="64"
            r={radius}
            className="gt-ring-fill"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
          />
          <text x="64" y="60" textAnchor="middle" className="gt-ring-pct">
            {completeness.percent}%
          </text>
          <text x="64" y="80" textAnchor="middle" className="gt-ring-sub">
            complete
          </text>
        </svg>
        <div>
          <p style={{ fontWeight: 800, color: "var(--gt-ink)" }}>
            {completeness.percent} / 100 points earned
          </p>
          <p className="st-panel-desc">
            {done
              ? "All five sections are complete."
              : `${completeness.missing.length} section${completeness.missing.length === 1 ? "" : "s"} still to fill — ${items
                  .map((i) => i.label)
                  .join(", ")}.`}
          </p>
          <p className="st-panel-desc" style={{ marginTop: 6 }}>
            Resume:{" "}
            {resumeCount > 0
              ? `${resumeCount} uploaded — useful for recruiters, but not counted in this score.`
              : "not uploaded yet — useful for recruiters, but not counted in this score."}
          </p>
          <div style={{ marginTop: 12 }}>
            {done ? (
              <Link href="/student/profile" className="st-btn st-btn-outline st-btn-sm">
                View profile <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : (
              <Link
                href={stagePath(improveStage)}
                className="st-btn st-btn-blue st-btn-sm"
              >
                Complete Your Profile <ArrowRight size={14} aria-hidden="true" />
              </Link>
            )}
          </div>
        </div>
      </div>

      <div className="gt-section-list" style={{ marginTop: 18 }}>
        {sectionOrder.map((key) => {
          const meta = IMPROVE_META[key];
          const section = completeness.sections[key];
          return (
            <div key={key} className="gt-section-row">
              {section.done ? (
                <CheckCircle2
                  size={18}
                  aria-hidden="true"
                  style={{ color: "var(--gt-green)", flexShrink: 0 }}
                />
              ) : (
                <Circle
                  size={18}
                  aria-hidden="true"
                  style={{ color: "var(--gt-slate)", flexShrink: 0 }}
                />
              )}
              <span style={{ flex: 1 }}>
                <strong>{meta.label}</strong>
                <span style={{ color: "var(--gt-slate)" }}>
                  {" "}
                  — {section.detail}
                </span>
              </span>
              <span className="st-chip st-chip-blue">
                {section.done ? `+${meta.points} pts` : `${meta.points} pts`}
              </span>
              {!section.done ? (
                <Link href={meta.href} className="st-btn st-btn-outline st-btn-sm">
                  Add <ArrowRight size={14} aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/**
 * Online AI Monitoring — status, last checked time and findings derived
 * ONLY from real stored data (single project, coding profiles,
 * certificates, resume, GitHub username, completeness). No fake live
 * feed, no invented activity, no fake scores. When there is nothing to
 * flag, it says so honestly.
 */
export function AiMonitoringCard({
  profile,
  summary,
}: {
  profile: FullProfile;
  /** Summary variant (profile page): status + top findings only. */
  summary?: boolean;
}) {
  const monitoring = aiMonitoring(profile);
  const live = monitoring.status === "live";
  const findings = summary ? monitoring.findings.slice(0, 3) : monitoring.findings;
  return (
    <section className="st-panel" aria-label="AI monitoring">
      <div className="st-panel-head">
        <div>
          <h2>AI Monitoring</h2>
          <p className="st-panel-desc">
            {live
              ? "Monitoring your profile and evidence online — findings below come only from your stored profile data."
              : "Monitoring is paused until onboarding is complete — finish your profile and it starts."}
          </p>
        </div>
        <span className="st-panel-icon" aria-hidden="true">
          <Radar size={20} />
        </span>
      </div>
      <div className="st-kv">
        <div className="st-kv-row">
          <span>Status</span>
          <strong>
            <span
              aria-hidden="true"
              style={{
                display: "inline-block",
                width: 9,
                height: 9,
                borderRadius: "50%",
                background: live ? "#16a34a" : "#d97706",
                marginRight: 7,
              }}
            />
            {live ? "Monitoring live" : "Paused"}
          </strong>
        </div>
        <div className="st-kv-row">
          <span>Last checked</span>
          <strong>{new Date(monitoring.lastCheckedAt).toLocaleString()}</strong>
        </div>
        <div className="st-kv-row">
          <span>Findings</span>
          <strong>
            {monitoring.findings.length === 0
              ? "All clear"
              : `${monitoring.findings.length} item${monitoring.findings.length === 1 ? "" : "s"} to review`}
          </strong>
        </div>
      </div>
      {monitoring.findings.length === 0 ? (
        <div className="st-empty-inline">
          <span className="st-empty-icon" aria-hidden="true">
            <Activity size={22} />
          </span>
          <h3>Nothing to monitor yet</h3>
          <p>
            Everything we can check from your stored profile looks up to date. Add a coding profile, a certificate or a resume and the monitor will check those too.
          </p>
        </div>
      ) : (
        <div className="st-check-list">
          {findings.map((f, i) => (
            <span key={`${f.title}-${i}`} className="st-check-item pending">
              {f.severity === "action" ? (
                <AlertCircle size={16} aria-hidden="true" />
              ) : (
                <Circle size={16} aria-hidden="true" />
              )}
              <span style={{ flex: 1 }}>
                <strong>{f.title}</strong> — {f.detail}
              </span>
              {f.href ? (
                <Link href={f.href} className="st-btn st-btn-outline st-btn-sm">
                  Fix <ArrowRight size={14} aria-hidden="true" />
                </Link>
              ) : null}
            </span>
          ))}
        </div>
      )}
      {summary && monitoring.findings.length > 3 ? (
        <p className="st-note" style={{ marginTop: 14 }}>
          +{monitoring.findings.length - 3} more finding{monitoring.findings.length - 3 === 1 ? "" : "s"} on your dashboard.
        </p>
      ) : null}
    </section>
  );
}
