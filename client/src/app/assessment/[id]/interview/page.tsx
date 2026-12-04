"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  Clock,
  HelpCircle,
  MessageSquareText,
  Send,
} from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { StudentPageHead, StudentShell } from "@/components/student/StudentShell";
import {
  BackToHub,
  ErrorState,
  InlineError,
  InterviewCoverageNote,
  LoadingState,
  ScoreBar,
  categoryLabel,
  prettyKey,
} from "@/components/assessment/shared";
import { InterviewReport } from "@/components/assessment/InterviewReport";
import {
  ApiHttpError,
  confirmInterviewReadiness,
  explainAgainInterview,
  fetchAssessment,
  fetchInterviewReport,
  fetchInterviewSession,
  finishInterviewSession,
  generateInterview,
  startInterviewSession,
  submitSessionAnswer,
  type ExplainAgainResult,
  type InterviewRow,
  type InterviewSessionState,
  type SessionAnswerResult,
  type SessionInterviewReport,
} from "@/lib/api";

function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function fmtClock(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

function fmtMinutes(seconds: number): string {
  const m = Math.round(seconds / 60);
  return m >= 1 ? `${m} min` : `${seconds} s`;
}

function errMessage(err: unknown, fallback: string): string {
  return err instanceof Error ? err.message : fallback;
}

/** The server never sends future questions, expected points or rubrics —
 *  the client only ever renders the current question. */
type Stage =
  | "loading"
  | "locked"
  | "pre-start"
  | "intro"
  | "running"
  | "report"
  | "report-missing";

function InterviewContent() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [stage, setStage] = useState<Stage>("loading");
  const [assessmentStatus, setAssessmentStatus] = useState<string | null>(null);
  const [interview, setInterview] = useState<InterviewRow | null>(null);
  const [genProvider, setGenProvider] = useState<"live" | "deterministic" | null>(null);
  const [state, setState] = useState<InterviewSessionState | null>(null);
  const [report, setReport] = useState<SessionInterviewReport | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  const [answer, setAnswer] = useState("");
  const [answerError, setAnswerError] = useState<string | null>(null);
  const [shortWarning, setShortWarning] = useState<SessionAnswerResult | null>(null);
  const [lastSubmit, setLastSubmit] = useState<SessionAnswerResult | null>(null);
  const [submittedAnswer, setSubmittedAnswer] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [explain, setExplain] = useState<ExplainAgainResult | null>(null);
  const [explainError, setExplainError] = useState<string | null>(null);
  const [explaining, setExplaining] = useState(false);

  const [reportError, setReportError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  // Display-only clock. Every deadline comes from the server; the client
  // never decides expiry — it refetches and lets the server advance.
  const [now, setNow] = useState(() => Date.now());
  const expiredRefetchFor = useRef<string | null>(null);

  const applyState = useCallback((s: InterviewSessionState) => {
    setState(s);
    const st = s.session.status;
    if (st === "intro") setStage("intro");
    else if (st === "in_progress") setStage("running");
    else if (st === "completed" || st === "expired") setStage("report-missing");
    else setStage("pre-start");
  }, []);

  const loadReport = useCallback(
    async (interviewId: string) => {
      setReportError(null);
      try {
        const r = await fetchInterviewReport(interviewId);
        setReport(r);
        setStage("report");
      } catch (err) {
        if (err instanceof ApiHttpError && err.status === 404) {
          setStage("report-missing");
        } else {
          setReportError(errMessage(err, "Could not load the interview report."));
          setStage("report-missing");
        }
      }
    },
    [],
  );

  const load = useCallback(async () => {
    setStage("loading");
    setError(null);
    setReport(null);
    setLastSubmit(null);
    setSubmittedAnswer(null);
    setShortWarning(null);
    setExplain(null);
    try {
      const a = await fetchAssessment(id);
      setAssessmentStatus(a.status);
      if (a.status !== "completed") {
        setStage("locked");
        return;
      }
      // Idempotent: returns the existing interview (and its 7 frozen
      // questions) when one already exists, creates it otherwise.
      const gen = await generateInterview(id);
      setInterview(gen.interview);
      setGenProvider(gen.generationProvider);
      if (gen.interview.status === "completed") {
        await loadReport(gen.interview.id);
        return;
      }
      try {
        const s = await fetchInterviewSession(gen.interview.id);
        applyState(s);
        if (s.session.status === "completed" || s.session.status === "expired") {
          await loadReport(gen.interview.id);
        }
      } catch (err) {
        if (err instanceof ApiHttpError && err.status === 404) {
          // No session yet — show the intro with the Start button.
          setStage("pre-start");
        } else {
          throw err;
        }
      }
    } catch (err) {
      setError(errMessage(err, "Could not load the interview."));
    }
  }, [id, applyState, loadReport]);

  useEffect(() => {
    load();
  }, [load]);

  // Tick the display clock while a question is live.
  useEffect(() => {
    if (stage !== "running") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [stage]);

  const refreshSession = useCallback(async () => {
    if (!interview) return;
    const s = await fetchInterviewSession(interview.id);
    applyState(s);
    if (s.session.status === "completed" || s.session.status === "expired") {
      await loadReport(interview.id);
    }
    return s;
  }, [interview, applyState, loadReport]);

  // When the server deadline for the current question passes, the server
  // advances to the next question (or finishes) — refetch once per
  // question so the client follows the server, never its own timer.
  const questionDeadline = state?.currentQuestion?.deadlineAt ?? null;
  const questionId = state?.currentQuestion?.id ?? null;
  const questionRemaining =
    questionDeadline !== null
      ? Math.max(0, Math.round((Date.parse(questionDeadline) - now) / 1000))
      : null;
  useEffect(() => {
    if (stage !== "running" || questionRemaining === null || questionId === null) return;
    if (questionRemaining > 0) return;
    if (expiredRefetchFor.current === questionId) return;
    expiredRefetchFor.current = questionId;
    refreshSession().catch((err) => {
      setAnswerError(errMessage(err, "The question time expired and the next question could not be loaded."));
    });
  }, [stage, questionRemaining, questionId, refreshSession]);

  // Clear the rephrased text when the question changes — it belongs to
  // the previous question only.
  useEffect(() => {
    setExplain(null);
    setExplainError(null);
  }, [questionId]);

  async function onStart() {
    if (!interview) return;
    setBusy(true);
    setBusyLabel("Starting the interview…");
    setError(null);
    try {
      const s = await startInterviewSession(interview.id);
      applyState(s);
    } catch (err) {
      setError(errMessage(err, "Could not start the interview."));
    } finally {
      setBusy(false);
      setBusyLabel(null);
    }
  }

  async function onReady() {
    if (!interview) return;
    setBusy(true);
    setBusyLabel("Confirming readiness…");
    setError(null);
    try {
      await confirmInterviewReadiness(interview.id);
      // This GET begins the clock and serves the first question.
      const s = await fetchInterviewSession(interview.id);
      applyState(s);
    } catch (err) {
      setError(errMessage(err, "Could not confirm readiness."));
    } finally {
      setBusy(false);
      setBusyLabel(null);
    }
  }

  async function onExplainAgain() {
    if (!interview) return;
    setExplaining(true);
    setExplainError(null);
    try {
      const r = await explainAgainInterview(interview.id);
      setExplain(r);
    } catch (err) {
      if (err instanceof ApiHttpError && err.status === 409) {
        setExplainError(err.message);
        // Sync the remaining budget from the server.
        refreshSession().catch(() => undefined);
      } else if (err instanceof ApiHttpError && err.status === 410) {
        setExplainError("The interview session has expired.");
        refreshSession().catch(() => undefined);
      } else {
        setExplainError(errMessage(err, "Could not explain the question again."));
      }
    } finally {
      setExplaining(false);
    }
  }

  async function onSubmit(confirmShort: boolean) {
    if (!interview || !state?.currentQuestion) return;
    const text = answer.trim();
    if (text.length === 0) {
      setAnswerError("Write your answer before submitting — an empty answer cannot be submitted.");
      return;
    }
    setSubmitting(true);
    setAnswerError(null);
    try {
      const res = await submitSessionAnswer(
        interview.id,
        state.currentQuestion.id,
        text,
        confirmShort ? true : undefined,
      );
      if (res.shortAnswerWarning) {
        // The server stored nothing — the candidate must confirm.
        setShortWarning(res);
        return;
      }
      setShortWarning(null);
      setLastSubmit(res);
      setSubmittedAnswer(text);
    } catch (err) {
      if (err instanceof ApiHttpError && err.status === 409) {
        setAnswerError("This answer was already submitted — answers are locked once submitted. Loading the current question…");
        refreshSession().catch(() => undefined);
      } else if (err instanceof ApiHttpError && err.status === 410) {
        setAnswerError("Time for this question expired, so it was left unanswered. Moving to the next question…");
        refreshSession().catch(() => undefined);
      } else {
        setAnswerError(errMessage(err, "Could not submit your answer."));
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function onNext() {
    setLastSubmit(null);
    setSubmittedAnswer(null);
    setShortWarning(null);
    setExplain(null);
    setAnswer("");
    setAnswerError(null);
    try {
      await refreshSession();
    } catch (err) {
      setAnswerError(errMessage(err, "Could not load the next question."));
    }
  }

  async function onFinish() {
    if (!interview) return;
    setFinishing(true);
    setReportError(null);
    try {
      const r = await finishInterviewSession(interview.id);
      setReport(r);
      setStage("report");
      setLastSubmit(null);
      setSubmittedAnswer(null);
    } catch (err) {
      setReportError(errMessage(err, "Could not finish the interview."));
    } finally {
      setFinishing(false);
    }
  }

  if (stage === "loading" && !error) return <LoadingState text="Loading the interview…" />;
  if (error && stage !== "pre-start" && stage !== "intro" && stage !== "running") {
    return <ErrorState message={error} onRetry={load} />;
  }

  const rules = state?.rules;
  const perQuestionSeconds = rules?.perQuestionSeconds ?? 300;
  const sessionTotalSeconds = rules?.sessionTotalSeconds ?? 2400;
  const shortWords = rules?.shortAnswerWords ?? 20;
  const q = state?.currentQuestion ?? null;
  const isFollowUp = q?.category === "follow_up";
  const sessionRemaining =
    state?.session.expiresAt !== null && state?.session.expiresAt !== undefined
      ? Math.max(0, Math.round((Date.parse(state.session.expiresAt) - now) / 1000))
      : state?.session.timeRemainingSeconds ?? null;
  // The server does not expose the per-question Explain Again count in
  // the session state, so before the first use on this question the
  // display assumes the full per-question budget; the server still
  // enforces it and answers 409 when it is used up.
  const explainRemainingQ = explain
    ? explain.remainingForQuestion
    : (rules?.maxExplainAgainPerQuestion ?? 1);
  const explainRemainingSession = explain
    ? explain.remainingForSession
    : state?.session.explainAgainRemaining ?? (rules?.maxExplainAgainPerSession ?? 2);
  const explainDisabled =
    stage !== "running" || explaining || explainRemainingQ <= 0 || explainRemainingSession <= 0;

  const introRules = (
    <ul className="as-list">
      <li>7 questions, based on your project and the code you submitted.</li>
      <li>One question at a time — you never see future questions.</li>
      <li>
        Each question has its own time limit ({fmtMinutes(perQuestionSeconds)}); the whole
        interview allows {fmtMinutes(sessionTotalSeconds)} in total. The timers are set by the
        server, not by this page.
      </li>
      <li>Answers are submitted once and cannot be edited afterwards.</li>
      <li>
        Explain Again rephrases the question in simpler words — it never reveals the answer.
        You can use it at most {rules?.maxExplainAgainPerQuestion ?? 1} time per question and{" "}
        {rules?.maxExplainAgainPerSession ?? 2} times in the whole interview.
      </li>
      <li>
        Answers shorter than {shortWords} words get a warning — you can still submit them after
        confirming.
      </li>
      <li>At most one follow-up question, only when an answer is partial.</li>
      <li>
        Text interview only — no voice. There is no webcam, microphone, keylogging or
        screenshot monitoring.
      </li>
      <li>Judged on engineering knowledge only — never on accent, grammar or language.</li>
    </ul>
  );

  return (
    <div className="st-stack">
      <div className="as-alert as-alert-info">
        <strong>Text-based interview.</strong> There is no voice interview.
        Questions come from your own project, challenge and submitted code.
        The interview score is shown <strong>separate</strong> from your coding
        score.
      </div>

      {genProvider === "deterministic" && (stage === "pre-start" || stage === "intro") ? (
        <div className="as-alert as-alert-warn" role="note">
          <strong>AI-assisted (mock/demo).</strong> The interview questions and
          scoring use the demo evaluator because no live AI is connected — the
          results are labelled mock, never presented as live AI.
        </div>
      ) : null}

      {error ? <InlineError message={error} /> : null}

      {/* ── Assessment not evaluated yet ─────────────────────────── */}
      {stage === "locked" ? (
        <section className="st-panel" aria-label="Interview not available yet">
          <h2>Interview unlocks after evaluation</h2>
          <p className="st-panel-desc">
            This assessment is {assessmentStatus ?? "not finished"} — submit it in the Lab and
            run the evaluation first. The interview is generated only once the assessment is
            evaluated (status “completed”).
          </p>
          <p style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <Link href={`/assessment/${id}/evaluation`} className="st-btn st-btn-blue">
              Go to evaluation
            </Link>
            <Link href={`/assessment/${id}/lab`} className="st-btn st-btn-outline">
              Open the Lab
            </Link>
          </p>
        </section>
      ) : null}

      {/* ── Intro: before start, and again as the readiness gate ── */}
      {(stage === "pre-start" || stage === "intro") && interview ? (
        <section className="st-panel" aria-label="Interview introduction and rules">
          <div className="st-panel-head">
            <div>
              <h2>{stage === "pre-start" ? "AI technical interview" : "Before you begin"}</h2>
              <p className="st-panel-desc">
                {stage === "pre-start"
                  ? "A real interviewer will ask you about the project and code you submitted — in writing, one question at a time."
                  : "Your interview is ready. Read the rules once more, then confirm you are ready — the clock starts only after that."}
              </p>
            </div>
            <span className="st-chip st-chip-blue">7 questions</span>
          </div>
          <h3 style={{ marginTop: 16 }}>How it works</h3>
          <div style={{ marginTop: 8 }}>{introRules}</div>
          <p style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
            {stage === "pre-start" ? (
              <button
                type="button"
                className="st-btn st-btn-blue"
                onClick={onStart}
                disabled={busy}
              >
                <MessageSquareText size={16} aria-hidden="true" />
                {busy ? busyLabel ?? "Starting…" : "Start interview"}
              </button>
            ) : (
              <button
                type="button"
                className="st-btn st-btn-blue"
                onClick={onReady}
                disabled={busy}
              >
                {busy ? busyLabel ?? "Confirming…" : "Yes, I’m ready"}
              </button>
            )}
            <Link href={`/assessment/${id}/evaluation`} className="st-btn st-btn-outline">
              Back to evaluation
            </Link>
          </p>
          {stage === "intro" ? (
            <p className="st-panel-desc" style={{ marginTop: 10 }}>
              The first question appears only after you confirm — nothing is timed until then.
            </p>
          ) : null}
        </section>
      ) : null}

      {/* ── One question at a time ──────────────────────────────── */}
      {stage === "running" && state && !q && !lastSubmit ? (
        <LoadingState text="Loading the next question…" />
      ) : null}
      {stage === "running" && state && q ? (
        <>
          <section className="st-panel" aria-label="Interview progress">
            <div className="as-lab-top">
              <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                <span className="st-chip st-chip-blue">
                  Question {state.progress.currentNumber ?? q.questionNumber} of{" "}
                  {state.progress.total}
                </span>
                {isFollowUp ? (
                  <span className="st-chip st-chip-amber">Follow-up question</span>
                ) : null}
                <span className="st-chip">
                  {state.progress.answered} of {state.progress.total} answered
                </span>
                {state.session.followUpsUsed > 0 ? (
                  <span className="st-chip">Follow-up used</span>
                ) : null}
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {questionRemaining !== null ? (
                  <div
                    className={`as-timer ${questionRemaining <= 60 ? "low" : ""}`}
                    role="timer"
                    aria-label="Time left for this question"
                  >
                    <Clock size={14} aria-hidden="true" style={{ verticalAlign: "-2px", marginRight: 4 }} />
                    {fmtClock(questionRemaining)}
                  </div>
                ) : null}
                {sessionRemaining !== null ? (
                  <div className="as-timer" role="timer" aria-label="Total time left in the interview">
                    Total {fmtClock(sessionRemaining)}
                  </div>
                ) : null}
              </div>
            </div>
          </section>

          {answerError ? <InlineError message={answerError} /> : null}

          {lastSubmit && submittedAnswer !== null ? (
            <section className="st-panel" aria-label="Answer submitted">
              <div className="st-panel-head">
                <div>
                  <h2>Answer submitted — locked</h2>
                  <p className="st-panel-desc">
                    Your answer cannot be edited now.
                    {lastSubmit.score !== null
                      ? ` Score: ${Math.round(lastSubmit.score)} / 100.`
                      : lastSubmit.evaluation?.status === "pending"
                        ? " Scoring is pending — the AI evaluation failed and no score was substituted."
                        : ""}
                  </p>
                </div>
                {lastSubmit.score !== null ? (
                  <span className="as-score-num">
                    {Math.round(lastSubmit.score)}
                    <small> / 100</small>
                  </span>
                ) : null}
              </div>
              {lastSubmit.evaluation?.provider === "mock" ? (
                <div className="as-alert as-alert-warn" role="note" style={{ marginTop: 12 }}>
                  <strong>AI-assisted (mock/demo).</strong> This score came from the
                  deterministic demo evaluator, not live AI.
                </div>
              ) : null}
              {lastSubmit.evaluation?.notes ? (
                <p className="st-note" style={{ marginTop: 12 }}>
                  <strong>Feedback: </strong>
                  {lastSubmit.evaluation.notes}
                </p>
              ) : null}
              {lastSubmit.followUp ? (
                <div className="as-alert as-alert-info" style={{ marginTop: 12 }}>
                  <strong>Follow-up added.</strong> Your answer was partial, so the
                  interviewer will ask one deeper question on this topic next.
                </div>
              ) : null}
              <p style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
                {lastSubmit.allAnswered ? (
                  <button
                    type="button"
                    className="st-btn st-btn-blue"
                    onClick={onFinish}
                    disabled={finishing}
                  >
                    {finishing ? "Finishing…" : "Finish interview — view report"}
                  </button>
                ) : (
                  <button type="button" className="st-btn st-btn-blue" onClick={onNext}>
                    Next question
                  </button>
                )}
              </p>
              {reportError ? <InlineError message={reportError} /> : null}
            </section>
          ) : (
            <section className="st-panel" aria-label={`Question ${q.questionNumber}`}>
              <p className="st-eyebrow">{categoryLabel(q.category)}</p>
              <p className="st-panel-desc" style={{ marginTop: 6 }}>
                Competency: {q.competencyId ? prettyKey(q.competencyId) : "—"}
                {q.difficulty ? ` · Difficulty: ${prettyKey(q.difficulty)}` : ""}
                {` · Time limit: ${fmtMinutes(q.maxTimeSeconds)}`}
              </p>
              <h3 style={{ marginTop: 10, fontSize: 17, lineHeight: 1.45 }}>{q.question}</h3>

              {explain ? (
                <div className="as-alert as-alert-info" style={{ marginTop: 14 }} role="note">
                  <strong>Same question, in simpler words:</strong>
                  <span style={{ display: "block", marginTop: 6 }}>{explain.rephrasedQuestion}</span>
                  {explain.provider === "mock" ? (
                    <span style={{ display: "block", marginTop: 6 }}>
                      AI-assisted (mock/demo) — rephrased by the demo evaluator.
                    </span>
                  ) : null}
                </div>
              ) : null}
              {explainError ? <InlineError message={explainError} /> : null}

              <label
                className="st-label"
                htmlFor="interview-answer"
                style={{ display: "block", marginTop: 16 }}
              >
                Your answer
              </label>
              <textarea
                id="interview-answer"
                className="st-input st-textarea"
                value={answer}
                onChange={(e) => {
                  setAnswer(e.target.value);
                  setAnswerError(null);
                  setShortWarning(null);
                }}
                placeholder="Write your answer here — explain your reasoning and ground it in what you actually built…"
                rows={8}
                disabled={submitting}
                aria-describedby="answer-word-count"
              />
              <p id="answer-word-count" className="st-panel-desc" style={{ marginTop: 6 }}>
                {wordCount(answer)} words · aim for at least {shortWords} words · submitted once,
                cannot be edited
              </p>

              {shortWarning ? (
                <div className="as-alert as-alert-warn" role="alert" style={{ marginTop: 12 }}>
                  <strong>Short answer.</strong> Your answer has{" "}
                  {shortWarning.wordCount ?? wordCount(answer)} words — fewer than the{" "}
                  {shortWarning.minWords ?? shortWords} words expected for this question. You can
                  keep editing, or submit it as it is.
                  <span style={{ display: "flex", gap: 10, marginTop: 10, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      className="st-btn st-btn-blue st-btn-sm"
                      onClick={() => onSubmit(true)}
                      disabled={submitting}
                    >
                      {submitting ? "Submitting…" : "Submit anyway"}
                    </button>
                    <button
                      type="button"
                      className="st-btn st-btn-outline st-btn-sm"
                      onClick={() => setShortWarning(null)}
                    >
                      Keep editing
                    </button>
                  </span>
                </div>
              ) : null}

              <div
                style={{
                  display: "flex",
                  gap: 10,
                  marginTop: 14,
                  alignItems: "center",
                  flexWrap: "wrap",
                }}
              >
                <button
                  type="button"
                  className="st-btn st-btn-blue"
                  onClick={() => onSubmit(false)}
                  disabled={submitting}
                >
                  <Send size={15} aria-hidden="true" />
                  {submitting ? "Submitting…" : "Submit answer"}
                </button>
                <button
                  type="button"
                  className="st-btn st-btn-outline"
                  onClick={onExplainAgain}
                  disabled={explainDisabled}
                  title={
                    explainRemainingSession <= 0
                      ? "Explain Again budget for this session is used up"
                      : explainRemainingQ <= 0
                        ? "Explain Again already used for this question"
                        : `Explain Again — ${explainRemainingQ} left for this question, ${explainRemainingSession} left in this interview`
                  }
                >
                  <HelpCircle size={15} aria-hidden="true" />
                  {explaining ? "Explaining…" : "Explain again"}
                </button>
                <span className="st-panel-desc" style={{ marginTop: 0 }}>
                  Explain Again: {explainRemainingQ} left for this question ·{" "}
                  {explainRemainingSession} left in this interview
                </span>
              </div>
            </section>
          )}
        </>
      ) : null}

      {/* ── Report ──────────────────────────────────────────────── */}
      {stage === "report" && report ? (
        <InterviewReport report={report} perspective="candidate" />
      ) : null}

      {stage === "report-missing" ? (
        <section className="st-panel" aria-label="Report not ready yet">
          <h2>Report not ready yet</h2>
          <p className="st-panel-desc">
            {state?.session.status === "expired"
              ? "This interview session expired before it was finished."
              : "This interview is finished, but its report is not available yet."}
            {reportError ? ` ${reportError}` : " Finish the interview first, then the report appears here."}
          </p>
          <p style={{ marginTop: 16, display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" className="st-btn st-btn-blue" onClick={load}>
              Reload interview
            </button>
            <BackToHub />
          </p>
        </section>
      ) : null}

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <BackToHub />
        <Link href={`/assessment/${id}/evaluation`} className="st-btn st-btn-outline st-btn-sm">
          Evaluation
        </Link>
        <Link href={`/assessment/${id}/competency`} className="st-btn st-btn-outline st-btn-sm">
          Competency profile
        </Link>
        <Link href="/assessment/verified" className="st-btn st-btn-outline st-btn-sm">
          Verified profile
        </Link>
      </div>
    </div>
  );
}

/** Report view — also the view after GET /report for a completed
 *  interview. Scores are shown exactly as the server stored them. */
export default function AssessmentInterviewPage() {
  return (
    <RequireAuth roles={["candidate"]}>
      <StudentShell>
        <StudentPageHead
          eyebrow="AI Interview"
          title={<>Code-grounded <span className="blue">interview</span></>}
          sub="Answer in writing, one question at a time. Questions are built from your project and submitted code, scored per answer, with at most one follow-up when an answer is partial."
        />
        <InterviewContent />
      </StudentShell>
    </RequireAuth>
  );
}
