"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  Lightbulb,
  Map as MapIcon,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  analyzeProfileStrength,
  fetchAssessments,
  fetchProfileStrength,
  type AssessmentRow,
  type ProfileAnalysisRow,
  type StrengthReport,
} from "@/lib/api";
import { ApiHttpError } from "@/lib/http";
import {
  IMPROVE_META,
  aiMonitoring,
  fetchStudentInterviews,
  improveProfileItems,
  type DashboardOpenJob,
  type FullProfile,
  type Skill,
  type StudentInterview,
} from "@/lib/student";

/**
 * Career Insights + Skill Roadmap (Phase 8).
 *
 * Insights come only from real data:
 * - strength recommendations (why/action/points → priority High ≥15 /
 *   Medium 8–14 / Low <8),
 * - AI-monitoring findings computed from the real profile,
 * - completeness gaps (missing sections, with their real point values).
 * "Already done" is derived from the sections/data that are present.
 * When no strength analysis exists yet (GET returns 404), the section
 * offers to generate one via the real analyze endpoint — never a
 * fabricated report.
 *
 * Roadmap skills come from the strength report's suggested skills plus
 * skills required by the real open jobs that the candidate does not
 * list. Demand = how many of the listed open jobs require the skill.
 * Proficiency is shown only when the candidate lists the skill
 * (their stored confidence). There are no fabricated resource links:
 * each skill offers "Ask the Assistant for a learning plan", which
 * opens the assistant panel with that question.
 *
 * Upcoming: scheduled AI interviews (new read-only endpoint) and
 * assessments in ready/active status. No calendar integration exists.
 */

interface StrengthView {
  overall: number;
  recommendations: {
    id: string;
    title: string;
    why: string;
    action: string;
    points: number;
  }[];
  suggestedSkills: string[];
  aiSummary: string | null;
}

function fromRow(row: ProfileAnalysisRow): StrengthView {
  return {
    overall: Number(row.overall_score),
    recommendations: row.recommendations,
    suggestedSkills: row.suggested_skills,
    aiSummary: row.ai_summary,
  };
}

function fromReport(rep: StrengthReport): StrengthView {
  return {
    overall: rep.overall,
    recommendations: rep.recommendations,
    suggestedSkills: rep.suggestedSkills,
    aiSummary: rep.aiSummary,
  };
}

type Priority = "High" | "Medium" | "Low" | "Action" | "Info";

function priorityOf(points: number): "High" | "Medium" | "Low" {
  if (points >= 15) return "High";
  if (points >= 8) return "Medium";
  return "Low";
}

function norm(s: string): string {
  return s.toLowerCase().trim();
}

interface Insight {
  id: string;
  priority: Priority;
  title: string;
  why: string;
  action: string;
  href?: string;
}

interface RoadmapSkill {
  name: string;
  fromAnalysis: boolean;
  fromJobs: boolean;
  demand: number;
  confidence: string | null;
}

