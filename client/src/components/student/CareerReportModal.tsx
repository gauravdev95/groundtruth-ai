"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Sparkles, X } from "lucide-react";
import Link from "next/link";
import {
  analyzeProfileStrength,
  type StrengthReport,
} from "@/lib/api";

/**
 * AI Career Report — generated live from the student's real profile via
 * POST /api/assessments/profile/analyze (deterministic scores + an
 * optional LLM summary). Nothing here is stored copy: every number comes
 * from the report returned for this profile, and the modal says so when
 * the AI summary is unavailable.
 */
export function CareerReportModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [report, setReport] = useState<StrengthReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setError(null);
    setReport(null);
    analyzeProfileStrength()
      .then(setReport)
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Could not generate your report.",
        ),
      )
      .finally(() => setLoading(false));
  }, [open ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const categories: { label: string; value: number }[] = report
    ? [
        { label: "Skill coverage", value: report.categories.skillCoverage },
        { label: "Project evidence", value: report.categories.projectEvidence },
        { label: "Experience", value: report.categories.experience },
        { label: "Resume consistency", value: report.categories.resumeConsistency },
        {
          label: "Profile completeness",
          value: report.categories.profileCompleteness.score,
        },
      ]
    : [];

  return (
    <div
      className="gt-modal-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="gt-modal"
        role="dialog"
        aria-modal="true"
        aria-label="AI Career Report"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="gt-modal-head">
          <div>
            <p className="gt-eyebrow">AI Career Report</p>
            <h2 style={{ marginTop: 6 }}>Your career report</h2>
            <p className="st-panel-desc">
              Generated from your profile just now — every score below is
              computed from data you supplied.
            </p>
          </div>
          <button
            type="button"
            className="gt-modal-close"
            aria-label="Close report"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div className="st-loading" role="status" aria-label="Loading">
            <span className="st-spinner" aria-hidden="true" />
            <p>Analysing your profile…</p>
          </div>
        ) : error ? (
          <div className="st-empty" role="alert">
            <h2>Couldn&apos;t generate your report</h2>
            <p>{error}</p>
            <button
              type="button"
              className="st-btn st-btn-blue"
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          </div>
        ) : report ? (
          <>
            <div className="gt-score-row">
              <span className="gt-score-num">{report.overall}</span>
              <div>
                <p style={{ fontWeight: 800, color: "var(--gt-ink)" }}>
                  Overall profile strength
                </p>
                <p className="st-panel-desc">
                  Out of 100 — skill coverage, project evidence, experience,
                  resume consistency and completeness.
                </p>
              </div>
            </div>

            {report.aiSummary ? (
              <p
                style={{
                  color: "var(--gt-slate)",
                  fontSize: 14.5,
                  lineHeight: 1.6,
                  marginTop: 12,
                }}
              >
                {report.aiSummary}
              </p>
            ) : (
              <p className="st-note" style={{ marginTop: 12 }}>
                AI summary unavailable — the AI service isn&apos;t configured
                right now. The scores above are the full deterministic report.
              </p>
            )}

            <div style={{ marginTop: 18 }}>
              {categories.map((c) => (
                <div className="gt-cat-row" key={c.label}>
                  <span style={{ fontWeight: 600 }}>{c.label}</span>
                  <span
                    className="st-meter"
                    role="progressbar"
                    aria-valuenow={c.value}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={c.label}
                  >
                    <span
                      className="st-meter-fill"
                      style={{ width: `${c.value}%` }}
                    />
                  </span>
                  <strong>{c.value}%</strong>
                </div>
              ))}
            </div>

            {report.recommendations.length > 0 ? (
              <>
                <h3 style={{ marginTop: 22, fontSize: 15 }}>
                  What to improve next
                </h3>
                <div className="st-check-list" style={{ marginTop: 10 }}>
                  {report.recommendations.map((r) => (
                    <span key={r.id} className="st-check-item pending">
                      <Sparkles size={16} aria-hidden="true" />
                      <span style={{ flex: 1 }}>
                        <strong>{r.title}</strong> — {r.why}
                      </span>
                      <span className="st-chip st-chip-blue">
                        +{r.points} pts
                      </span>
                    </span>
                  ))}
                </div>
              </>
            ) : null}

            {report.suggestedSkills.length > 0 ? (
              <>
                <h3 style={{ marginTop: 22, fontSize: 15 }}>
                  Skills from your own work
                </h3>
                <p className="st-panel-desc">
                  Technologies in your projects or resume that aren&apos;t
                  listed as skills yet.
                </p>
                <div className="gt-chip-row">
                  {report.suggestedSkills.map((s) => (
                    <span key={s} className="st-chip st-chip-blue">
                      {s}
                    </span>
                  ))}
                </div>
              </>
            ) : null}

            <div style={{ marginTop: 24 }}>
              <Link
                href="/student/profile"
                className="st-btn st-btn-blue"
                onClick={onClose}
              >
                Improve my profile <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
