import { pool } from "../config/db";
import { env } from "../config/env";
import { ApiError } from "../middleware/errorHandler";
import { chatJson, llmConfigured } from "./llm";
import { loadAssessmentById } from "./assessments";
import { getEvaluation } from "./evaluation";
import { listEvents } from "./monitoring";
import {
  FRAMEWORK_VERSION,
  type RoleFramework,
} from "../config/competencyFramework";
import { getFramework } from "./competencyScoringService";

// ── Personalised AI technical interview ────────────────────────────────────
// Generated AFTER the coding assessment is evaluated, from the candidate's
// real data: original project, repo architecture, original code, actual
// code changes, challenge, passed/failed tests, evaluation report, skills,
// weak areas. Categories A–H. Adaptive: the next question depends on the
// previous answer. Interview score is SEPARATE from the coding score.
// Accent/grammar/language proficiency are never penalised — evaluation is
// about engineering knowledge only.

export const INTERVIEW_CATEGORIES = [
  "project_understanding",
  "architecture_design",
  "code_changes",
  "fundamentals",
  "debugging",
  "security_performance",
  "testing_edge_cases",
  "follow_up",
] as const;

export type InterviewCategory = (typeof INTERVIEW_CATEGORIES)[number];

export interface InterviewQuestionRow {
  id: string;
  interview_id: string;
  category: string;
  question: string;
  question_order: number;
  created_at: string;
  // Phase C pre-generation spec — every question is persisted with its
  // full spec BEFORE the session starts; nothing is generated live.
  competency_id: string | null;
  difficulty: string | null;
  expected_points: string[];
  scoring_rubric: Record<string, string>;
  max_time_seconds: number;
  context: Record<string, unknown>;
  framework_version: string | null;
  source: string;
  is_follow_up: boolean;
  follow_up_of_question_id: string | null;
}

export interface InterviewRow {
  id: string;
  candidate_id: string;
  assessment_id: string | null;
  status: string;
  score: number | null;
  transcript: string | null;
  report: Record<string, unknown> | null;
  created_at: string;
}

interface AssessmentContext {
  challengeTitle: string;
  changedFiles: string[];
  failedTests: string[];
  passedTests: string[];
  weakAreas: string[];
  strengths: string[];
  overallScore: number | null;
  technologies: string[];
}

