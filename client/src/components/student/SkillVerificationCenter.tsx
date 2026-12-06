"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Award,
  BadgeCheck,
  Clock,
  Code2,
  FolderGit2,
  Github,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import {
  fetchVerifiedProfile,
  type VerifiedProfile,
} from "@/lib/api";
import type { FullProfile } from "@/lib/student";

/**
 * Skill Verification Center — only real engine data. Verified skills come
 * from `verified_skills` (status `verified`); In Review from status
 * `pending`; Needs Review only when the derived verification status is
 * "Human Review Required" (an integrity finding). There is no FLAGGED or
 * REJECTED status in the engine, so no such group is shown. Declared
 * skills are the student's own `candidate_skills` rows, labelled as
 * self-declared until an assessment verifies them.
 */
export function SkillVerificationCenter({ profile }: { profile: FullProfile }) {
  const [verified, setVerified] = useState<VerifiedProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchVerifiedProfile()
      .then(setVerified)
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your verification data.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const verifiedNames = new Set(
    (verified?.verifiedSkills ?? []).map((s) => s.skill.toLowerCase()),
  );
  const pending = verified?.pendingSkills ?? [];
  const needsReview = verified?.verificationStatus === "Human Review Required";
  const status = verified?.verificationStatus ?? null;

  const statusTone =
    status === "Verified"
      ? "green"
      : status === "Human Review Required"
        ? "red"
        : status === "Assessment Pending"
          ? "amber"
          : status === "Not Assessed"
            ? "grey"
            : "amber";

  return (
    <section className="st-panel" aria-label="Skill verification center">
      <div className="st-panel-head">
        <div>
          <h2>Skill Verification Center</h2>
          <p className="st-panel-desc">
            Independently verified skills carry evidence. Self-declared skills
            count only once an assessment verifies them.
          </p>
        </div>
        <span className="st-panel-icon" aria-hidden="true">
          <ShieldCheck size={20} />
        </span>
      </div>

      {loading ? (
        <div className="st-loading" role="status" aria-label="Loading">
          <span className="st-spinner" aria-hidden="true" />
          <p>Loading verification data…</p>
        </div>
      ) : error ? (
        <div className="st-empty-inline" role="alert">
          <h3>Couldn&apos;t load verification data</h3>
          <p>{error}</p>
          <button
            type="button"
            className="st-btn st-btn-outline st-btn-sm"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      ) : (
        <>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
              marginTop: 6,
            }}
          >
            <span className={`gt-status-pill ${statusTone}`}>
              {status === "Verified" ? (
                <BadgeCheck size={14} aria-hidden="true" />
              ) : needsReview ? (
                <ShieldAlert size={14} aria-hidden="true" />
              ) : (
                <Clock size={14} aria-hidden="true" />
              )}
              {status ?? "Unknown"}
            </span>
            {verified?.latestAssessment ? (
              <span className="st-panel-desc" style={{ margin: 0 }}>
                Latest assessment:{" "}
                {verified.latestAssessment.challengeTitle ?? "Untitled"} —{" "}
                {verified.latestAssessment.status}
                {verified.latestAssessment.overallScore !== null
                  ? ` · score ${verified.latestAssessment.overallScore}`
                  : ""}
              </span>
            ) : (
              <span className="st-panel-desc" style={{ margin: 0 }}>
                No assessment yet — start one to verify skills with evidence.
              </span>
            )}
          </div>

          <div className="gt-verify-group">
            <h3>
              <BadgeCheck size={16} aria-hidden="true" style={{ color: "var(--gt-green)" }} />
              Verified skills ({verified?.verifiedSkills.length ?? 0})
            </h3>
            {(verified?.verifiedSkills.length ?? 0) === 0 ? (
              <p className="st-panel-desc">
                No verified skills yet. Complete an assessment — verified
                skills appear here with their evidence.
              </p>
            ) : (
              <div className="gt-verify-list">
                {verified?.verifiedSkills.map((s) => (
                  <span key={s.skill} className="gt-skill-chip">
                    <BadgeCheck size={14} aria-hidden="true" />
                    {s.skill}
                    {s.assessmentId ? (
                      <Link
                        href={`/assessment/${s.assessmentId}/competency`}
                        style={{ textDecoration: "underline" }}
                      >
                        evidence
                      </Link>
                    ) : null}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="gt-verify-group">
            <h3>
              <Clock size={16} aria-hidden="true" style={{ color: "var(--gt-amber)" }} />
              In review ({pending.length})
            </h3>
            {pending.length === 0 ? (
              <p className="st-panel-desc">
                No skills are under review right now.
              </p>
            ) : (
              <div className="gt-verify-list">
                {pending.map((s) => (
                  <span key={s.skill} className="gt-skill-chip pending">
                    <Clock size={14} aria-hidden="true" />
                    {s.skill}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="gt-verify-group">
            <h3>
              <ShieldAlert size={16} aria-hidden="true" style={{ color: "var(--gt-red)" }} />
              Needs review
            </h3>
            {needsReview ? (
              <p className="st-panel-desc">
                Your latest assessment needs a human review before its result
                can count as verified.{" "}
                {verified?.latestAssessment ? (
                  <Link href={`/assessment/${verified.latestAssessment.id}/report`}>
                    View the assessment report
                  </Link>
                ) : null}
              </p>
            ) : (
              <p className="st-panel-desc">
                Nothing flagged for review.
              </p>
            )}
          </div>

          <div className="gt-verify-group">
            <h3>Your declared skills ({profile.skills.length})</h3>
            {profile.skills.length === 0 ? (
              <p className="st-panel-desc">
                You haven&apos;t listed any skills yet.{" "}
                <Link href="/student/profile">Add them on your profile</Link>{" "}
                — they stay self-declared until verified.
              </p>
            ) : (
              <>
                <div className="gt-verify-list">
                  {profile.skills.map((s) => {
                    const isVerified = verifiedNames.has(s.name.toLowerCase());
                    return (
                      <span
                        key={s.id}
                        className={`gt-skill-chip declared${isVerified ? " verified" : ""}`}
                        title={
                          isVerified
                            ? "Verified by assessment"
                            : `Self-declared (source: ${s.source})`
                        }
                      >
                        {isVerified ? (
                          <BadgeCheck size={14} aria-hidden="true" />
                        ) : null}
                        {s.name}
                      </span>
                    );
                  })}
                </div>
                <p className="st-panel-desc" style={{ marginTop: 8 }}>
                  Green ticks are verified by assessment; the rest are
                  self-declared and carry no independent evidence yet.
                </p>
              </>
            )}
          </div>

          <div className="gt-verify-group">
            <h3>Connect evidence</h3>
            <div className="gt-connect-grid">
              <Link href="/student/profile" className="gt-connect-item">
                <Github size={18} aria-hidden="true" style={{ color: "var(--gt-ink)", flexShrink: 0 }} />
                <span>
                  <strong>GitHub</strong>
                  <span>
                    {profile.candidate.github_handle
                      ? `@${profile.candidate.github_handle} — shown as plain text, not verified`
                      : "Not added yet"}
                  </span>
                </span>
                <ArrowRight size={15} aria-hidden="true" style={{ marginLeft: "auto", flexShrink: 0 }} />
              </Link>
              <Link href="/student/onboarding/coding-profile" className="gt-connect-item">
                <Code2 size={18} aria-hidden="true" style={{ color: "var(--gt-ink)", flexShrink: 0 }} />
                <span>
                  <strong>Coding profiles</strong>
                  <span>
                    {profile.coding_profiles.length > 0
                      ? `${profile.coding_profiles.length} linked (${profile.coding_profiles.map((c) => c.platform).join(", ")})`
                      : "No coding profile linked"}
                  </span>
                </span>
                <ArrowRight size={15} aria-hidden="true" style={{ marginLeft: "auto", flexShrink: 0 }} />
              </Link>
              <Link href="/student/onboarding/certificates" className="gt-connect-item">
                <Award size={18} aria-hidden="true" style={{ color: "var(--gt-ink)", flexShrink: 0 }} />
                <span>
                  <strong>Certificates</strong>
                  <span>
                    {profile.certificates.length > 0
                      ? `${profile.certificates.length} on file`
                      : "No certificate on file"}
                  </span>
                </span>
                <ArrowRight size={15} aria-hidden="true" style={{ marginLeft: "auto", flexShrink: 0 }} />
              </Link>
              <Link href="/student/onboarding/projects" className="gt-connect-item">
                <FolderGit2 size={18} aria-hidden="true" style={{ color: "var(--gt-ink)", flexShrink: 0 }} />
                <span>
                  <strong>Projects</strong>
                  <span>
                    {profile.projects.length > 0
                      ? `${profile.projects.length} project${profile.projects.length === 1 ? "" : "s"} — evidence for your skills`
                      : "No project added yet"}
                  </span>
                </span>
                <ArrowRight size={15} aria-hidden="true" style={{ marginLeft: "auto", flexShrink: 0 }} />
              </Link>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