export function CareerInsights({
  profile,
  openJobs,
  section = "both",
}: {
  profile: FullProfile;
  openJobs: DashboardOpenJob[];
  /**
   * Which part to render. Each student page shows one part on its own
   * page: /student/insights renders "insights", /student/learning
   * renders "roadmap". "both" keeps the old combined view.
   */
  section?: "insights" | "roadmap" | "both";
}) {
  const [strength, setStrength] = useState<StrengthView | null>(null);
  const [strengthMissing, setStrengthMissing] = useState(false);
  const [assessments, setAssessments] = useState<AssessmentRow[]>([]);
  const [interviews, setInterviews] = useState<StudentInterview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [strengthRes, assessmentsRes, interviewsRes] =
          await Promise.allSettled([
            fetchProfileStrength(),
            fetchAssessments(),
            fetchStudentInterviews(),
          ]);
        if (cancelled) return;
        if (strengthRes.status === "fulfilled") {
          setStrength(fromRow(strengthRes.value));
        } else if (
          strengthRes.reason instanceof ApiHttpError &&
          strengthRes.reason.status === 404
        ) {
          setStrengthMissing(true);
        } else {
          throw strengthRes.reason;
        }
        if (assessmentsRes.status === "fulfilled") {
          setAssessments(assessmentsRes.value);
        }
        if (interviewsRes.status === "fulfilled") {
          setInterviews(interviewsRes.value);
        }
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Could not load career insights.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const monitoring = useMemo(() => aiMonitoring(profile), [profile]);
  const missingItems = useMemo(() => improveProfileItems(profile), [profile]);

  const insights: Insight[] = useMemo(() => {
    const list: Insight[] = [];
    for (const r of strength?.recommendations ?? []) {
      list.push({
        id: `rec-${r.id}`,
        priority: priorityOf(r.points),
        title: r.title,
        why: r.why,
        action: r.action,
      });
    }
    for (const f of monitoring.findings) {
      list.push({
        id: `mon-${f.title}`,
        priority: f.severity === "action" ? "Action" : "Info",
        title: f.title,
        why: f.detail,
        action: "See details",
        href: f.href,
      });
    }
    for (const item of missingItems) {
      list.push({
        id: `gap-${item.key}`,
        priority: priorityOf(item.points),
        title: `Complete: ${item.label}`,
        why: item.action,
        action: `Open ${item.label}`,
        href: item.href,
      });
    }
    const order: Record<Priority, number> = {
      High: 0,
      Action: 1,
      Medium: 2,
      Low: 3,
      Info: 4,
    };
    return list.sort((a, b) => order[a.priority] - order[b.priority]);
  }, [strength, monitoring, missingItems]);

  const doneList: string[] = useMemo(() => {
    const done: string[] = Object.entries(profile.completeness.sections)
      .filter(([, s]) => s.done)
      .map(([key]) => IMPROVE_META[key as keyof typeof IMPROVE_META].label);
    if (profile.skills.length > 0) {
      done.push(`${profile.skills.length} skill${profile.skills.length === 1 ? "" : "s"} listed`);
    }
    if (profile.projects.length > 0) {
      done.push(`${profile.projects.length} project${profile.projects.length === 1 ? "" : "s"} added`);
    }
    if (profile.certificates.length > 0) {
      done.push(`${profile.certificates.length} certificate${profile.certificates.length === 1 ? "" : "s"} added`);
    }
    return done;
  }, [profile]);

  const roadmap: RoadmapSkill[] = useMemo(() => {
    const mine = new Map<string, Skill>(
      profile.skills.map((s): [string, Skill] => [norm(s.name), s]),
    );
    const demand = new Map<string, { name: string; count: number }>();
    for (const job of openJobs) {
      for (const skill of job.skills) {
        if (!skill.required) continue;
        const key = norm(skill.name);
        const entry = demand.get(key) ?? { name: skill.name, count: 0 };
        entry.count += 1;
        demand.set(key, entry);
      }
    }
    const merged = new Map<string, RoadmapSkill>();
    for (const name of strength?.suggestedSkills ?? []) {
      const key = norm(name);
      merged.set(key, {
        name,
        fromAnalysis: true,
        fromJobs: merged.get(key)?.fromJobs ?? false,
        demand: demand.get(key)?.count ?? 0,
        confidence: mine.get(key)?.confidence ?? null,
      });
    }
    for (const [key, entry] of demand) {
      if (mine.has(key)) continue; // already listed — not a gap
      const existing = merged.get(key);
      if (existing) {
        existing.fromJobs = true;
        existing.demand = entry.count;
      } else {
        merged.set(key, {
          name: entry.name,
          fromAnalysis: false,
          fromJobs: true,
          demand: entry.count,
          confidence: null,
        });
      }
    }
    return [...merged.values()].sort((a, b) => b.demand - a.demand);
  }, [strength, openJobs, profile.skills]);

  const upcomingAssessments = useMemo(
    () => assessments.filter((a) => a.status === "ready" || a.status === "active"),
    [assessments],
  );

  async function generateInsights() {
    setGenerating(true);
    setError(null);
    try {
      const report = await analyzeProfileStrength();
      setStrength(fromReport(report));
      setStrengthMissing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate insights.");
    } finally {
      setGenerating(false);
    }
  }

  function askAssistant(skillName: string) {
    window.dispatchEvent(
      new CustomEvent("gt:assistant-ask", {
        detail: {
          prompt: `Create a learning plan for ${skillName} based on my profile and my matched jobs.`,
        },
      }),
    );
  }

  return (
    <>
      {section !== "roadmap" ? (
      <section id="insights" className="st-section-gap" aria-label="Career insights">
        <div className="st-panel-head">
          <div>
            <h2>Career Insights</h2>
            <p className="st-panel-desc">
              What to fix next, from your real profile analysis — highest
              impact first. Nothing here is guessed.
            </p>
          </div>
          <span className="st-panel-icon" aria-hidden="true">
            <TrendingUp size={20} />
          </span>
        </div>

        {loading ? (
          <div className="st-loading" role="status" aria-label="Loading">
            <span className="st-spinner" aria-hidden="true" />
            <p>Loading your insights…</p>
          </div>
        ) : error ? (
          <div className="st-empty-inline" role="alert">
            <h3>Couldn&apos;t load insights</h3>
            <p>{error}</p>
            <button
              type="button"
              className="st-btn st-btn-blue st-btn-sm"
              onClick={() => window.location.reload()}
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {strengthMissing && !strength ? (
              <div className="st-empty-inline">
                <span className="st-empty-icon" aria-hidden="true">
                  <Lightbulb size={22} />
                </span>
                <h3>No profile analysis yet</h3>
                <p>
                  Insights are generated from a real analysis of your profile.
                  Run it once — it takes a few seconds.
                </p>
                <button
                  type="button"
                  className="st-btn st-btn-blue st-btn-sm"
                  disabled={generating}
                  onClick={generateInsights}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  {generating ? "Analysing…" : "Generate my insights"}
                </button>
              </div>
            ) : (
              <>
                {strength?.aiSummary ? (
                  <p className="gt-insight-summary">{strength.aiSummary}</p>
                ) : null}
                {insights.length === 0 ? (
                  <div className="st-empty-inline">
                    <h3>Nothing needs attention</h3>
                    <p>
                      Your profile analysis found no open gaps right now.
                    </p>
                  </div>
                ) : (
                  <div className="gt-insight-list">
                    {insights.map((ins) => (
                      <article key={ins.id} className="gt-insight-card">
                        <span
                          className={`gt-priority ${ins.priority.toLowerCase()}`}
                        >
                          {ins.priority} priority
                        </span>
                        <h3>{ins.title}</h3>
                        <p>{ins.why}</p>
                        <p className="gt-insight-action">
                          <strong>Next step:</strong> {ins.action}
                        </p>
                        {ins.href ? (
                          <Link
                            href={ins.href}
                            className="st-btn st-btn-outline st-btn-sm"
                          >
                            Open
                          </Link>
                        ) : null}
                      </article>
                    ))}
                  </div>
                )}
              </>
            )}

            {doneList.length > 0 ? (
              <div className="gt-done-box">
                <h3>Already done</h3>
                <ul>
                  {doneList.map((item) => (
                    <li key={item}>
                      <CheckCircle2 size={15} aria-hidden="true" /> {item}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            <div className="gt-upcoming">
              <h3>
                <CalendarClock size={16} aria-hidden="true" /> Upcoming
              </h3>
              {interviews.length === 0 && upcomingAssessments.length === 0 ? (
                <p className="st-panel-desc">
                  No upcoming interviews or assessments. When an assessment is
                  ready, it appears here.
                </p>
              ) : (
                <ul>
                  {interviews.map((iv) => (
                    <li key={iv.id}>
                      <strong>AI interview</strong>
                      {iv.job_title ? ` — ${iv.job_title}` : ""}
                      {iv.company_name ? ` at ${iv.company_name}` : ""}
                      {" · "}
                      {iv.scheduled_at
                        ? new Date(iv.scheduled_at).toLocaleString()
                        : "start when ready"}
                      {iv.assessment_id ? (
                        <>
                          {" · "}
                          <Link href={`/assessment/${iv.assessment_id}/interview`}>
                            Start interview
                          </Link>
                        </>
                      ) : null}
                    </li>
                  ))}
                  {upcomingAssessments.map((a) => (
                    <li key={a.id}>
                      <strong>Assessment — {a.status}</strong>
                      {" · created "}
                      {new Date(a.created_at).toLocaleDateString()}
                      {" · "}
                      <Link href={`/assessment/${a.id}`}>Open assessment</Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        )}
      </section>
      ) : null}

      {section !== "insights" ? (
      <section id="roadmap" className="st-section-gap" aria-label="Skill roadmap">
        <div className="st-panel-head">
          <div>
            <h2>Skill Roadmap</h2>
            <p className="st-panel-desc">
              Skills worth learning next — from your profile analysis and from
              what real open roles ask for. Demand counts the open roles on
              the platform.
            </p>
          </div>
          <span className="st-panel-icon" aria-hidden="true">
            <MapIcon size={20} />
          </span>
        </div>

        {loading ? (
          <div className="st-loading" role="status" aria-label="Loading">
            <span className="st-spinner" aria-hidden="true" />
            <p>Loading your roadmap…</p>
          </div>
        ) : roadmap.length === 0 ? (
          <div className="st-empty-inline">
            <span className="st-empty-icon" aria-hidden="true">
              <ClipboardList size={22} />
            </span>
            <h3>No roadmap skills yet</h3>
            <p>
              A roadmap appears once your profile analysis suggests skills or
              open roles list skills you don&apos;t have yet.
            </p>
          </div>
        ) : (
          <div className="gt-roadmap-list">
            {roadmap.map((skill) => (
              <article key={skill.name} className="gt-roadmap-card">
                <div>
                  <h3>{skill.name}</h3>
                  <p>
                    {skill.fromAnalysis && skill.fromJobs
                      ? `Suggested by your profile analysis · required by ${skill.demand} open role${skill.demand === 1 ? "" : "s"}`
                      : skill.fromAnalysis
                        ? "Suggested by your profile analysis to strengthen your matches"
                        : `Required by ${skill.demand} open role${skill.demand === 1 ? "" : "s"} on the platform`}
                  </p>
                  <p className="gt-roadmap-meta">
                    {skill.confidence
                      ? `Your listed confidence: ${skill.confidence}`
                      : "Not on your profile yet"}
                    {skill.demand > 0
                      ? ` · Demand: ${skill.demand} open role${skill.demand === 1 ? "" : "s"}`
                      : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="st-btn st-btn-outline st-btn-sm"
                  onClick={() => askAssistant(skill.name)}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  Ask the Assistant for a learning plan
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
      ) : null}
    </>
  );
}