/** Load the real assessment context an interview question is built from. */
export async function loadAssessmentContext(
  assessmentId: string,
): Promise<AssessmentContext> {
  const assessment = await loadAssessmentById(assessmentId);
  const challenge = await pool.query(
    `SELECT title, required_functionality FROM challenges WHERE assessment_id = $1`,
    [assessmentId],
  );
  const evaluation = await getEvaluation(assessmentId);
  const original = await pool.query(
    `SELECT files FROM code_snapshots WHERE assessment_id = $1 AND version = 0`,
    [assessmentId],
  );
  const latest = await pool.query(
    `SELECT files FROM code_snapshots WHERE assessment_id = $1 ORDER BY version DESC LIMIT 1`,
    [assessmentId],
  );
  const originalFiles = (original.rows[0]?.files as Record<string, string> | undefined) ?? {};
  const latestFiles = (latest.rows[0]?.files as Record<string, string> | undefined) ?? {};
  const changedFiles = Object.keys(latestFiles).filter(
    (k) => latestFiles[k] !== originalFiles[k],
  );
  const technologies = new Set<string>();
  for (const content of Object.values(latestFiles)) {
    for (const m of content.matchAll(/import\s+(\w+)|from\s+(\w+)\s+import|require\(['"]([\w-]+)['"]\)/g)) {
      const name = m[1] ?? m[2] ?? m[3];
      if (name) technologies.add(name);
    }
  }
  return {
    challengeTitle: (challenge.rows[0]?.title as string | undefined) ?? "the coding challenge",
    changedFiles,
    failedTests: evaluation?.failedTests ?? [],
    passedTests: evaluation?.passedTests ?? [],
    weakAreas: evaluation?.weaknesses ?? [],
    strengths: evaluation?.strengths ?? [],
    overallScore: evaluation?.overallScore ?? null,
    technologies: [...technologies].slice(0, 20),
  };
}

/** Deterministic question templates filled with the candidate's real data. */
export function buildDeterministicQuestions(
  ctx: AssessmentContext,
): { category: InterviewCategory; question: string }[] {
  const file = ctx.changedFiles[0] ?? "the main implementation file";
  const failed = ctx.failedTests[0] ?? null;
  const weak = ctx.weakAreas[0] ?? "testing";
  const questions: { category: InterviewCategory; question: string }[] = [
    {
      category: "project_understanding",
      question: `In your own words, what does this project do, and which part of it did the challenge "${ctx.challengeTitle}" ask you to change?`,
    },
    {
      category: "architecture_design",
      question: `Explain the architecture of the project you worked on — how do its main components fit together, and where does ${file} sit in that picture?`,
    },
    {
      category: "code_changes",
      question: `Why did you change ${file}${ctx.changedFiles.length > 1 ? ` (and ${ctx.changedFiles.length - 1} other file(s))` : ""}? Walk through the most important change you made and why you chose that approach.`,
    },
    {
      category: "fundamentals",
      question: `The challenge involved ${ctx.technologies.slice(0, 3).join(", ") || "the project's stack"}. Explain one core concept from that stack that your solution relies on, and what would break if it worked differently.`,
    },
    {
      category: "debugging",
      question: failed
        ? `One of your tests failed: "${failed}". What caused it, how did you identify the cause, and what did you change to address it?`
        : `What was the most difficult bug or error you encountered during the assessment, and how did you track it down?`,
    },
    {
      category: "security_performance",
      question: `What security or performance risks exist in your implementation, and what would you change if this code went to production?`,
    },
    {
      category: "testing_edge_cases",
      question: `Which edge cases did you test, which did you not get to, and how would you test the trickiest one?`,
    },
  ];
  if (ctx.weakAreas.length > 0) {
    questions.push({
      category: "follow_up",
      question: `Your evaluation noted a weak area: ${weak}. What would you do differently next time to strengthen it?`,
    });
  }
  return questions;
}

/** The 5 scoring dimensions for a Phase C interview answer (weights sum to 100). */
export const INTERVIEW_DIMENSIONS = [
  { key: "technicalCorrectness", label: "Technical correctness", weight: 30 },
  { key: "depthOfUnderstanding", label: "Depth of understanding", weight: 25 },
  { key: "relevance", label: "Relevance", weight: 15 },
  { key: "projectEvidence", label: "Project / code evidence", weight: 15 },
  { key: "communicationClarity", label: "Communication & clarity", weight: 15 },
] as const;

export type InterviewDimensionKey =
  (typeof INTERVIEW_DIMENSIONS)[number]["key"];

/** Documented rubric text per dimension — shown to the candidate in feedback. */
export const INTERVIEW_DIMENSION_RUBRIC: Record<InterviewDimensionKey, string> = {
  technicalCorrectness:
    "Correct facts and correct reasoning, with no material errors; claims about APIs, code or concepts match the candidate's real project.",
  depthOfUnderstanding:
    "Explains why, not just what: underlying principles, trade-offs and edge cases, not surface recall.",
  relevance:
    "Answers the question actually asked and stays on the competency being assessed.",
  projectEvidence:
    "Cites concrete evidence from the candidate's own code, project, tests or evaluation results.",
  communicationClarity:
    "Clear, structured and easy to follow, in precise technical language. Accent, grammar and language proficiency are never penalised.",
};

/** One pre-generated question with its full persisted spec (Phase C). */
export interface PreGeneratedQuestionSpec {
  category: InterviewCategory;
  competencyId: string;
  difficulty: string;
  question: string;
  expectedPoints: string[];
  scoringRubric: Record<string, string>;
  maxTimeSeconds: number;
  context: Record<string, unknown>;
}

/**
 * Resolve the competency-framework role for a candidate's interview.
 * An explicit, valid role id wins; otherwise the candidate's target_roles
 * are matched by keyword; otherwise the generic backend-developer role is
 * used. The resolution is recorded in the question context so it is
 * auditable — it is never silently guessed at scoring time.
 */
export async function resolveRoleForCandidate(
  candidateId: string,
  explicitRoleId?: string,
): Promise<{ role: RoleFramework; resolvedFrom: "explicit" | "profile" | "default" }> {
  const framework = getFramework(FRAMEWORK_VERSION);
  if (explicitRoleId) {
    const role = framework.roles.find((r) => r.roleId === explicitRoleId);
    if (!role) {
      throw new ApiError(
        400,
        `Unknown role "${explicitRoleId}" (known: ${framework.roles.map((r) => r.roleId).join(", ")})`,
      );
    }
    return { role, resolvedFrom: "explicit" };
  }
  const cand = await pool.query(
    `SELECT target_roles FROM candidates WHERE id = $1`,
    [candidateId],
  );
  const targets = ((cand.rows[0]?.target_roles as string[] | undefined) ?? []).map((t) =>
    t.toLowerCase(),
  );
  const match = (re: RegExp): boolean => targets.some((t) => re.test(t));
  let roleId: string | null = null;
  if (match(/full[\s-]?stack/)) roleId = "full-stack-developer";
  else if (match(/front[\s-]?end/)) roleId = "frontend-developer";
  else if (match(/data[\s-]?scient/)) roleId = "data-scientist";
  else if (match(/ai|machine[\s-]?learning|\bml\b/)) roleId = "ai-ml-engineer";
  else if (match(/python/)) roleId = "python-developer";
  else if (match(/sde|software[\s-]?(development[\s-]?)?engineer|software[\s-]?developer/))
    roleId = "software-development-engineer";
  else if (match(/back[\s-]?end/)) roleId = "backend-developer";
  const role =
    framework.roles.find((r) => r.roleId === roleId) ??
    framework.roles.find((r) => r.roleId === "backend-developer")!;
  return { role, resolvedFrom: roleId ? "profile" : "default" };
}

/** Match evaluation weak areas to role competencies by skill overlap. */
function weakCompetencyIds(
  role: RoleFramework,
  weakAreas: string[],
): string[] {
  const weakText = weakAreas.join(" ").toLowerCase();
  const scored = role.competencies
    .map((c) => {
      const hits = c.skills.filter((s) => weakText.includes(s.toLowerCase())).length;
      const nameHit = weakText.includes(c.name.toLowerCase().split(" ")[0]) ? 1 : 0;
      return { id: c.id, hits: hits + nameHit };
    })
    .filter((s) => s.hits > 0)
    .sort((a, b) => b.hits - a.hits);
  return scored.map((s) => s.id);
}

/**
 * Deterministic Phase C question builder: exactly 7 questions.
 * Q1–Q5 cover all 5 competencies of the role (one each, in framework
 * order); Q6 targets the weakest competency (from evaluation weak areas,
 * else the highest-weight competency); Q7 is a project-understanding
 * question on the highest-weight competency. Each question carries its
 * competency, difficulty, expected answer points (from the L3 rubric +
 * real project context), the 5-dimension rubric, and its time budget.
 * No random generation happens during the live interview.
 */
export function buildPhaseCQuestions(
  ctx: AssessmentContext,
  role: RoleFramework,
): PreGeneratedQuestionSpec[] {
  const file = ctx.changedFiles[0] ?? "the main implementation file";
  const projectRef = `your project work on "${ctx.challengeTitle}"`;
  const weak = weakCompetencyIds(role, ctx.weakAreas);
  const weakest =
    role.competencies.find((c) => c.id === weak[0]) ??
    [...role.competencies].sort((a, b) => b.weight - a.weight)[0];
  const top =
    [...role.competencies].sort((a, b) => b.weight - a.weight)[0];
  const categories: InterviewCategory[] = [
    "project_understanding",
    "architecture_design",
    "code_changes",
    "fundamentals",
    "debugging",
    "security_performance",
    "testing_edge_cases",
  ];
  const specFor = (
    competency: RoleFramework["competencies"][number],
    category: InterviewCategory,
    question: string,
    extraPoints: string[],
  ): PreGeneratedQuestionSpec => ({
    category,
    competencyId: competency.id,
    difficulty: competency.difficulty,
    question,
    expectedPoints: [
      competency.rubric.L3,
      `A concrete example from your own code or project (${file}).`,
      `Trade-offs or edge cases for ${competency.name}.`,
      ...extraPoints,
    ],
    scoringRubric: { ...INTERVIEW_DIMENSION_RUBRIC },
    maxTimeSeconds: env.interviewPerQuestionSeconds,
    context: {
      challengeTitle: ctx.challengeTitle,
      changedFiles: ctx.changedFiles,
      failedTests: ctx.failedTests,
      passedTests: ctx.passedTests,
      technologies: ctx.technologies,
      competencyName: competency.name,
    },
  });
  const questions: PreGeneratedQuestionSpec[] = role.competencies.map((c, i) =>
    specFor(
      c,
      categories[i],
      `${c.interviewQuestionMapping} Answer with reference to ${projectRef}${ctx.changedFiles.length ? `, especially the changes you made in ${file}` : ""}.`,
      [],
    ),
  );
  questions.push(
    specFor(
      weakest,
      categories[5],
      ctx.weakAreas.length > 0
        ? `Your evaluation noted a weak area: ${ctx.weakAreas[0]}. In the context of ${weakest.name}, what would you do differently next time to strengthen it, and how would you check that the improvement actually worked?`
        : `For ${weakest.name} — the area this role weighs most heavily — what is the hardest part of applying it to ${projectRef}, and how did you handle it?`,
      ctx.failedTests.length > 0 ? [`What the failing test "${ctx.failedTests[0]}" taught you.`] : [],
    ),
    specFor(
      top,
      categories[6],
      `In your own words, what does this project do, and which part of it did the challenge "${ctx.challengeTitle}" ask you to change? Walk through the most important change and how you tested it.`,
      ctx.technologies.length > 0
        ? [`How ${ctx.technologies.slice(0, 3).join(", ")} shaped the change.`]
        : [],
    ),
  );
  return questions;
}

const RefinedQuestionsSchema = (
  expectedCompetencyIds: string[],
) => (u: unknown): { competencyId: string; question: string }[] => {
  if (!Array.isArray(u) || u.length !== 7) {
    throw new Error("Expected exactly 7 refined questions");
  }
  return u.map((q, i) => {
    const o = q as Record<string, unknown>;
    if (
      typeof o.question !== "string" ||
      o.question.trim().length < 10 ||
      o.competencyId !== expectedCompetencyIds[i]
    ) {
      throw new Error("Invalid refined question shape or competency mismatch");
    }
    return { competencyId: o.competencyId as string, question: (o.question as string).trim() };
  });
};

/**
 * Pre-generate exactly 7 interview questions from the candidate's real
 * data (code snapshot, repo analysis, evaluation results + weak
 * competencies, role framework). The LLM may only refine the question
 * wording — it never changes the competency, the count, or the expected
 * points. Any LLM failure falls back to the deterministic builder and the
 * response is labelled mock, never "live".
 */
export async function pregenerateInterviewQuestions(opts: {
  assessmentId: string;
  candidateId: string;
  roleId?: string;
}): Promise<{
  questions: PreGeneratedQuestionSpec[];
  roleId: string;
  frameworkVersion: string;
  generationProvider: "live" | "mock";
  generationMethod: "llm" | "deterministic";
}> {
  const ctx = await loadAssessmentContext(opts.assessmentId);
  const { role } = await resolveRoleForCandidate(opts.candidateId, opts.roleId);
  const frameworkVersion = FRAMEWORK_VERSION;
  let questions = buildPhaseCQuestions(ctx, role);
  let generationProvider: "live" | "mock" = "mock";
  let generationMethod: "llm" | "deterministic" = "deterministic";
  if (llmConfigured()) {
    try {
      const refined = await chatJson(
        {
          system:
            "You are a senior technical interviewer. Refine the given interview questions so each one is specific to the candidate's real project, changes and test results. Return EXACTLY 7 questions in the same order, with the same competencyId values — only the question wording may change. Do not invent facts about the candidate. Return strict JSON: an array of {competencyId, question}.",
          user: JSON.stringify({
            context: ctx,
            roleId: role.roleId,
            draftQuestions: questions.map((q) => ({
              competencyId: q.competencyId,
              question: q.question,
            })),
          }),
          jsonMode: true,
        },
        RefinedQuestionsSchema(questions.map((q) => q.competencyId)),
      );
      questions = questions.map((q, i) => ({ ...q, question: refined[i].question }));
      generationProvider = "live";
      generationMethod = "llm";
    } catch {
      // LLM failure never blocks the interview — deterministic questions
      // stand, labelled mock (no live model output was used).
    }
  }
  return {
    questions,
    roleId: role.roleId,
    frameworkVersion,
    generationProvider,
    generationMethod,
  };
}

export type GenerateInterviewResult = {
  interview: InterviewRow;
  questions: InterviewQuestionRow[];
  roleId: string;
  frameworkVersion: string;
  /** "live" only when LLM output was actually used; otherwise "mock". */
  generationProvider: "live" | "mock";
  generationMethod: "llm" | "deterministic";
};

/**
 * Public shape of a generate response (Phase G fix). The service result
 * carries the full question specs (expected_points, scoring_rubric,
 * context) because the server needs them — but those are the answer key:
 * they must NEVER leave the server. The generate endpoint used to return
 * `result` verbatim, so any candidate could fetch all 7 questions AND
 * their expected points/rubrics before the session started, defeating the
 * one-question-at-a-time design ("you never see future questions").
 * The public shape returns only the count; questions are served one at a
 * time, stripped, via GET /session (toPublicQuestion).
 */
export function toPublicGenerateResult(result: GenerateInterviewResult): {
  interview: InterviewRow;
  questionCount: number;
  roleId: string;
  frameworkVersion: string;
  generationProvider: "live" | "mock";
  generationMethod: "llm" | "deterministic";
} {
  return {
    interview: result.interview,
    questionCount: result.questions.length,
    roleId: result.roleId,
    frameworkVersion: result.frameworkVersion,
    generationProvider: result.generationProvider,
    generationMethod: result.generationMethod,
  };
}

export async function generateInterview(opts: {
  assessmentId: string;
  candidateId: string;
  roleId?: string;
}): Promise<GenerateInterviewResult> {
  const assessment = await loadAssessmentById(opts.assessmentId);
  if (assessment.candidate_id !== opts.candidateId) {
    throw new ApiError(403, "This assessment belongs to another candidate");
  }
  if (assessment.status !== "completed") {
    throw new ApiError(409, "The interview is generated after the assessment is evaluated");
  }
  const existing = await pool.query(
    `SELECT * FROM interviews WHERE assessment_id = $1 AND interview_type = 'assessment' ORDER BY created_at DESC LIMIT 1`,
    [opts.assessmentId],
  );
  if (existing.rows.length) {
    const questions = await pool.query(
      `SELECT * FROM interview_questions WHERE interview_id = $1 ORDER BY question_order ASC`,
      [existing.rows[0].id],
    );
    const rows = questions.rows as InterviewQuestionRow[];
    return {
      interview: existing.rows[0] as InterviewRow,
      questions: rows,
      roleId: (rows[0]?.context?.roleId as string | undefined) ?? "unknown",
      frameworkVersion: rows[0]?.framework_version ?? "unknown",
      // Pre-existing questions were generated by an earlier call; their
      // provider is whatever that call recorded in the question context.
      generationProvider: (rows[0]?.context?.generationProvider as "live" | "mock" | undefined) ?? "mock",
      generationMethod: (rows[0]?.context?.generationMethod as "llm" | "deterministic" | undefined) ?? "deterministic",
    };
  }
  // Phase C pre-generation (see services/interviewSession.ts): exactly 7
  // questions, one per role competency plus two targeted at the weakest
  // areas, each persisted with its full spec before any session starts.
  const { questions, roleId, frameworkVersion, generationProvider, generationMethod } =
    await pregenerateInterviewQuestions({
      assessmentId: opts.assessmentId,
      candidateId: opts.candidateId,
      roleId: opts.roleId,
    });
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const interview = await client.query(
      `INSERT INTO interviews (candidate_id, assessment_id, interview_type, status)
       VALUES ($1, $2, 'assessment', 'scheduled') RETURNING *`,
      [opts.candidateId, opts.assessmentId],
    );
    const interviewId = interview.rows[0].id as string;
    const inserted: InterviewQuestionRow[] = [];
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      const row = await client.query(
        `INSERT INTO interview_questions
           (interview_id, category, question, question_order,
            competency_id, difficulty, expected_points, scoring_rubric,
            max_time_seconds, context, framework_version, source, is_follow_up)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'pre_generated', false)
         RETURNING *`,
        [
          interviewId,
          q.category,
          q.question,
          i,
          q.competencyId,
          q.difficulty,
          JSON.stringify(q.expectedPoints),
          JSON.stringify(q.scoringRubric),
          q.maxTimeSeconds,
          JSON.stringify({
            ...q.context,
            roleId,
            generationProvider,
            generationMethod,
          }),
          frameworkVersion,
        ],
      );
      inserted.push(row.rows[0] as InterviewQuestionRow);
    }
    await client.query("COMMIT");
    return {
      interview: interview.rows[0] as InterviewRow,
      questions: inserted,
      roleId,
      frameworkVersion,
      generationProvider,
      generationMethod,
    };
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}

export async function loadInterviewForCandidate(
  interviewId: string,
  candidateId: string,
): Promise<InterviewRow> {
  const res = await pool.query(
    `SELECT * FROM interviews WHERE id = $1 AND candidate_id = $2`,
    [interviewId, candidateId],
  );
  if (!res.rows.length) throw new ApiError(404, "Interview not found");
  return res.rows[0] as InterviewRow;
}

interface AnswerEvaluation {
  accuracy: number;
  understanding: number;
  depth: number;
  relevance: number;
  problemSolving: number;
  method: "llm" | "deterministic";
  notes: string;
}

const AnswerSchema = (u: unknown): AnswerEvaluation => {
  const o = u as Record<string, unknown>;
  const num = (v: unknown): number => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
  };
  return {
    accuracy: num(o.accuracy),
    understanding: num(o.understanding),
    depth: num(o.depth),
    relevance: num(o.relevance),
    problemSolving: num(o.problemSolving),
    method: "llm",
    notes: typeof o.notes === "string" ? o.notes : "",
  };
};

/** Deterministic per-answer evaluation: concept coverage + depth bands. */
export function evaluateAnswerDeterministic(
  question: string,
  answer: string,
  expectedConcepts: string[],
): AnswerEvaluation {
  const lower = answer.toLowerCase();
  const covered = expectedConcepts.filter((c) => lower.includes(c.toLowerCase()));
  const coverage = expectedConcepts.length ? covered.length / expectedConcepts.length : 0;
  const words = answer.trim().split(/\s+/).filter(Boolean).length;
  const depthBand = words < 20 ? 30 : words < 60 ? 55 : words < 150 ? 75 : 85;
  const relevance = question.length > 0 && words >= 10 ? 70 : 40;
  return {
    accuracy: Math.round(coverage * 70 + (words >= 20 ? 15 : 0)),
    understanding: Math.round(coverage * 60 + depthBand * 0.4),
    depth: depthBand,
    relevance,
    problemSolving: Math.round(coverage * 50 + (words >= 40 ? 20 : 0)),
    method: "deterministic",
    notes:
      covered.length > 0
        ? `Answer mentioned ${covered.length} of ${expectedConcepts.length} expected concept(s): ${covered.join(", ")}.`
        : "Answer did not mention the expected concepts for this question.",
  };
}

/**
 * Legacy single-answer endpoint (pre-session flow). Answers are
 * INSERT-ONCE: a second submit for the same question is rejected with
 * 409 — the old ON CONFLICT DO UPDATE re-submit behaviour was removed
 * in Phase C (submitted answers are immutable; see the
 * trg_interview_answers_immutable trigger in migration 011). Follow-ups
 * are a session-flow feature only (see services/interviewSession.ts)
 * and are NOT created here.
 */
export async function answerQuestion(opts: {
  interviewId: string;
  candidateId: string;
  questionId: string;
  answer: string;
}): Promise<{
  evaluation: AnswerEvaluation;
  score: number;
  followUp: InterviewQuestionRow | null;
}> {
  const interview = await loadInterviewForCandidate(opts.interviewId, opts.candidateId);
  if (interview.status === "completed") {
    throw new ApiError(409, "This interview is already completed");
  }
  const q = await pool.query(
    `SELECT * FROM interview_questions WHERE id = $1 AND interview_id = $2`,
    [opts.questionId, opts.interviewId],
  );
  if (!q.rows.length) throw new ApiError(404, "Question not found");
  const question = q.rows[0] as InterviewQuestionRow;
  const answer = opts.answer.trim();
  if (answer.length < 5) throw new ApiError(400, "Answer is too short");
  const already = await pool.query(
    `SELECT 1 FROM interview_answers WHERE question_id = $1`,
    [opts.questionId],
  );
  if (already.rows.length) {
    throw new ApiError(409, "This question has already been answered — answers are locked");
  }
  // Expected concepts come from the assessment context (real data only).
  const ctx = interview.assessment_id
    ? await loadAssessmentContext(interview.assessment_id)
    : null;
  const expectedConcepts = [
    ...(ctx?.changedFiles.map((f) => f.split("/").pop() ?? f) ?? []),
    ...(ctx?.technologies ?? []),
    ...(ctx?.challengeTitle.split(/\s+/).filter((w) => w.length > 4) ?? []),
  ].slice(0, 12);
  let evaluation: AnswerEvaluation;
  if (llmConfigured()) {
    try {
      evaluation = await chatJson(
        {
          system:
            "You are a senior technical interviewer evaluating one interview answer. Judge engineering knowledge only — never penalise accent, grammar, or language proficiency. Score 0-100 per dimension. Return strict JSON {accuracy, understanding, depth, relevance, problemSolving, notes}.",
          user: JSON.stringify({ question: question.question, answer, expectedConcepts }),
          jsonMode: true,
        },
        AnswerSchema,
      );
    } catch {
      evaluation = evaluateAnswerDeterministic(question.question, answer, expectedConcepts);
    }
  } else {
    evaluation = evaluateAnswerDeterministic(question.question, answer, expectedConcepts);
  }
  const score =
    Math.round(
      (evaluation.accuracy * 0.3 +
        evaluation.understanding * 0.25 +
        evaluation.depth * 0.15 +
        evaluation.relevance * 0.15 +
        evaluation.problemSolving * 0.15) *
        100,
    ) / 100;
  await pool.query(
    `INSERT INTO interview_answers
       (question_id, answer, evaluation, score, answered_at, locked_at)
     VALUES ($1, $2, $3, $4, now(), now())`,
    [opts.questionId, answer, JSON.stringify(evaluation), score],
  );
  return { evaluation, score, followUp: null };
}

export interface InterviewReport {
  interviewId: string;
  assessmentId: string | null;
  finalScore: number | null;
  transcript: { category: string; question: string; answer: string | null; score: number | null; evaluation: Record<string, unknown> | null }[];
  perQuestion: { question: string; category: string; score: number | null; evaluation: Record<string, unknown> | null }[];
  strengths: string[];
  knowledgeGaps: string[];
  learningAreas: string[];
  evidence: Record<string, unknown>;
}

/**
 * READ-ONLY report read (Phase C fix for C14). Viewing a report must
 * never finalise the interview: this returns the stored report, or null
 * when the interview has not been finished yet. The report is written
 * exactly once by the explicit finish transition in
 * services/interviewSession.ts (finishSession), which also persists the
 * immutable interview_reports row.
 */
export async function getInterviewReport(
  interviewId: string,
  candidateId: string,
): Promise<InterviewReport | null> {
  const interview = await loadInterviewForCandidate(interviewId, candidateId);
  if (interview.report) return interview.report as unknown as InterviewReport;
  return null;
}

export async function listInterviewQuestions(
  interviewId: string,
  candidateId: string,
): Promise<(InterviewQuestionRow & { answer: string | null; score: number | null })[]> {
  await loadInterviewForCandidate(interviewId, candidateId);
  const res = await pool.query(
    `SELECT iq.*, ia.answer, ia.score FROM interview_questions iq
      LEFT JOIN interview_answers ia ON ia.question_id = iq.id
      WHERE iq.interview_id = $1 ORDER BY iq.question_order ASC`,
    [interviewId],
  );
  return res.rows as (InterviewQuestionRow & { answer: string | null; score: number | null })[];
}

export { listEvents };
