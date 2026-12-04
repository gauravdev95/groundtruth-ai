"use client";

import { InterviewReport } from "@/components/assessment/InterviewReport";
import type { SessionInterviewReport } from "@/lib/api";

// Phase F — recruiter interview breakdown. The candidate's completed AI
// technical interview, shown to an authorized recruiter (application
// ownership gate, enforced server-side): final score, per-dimension
// averages, per-competency scores, strengths / knowledge gaps / learning
// areas, and the per-question breakdown with the candidate's answers
// (original + follow-up where present), scores and evaluator feedback.
//
// Scores are shown exactly as the server stored them. When the interview
// was scored by the deterministic demo evaluator (no live AI connected)
// that is labelled mock — never presented as live AI results. This view
// makes no hiring decision; recruiters decide.
//
// Rendering lives in components/assessment/InterviewReport.tsx, shared
// with the candidate's own interview page; this module keeps the
// recruiter-facing name so existing imports do not change.

export function RecruiterInterviewReport({ report }: { report: SessionInterviewReport }) {
  return <InterviewReport report={report} perspective="recruiter" />;
}
