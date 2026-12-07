"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeft,
  Bot,
  Briefcase,
  CheckCircle2,
  ChevronRight,
  MessageSquareText,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { firstNameOf } from "@/lib/auth";
import { fetchVerifiedProfile } from "@/lib/api";
import {
  TARGET_ROLE_OPTIONS,
  chatWithAssistant,
  fetchAssistantStatus,
  fetchDashboard,
  fetchProfile,
  improveProfileItems,
  targetRoleLabel,
  updateProfile,
  type AssistantMessage,
  type DashboardMatch,
  type FullProfile,
  type ProfileInput,
} from "@/lib/student";

/**
 * GroundTruth AI Assistant (Phase 6) — floating button + right panel
 * (full-screen on mobile), mounted in the student shell so the sidebar
 * "AI Assistant" action (window event `gt:open-assistant`) can open it
 * from any student page.
 *
 * Two modes:
 * - Chat: freeform questions + quick actions, answered by the live LLM
 *   from the real profile (server endpoint). When the LLM is not
 *   configured the panel shows an explicit unavailable state and the
 *   chat input is disabled — never a fake answer.
 * - Guided setup: asks ONLY the missing profile questions, one at a
 *   time, with progress, clickable options, custom text, skip, edit
 *   (Back) and confirm-before-save via the real updateProfile API.
 *   Guided setup needs no LLM, so it works even when the AI is down.
 *   Projects / experience / coding profiles can't be saved from a chat
 *   answer (they are structured rows), so the greeting links to the
 *   right onboarding stage for those instead of pretending to save them.
 * State (chat + guided answers) is persisted per user in localStorage.
 */

type QuestionKey = "target_roles" | "location" | "headline" | "skills" | "summary";

interface GuidedQuestion {
  key: QuestionKey;
  title: string;
  hint: string;
  kind: "options" | "text" | "textarea";
  options?: { value: string; label: string }[];
  placeholder?: string;
}

function buildQuestions(profile: FullProfile): GuidedQuestion[] {
  const c = profile.candidate;
  const questions: GuidedQuestion[] = [];
  if (c.target_roles.length === 0) {
    questions.push({
      key: "target_roles",
      title: "What role are you targeting?",
      hint: "Pick one — you can add more roles from your profile later.",
      kind: "options",
      options: TARGET_ROLE_OPTIONS,
    });
  }
  if (!c.location) {
    questions.push({
      key: "location",
      title: "Where are you based?",
      hint: "City and country — recruiters filter by this.",
      kind: "text",
      placeholder: "e.g. Bengaluru, India",
    });
  }
  if (!c.headline) {
    questions.push({
      key: "headline",
      title: "Add a one-line headline",
      hint: "What you do, in one line — recruiters see this first.",
      kind: "text",
      placeholder: "e.g. Python Backend Developer",
    });
  }
  if (profile.skills.length === 0) {
    questions.push({
      key: "skills",
      title: "What are your top skills?",
      hint: "Separate with commas — e.g. Python, FastAPI, SQL.",
      kind: "text",
      placeholder: "e.g. Python, FastAPI, SQL",
    });
  }
  if (!c.summary) {
    questions.push({
      key: "summary",
      title: "Write a short summary about yourself",
      hint: "Two or three sentences: what you build and what you're looking for.",
      kind: "textarea",
      placeholder: "I'm a final-year CSE student who builds…",
    });
  }
  return questions.slice(0, 5);
}

const QUICK_ACTIONS: { label: string; prompt: string; jobPicker?: boolean }[] = [
  {
    label: "Find jobs for my skills",
    prompt: "Find jobs for my skills — which of my matched roles fit best, and why?",
  },
  {
    label: "What's missing in my profile?",
    prompt: "What's missing in my profile, and what should I add first?",
  },
  {
    label: "How can I improve my match score?",
    prompt: "How can I improve my match score?",
  },
  {
    label: "Suggest skills to learn",
    prompt: "Which skills should I learn next, based on my profile and my matched jobs?",
  },
  {
    label: "Am I eligible for this job?",
    prompt: "Am I eligible for this job?",
    jobPicker: true,
  },
  {
    label: "Generate my career report",
    prompt: "Generate my career report: summarise my profile strengths, gaps and next steps.",
  },
];

interface GuidedState {
  step: number;
  answers: Partial<Record<QuestionKey, string>>;
  skipped: QuestionKey[];
  done: boolean;
}

const EMPTY_GUIDED: GuidedState = { step: 0, answers: {}, skipped: [], done: false };

/** Renders an assistant reply as formatted markdown (bold, lists, code,
 * links) instead of showing the raw `**` markers as text. Links open in a
 * new tab. Raw HTML in a reply is escaped by react-markdown, never
 * injected. User messages stay plain text. */
function AssistantReply({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      components={{
        a: ({ href, children }) => (
          <a href={href} target="_blank" rel="noreferrer">
            {children}
          </a>
        ),
      }}
    >
      {content}
    </ReactMarkdown>
  );
}

function loadPersisted(userId: string): {
  chat: AssistantMessage[];
  guided: GuidedState;
} {
  try {
    const raw = localStorage.getItem(`gt-assistant-${userId}`);
    if (!raw) return { chat: [], guided: EMPTY_GUIDED };
    const parsed = JSON.parse(raw) as {
      chat?: AssistantMessage[];
      guided?: GuidedState;
    };
    return {
      chat: Array.isArray(parsed.chat) ? parsed.chat.slice(-30) : [],
      guided: parsed.guided ?? EMPTY_GUIDED,
    };
  } catch {
    return { chat: [], guided: EMPTY_GUIDED };
  }
}

export function AssistantPanel() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [aiAvailable, setAiAvailable] = useState<boolean | null>(null);
  const [profile, setProfile] = useState<FullProfile | null>(null);
  const [verifiedCount, setVerifiedCount] = useState<number | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [view, setView] = useState<"home" | "chat" | "guided" | "review">("home");
  const [chat, setChat] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [guided, setGuided] = useState<GuidedState>(EMPTY_GUIDED);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [jobPickerOpen, setJobPickerOpen] = useState(false);
  const [pickerJobs, setPickerJobs] = useState<DashboardMatch[] | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const userId = user?.id ?? null;
  const questions = profile ? buildQuestions(profile) : [];

  // Open from anywhere (sidebar action dispatches this event).
  useEffect(() => {
    const handler = () => setOpen(true);
    window.addEventListener("gt:open-assistant", handler);
    return () => window.removeEventListener("gt:open-assistant", handler);
  }, []);

  // Esc closes the panel.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open ]);

  // Hydrate persisted state once per user.
  useEffect(() => {
    if (!userId || hydrated) return;
    const persisted = loadPersisted(userId);
    setChat(persisted.chat);
    setGuided(persisted.guided);
    setHydrated(true);
  }, [userId, hydrated]);

  // Persist (only after hydration, so we never overwrite stored state
  // with the empty defaults).
  useEffect(() => {
    if (!userId || !hydrated) return;
    try {
      localStorage.setItem(
        `gt-assistant-${userId}`,
        JSON.stringify({ chat: chat.slice(-30), guided }),
      );
    } catch {
      // Storage full/blocked — the assistant still works this session.
    }
  }, [chat, guided, userId, hydrated]);

  // Load status + profile the first time the panel opens.
  useEffect(() => {
    if (!open || loaded) return;
    setLoaded(true);
    Promise.all([
      fetchAssistantStatus(),
      fetchProfile(),
      fetchVerifiedProfile().catch(() => null),
    ])
      .then(([status, full, verified]) => {
        setAiAvailable(status.aiAvailable);
        setProfile(full);
        if (verified) setVerifiedCount(verified.verifiedSkills.length);
      })
      .catch((err) =>
        setLoadError(err instanceof Error ? err.message : "Could not load the assistant."),
      );
  }, [open, loaded]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat, sending, view]);

  const sendMessage = useCallback(
    async (text: string, jobId?: string) => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;
      setChatError(null);
      setJobPickerOpen(false);
      const userMsg: AssistantMessage = { role: "user", content: trimmed };
      const history = [...chat, userMsg].slice(-10);
      setChat(history);
      setInput("");
      setSending(true);
      try {
        const res = await chatWithAssistant(history, jobId);
        setChat((prev) => [
          ...prev,
          { role: "assistant", content: res.reply },
        ]);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Could not reach the assistant.";
        setChatError(message);
        if (/unavailable/i.test(message)) setAiAvailable(false);
      } finally {
        setSending(false);
      }
    },
    [chat, sending],
  );

  // Opened from the Skill Roadmap ("Ask the Assistant for a learning
  // plan") — opens the chat and sends the question as a real message.
  useEffect(() => {
    const handler = (e: Event) => {
      const prompt = (e as CustomEvent<{ prompt?: string }>).detail?.prompt;
      if (!prompt) return;
      setOpen(true);
      setView("chat");
      sendMessage(prompt);
    };
    window.addEventListener("gt:assistant-ask", handler);
    return () => window.removeEventListener("gt:assistant-ask", handler);
  }, [sendMessage]);

  async function openJobPicker() {
    setJobPickerOpen(true);
    if (pickerJobs === null) {
      try {
        const data = await fetchDashboard();
        setPickerJobs(data.matches.slice(0, 5));
      } catch {
        setPickerJobs([]);
      }
    }
  }

  // ── Guided flow helpers ──────────────────────────────────────────────
  const question = questions[guided.step] ?? null;
  const answerFor = (key: QuestionKey) => guided.answers[key] ?? "";

  function startGuided() {
    setSaved(false);
    setSaveError(null);
    setGuided({ step: 0, answers: {}, skipped: [], done: false });
    setDraft("");
    setView("guided");
  }

  function answerAndNext(value: string) {
    if (!question) return;
    const next = {
      ...guided,
      answers: { ...guided.answers, [question.key]: value },
    };
    if (guided.step + 1 >= questions.length) {
      setGuided(next);
      setView("review");
    } else {
      setGuided({ ...next, step: guided.step + 1 });
      setDraft("");
    }
  }

  function skipQuestion() {
    if (!question) return;
    const next = {
      ...guided,
      skipped: [...guided.skipped, question.key],
    };
    if (guided.step + 1 >= questions.length) {
      setGuided(next);
      setView("review");
    } else {
      setGuided({ ...next, step: guided.step + 1 });
      setDraft("");
    }
  }

  function goBack() {
    if (guided.step === 0) {
      setView("home");
      return;
    }
    setGuided({ ...guided, step: guided.step - 1 });
    const prevKey = questions[guided.step - 1]?.key;
    setDraft(prevKey ? (guided.answers[prevKey] ?? "") : "");
  }

  async function confirmSave() {
    const input: ProfileInput = {};
    const a = guided.answers;
    if (a.target_roles) input.target_roles = [a.target_roles];
    if (a.location) input.location = a.location.trim();
    if (a.headline) input.headline = a.headline.trim();
    if (a.summary) input.summary = a.summary.trim();
    if (a.skills) {
      const skills = a.skills
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 30);
      if (skills.length > 0) input.skills = skills;
    }
    if (Object.keys(input).length === 0) {
      setGuided({ ...guided, done: true });
      setSaved(true);
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await updateProfile(input);
      setProfile(updated);
      setGuided({ ...guided, done: true });
      setSaved(true);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not save your answers.");
    } finally {
      setSaving(false);
    }
  }

  const firstName = user ? firstNameOf(user.full_name) : "there";
  const missingItems = profile ? improveProfileItems(profile) : [];
  const completeness = profile?.completeness.percent ?? null;

  return (
    <>
      <button
        type="button"
        className="gt-assistant-fab"
        aria-label="Open GroundTruth AI Assistant"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <Sparkles size={20} aria-hidden="true" />
        <span>AI Assistant</span>
      </button>

      {open ? (
        <div className="gt-assistant-wrap" role="dialog" aria-label="GroundTruth AI Assistant">
          <div className="gt-assistant-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />
          <section className="gt-assistant-panel">
            <header className="gt-assistant-head">
              <span className="gt-assistant-avatar" aria-hidden="true">
                <Bot size={20} />
              </span>
              <div style={{ minWidth: 0, flex: 1 }}>
                <h2>GroundTruth AI Assistant</h2>
                <p>
                  {aiAvailable === false
                    ? "AI chat unavailable — guided setup still works"
                    : aiAvailable === true
                      ? "Live AI · answers from your real profile"
                      : "Checking availability…"}
                </p>
              </div>
              <button
                type="button"
                className="gt-assistant-close"
                aria-label="Close assistant"
                onClick={() => setOpen(false)}
              >
                <X size={18} aria-hidden="true" />
              </button>
            </header>

            <div className="gt-assistant-body">
              {loadError ? (
                <div className="st-empty-inline" role="alert">
                  <h3>Couldn&apos;t load the assistant</h3>
                  <p>{loadError}</p>
                  <button
                    type="button"
                    className="st-btn st-btn-blue st-btn-sm"
                    onClick={() => {
                      setLoaded(false);
                      setLoadError(null);
                    }}
                  >
                    Try again
                  </button>
                </div>
              ) : !profile ? (
                <div className="st-loading" role="status" aria-label="Loading">
                  <span className="st-spinner" aria-hidden="true" />
                  <p>Loading your profile…</p>
                </div>
              ) : view === "home" ? (
                <>
                  <div className="gt-assistant-greeting">
                    <p>
                      Hi {firstName} — I checked your profile. It&apos;s{" "}
                      <strong>{completeness}% complete</strong>
                      {verifiedCount !== null && verifiedCount > 0
                        ? `, with ${verifiedCount} verified skill${verifiedCount === 1 ? "" : "s"}`
                        : ""}
                      .
                    </p>
                    {missingItems.length > 0 ? (
                      <p style={{ marginTop: 8 }}>
                        Still missing:{" "}
                        {missingItems.map((m) => m.label).join(", ")}.{" "}
                        <Link href="/student/profile">Improve your profile</Link>
                      </p>
                    ) : (
                      <p style={{ marginTop: 8 }}>
                        Your profile is complete — nice work. Ask me anything below.
                      </p>
                    )}
                  </div>

                  {questions.length > 0 ? (
                    <button
                      type="button"
                      className="st-btn st-btn-blue"
                      style={{ width: "100%", justifyContent: "center" }}
                      onClick={startGuided}
                    >
                      <MessageSquareText size={16} aria-hidden="true" />
                      Complete my profile — {questions.length} quick question
                      {questions.length === 1 ? "" : "s"}
                    </button>
                  ) : null}

                  <p className="gt-assistant-label">Quick actions</p>
                  <div className="gt-assistant-chips">
                    {QUICK_ACTIONS.map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        className="gt-assistant-chip"
                        disabled={aiAvailable === false}
                        onClick={() => {
                          if (a.jobPicker) {
                            setView("chat");
                            openJobPicker();
                          } else {
                            setView("chat");
                            sendMessage(a.prompt);
                          }
                        }}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                  {aiAvailable === false ? (
                    <p className="gt-assistant-unavailable" role="status">
                      The AI chat is unavailable right now — the AI service
                      isn&apos;t configured on the server. Your dashboard, jobs
                      and applications still work, and the guided profile
                      setup above doesn&apos;t need AI.
                    </p>
                  ) : null}
                  {chat.length > 0 ? (
                    <button
                      type="button"
                      className="st-btn st-btn-outline st-btn-sm"
                      onClick={() => setView("chat")}
                    >
                      Continue your chat ({chat.length} message
                      {chat.length === 1 ? "" : "s"})
                      <ChevronRight size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                </>
              ) : view === "guided" && question ? (
                <>
                  <p className="gt-assistant-progress" aria-label={`Question ${guided.step + 1} of ${questions.length}`}>
                    Question {guided.step + 1} of {questions.length}
                  </p>
                  <div
                    className="gt-assistant-progressbar"
                    role="progressbar"
                    aria-valuenow={guided.step + 1}
                    aria-valuemin={1}
                    aria-valuemax={questions.length}
                  >
                    <span style={{ width: `${((guided.step + 1) / questions.length) * 100}%` }} />
                  </div>
                  <h3 className="gt-assistant-question">{question.title}</h3>
                  <p className="st-panel-desc">{question.hint}</p>

                  {question.kind === "options" ? (
                    <div className="gt-assistant-options" role="group" aria-label={question.title}>
                      {(question.options ?? []).map((o) => (
                        <button
                          key={o.value}
                          type="button"
                          className={`gt-assistant-option${draft === o.value ? " selected" : ""}`}
                          aria-pressed={draft === o.value}
                          onClick={() => setDraft(o.value)}
                        >
                          {o.label}
                        </button>
                      ))}
                    </div>
                  ) : question.kind === "textarea" ? (
                    <textarea
                      className="st-input"
                      rows={4}
                      value={draft}
                      placeholder={question.placeholder}
                      aria-label={question.title}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                  ) : (
                    <input
                      className="st-input"
                      type="text"
                      value={draft}
                      placeholder={question.placeholder}
                      aria-label={question.title}
                      onChange={(e) => setDraft(e.target.value)}
                    />
                  )}

                  <div className="gt-assistant-nav">
                    <button type="button" className="st-btn st-btn-outline st-btn-sm" onClick={goBack}>
                      <ArrowLeft size={15} aria-hidden="true" /> Back
                    </button>
                    <button
                      type="button"
                      className="st-btn st-btn-outline st-btn-sm"
                      onClick={skipQuestion}
                    >
                      Skip
                    </button>
                    <button
                      type="button"
                      className="st-btn st-btn-blue st-btn-sm"
                      disabled={draft.trim() === ""}
                      onClick={() => answerAndNext(draft.trim())}
                    >
                      {guided.step + 1 >= questions.length ? "Review answers" : "Next"}
                    </button>
                  </div>
                  <p className="st-note">
                    Your answers are only saved when you confirm them on the
                    review screen — nothing is saved yet.
                  </p>
                </>
              ) : view === "review" ? (
                <>
                  <h3 className="gt-assistant-question">Review before saving</h3>
                  <p className="st-panel-desc">
                    Check your answers — you can go back and edit any of them.
                  </p>
                  {saved ? (
                    <div className="gt-assistant-saved" role="status">
                      <CheckCircle2 size={18} aria-hidden="true" />
                      <div>
                        <strong>Saved to your profile.</strong>
                        <p>Your profile is now {profile.completeness.percent}% complete.</p>
                        <Link href="/student/profile">View your profile</Link>
                      </div>
                    </div>
                  ) : (
                    <>
                      <ul className="gt-assistant-review">
                        {questions.map((q, i) => {
                          const value = guided.answers[q.key];
                          const skipped = guided.skipped.includes(q.key);
                          return (
                            <li key={q.key}>
                              <div>
                                <strong>{q.title}</strong>
                                <p>
                                  {skipped
                                    ? "Skipped"
                                    : value
                                      ? q.key === "target_roles"
                                        ? targetRoleLabel(value)
                                        : value
                                      : "Not answered"}
                                </p>
                              </div>
                              <button
                                type="button"
                                className="gt-assistant-edit"
                                onClick={() => {
                                  setGuided({ ...guided, step: i });
                                  setDraft(value ?? "");
                                  setView("guided");
                                }}
                              >
                                Edit
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                      {saveError ? (
                        <p className="st-error-text" role="alert">
                          {saveError}
                        </p>
                      ) : null}
                      <div className="gt-assistant-nav">
                        <button
                          type="button"
                          className="st-btn st-btn-outline st-btn-sm"
                          onClick={() => setView("home")}
                        >
                          Discard
                        </button>
                        <button
                          type="button"
                          className="st-btn st-btn-blue st-btn-sm"
                          disabled={saving}
                          onClick={confirmSave}
                        >
                          {saving ? "Saving…" : "Confirm & save"}
                        </button>
                      </div>
                    </>
                  )}
                  {saved ? (
                    <button
                      type="button"
                      className="st-btn st-btn-outline st-btn-sm"
                      onClick={() => {
                        setView("home");
                        setSaved(false);
                      }}
                    >
                      Back to assistant
                    </button>
                  ) : null}
                </>
              ) : (
                <>
                  {jobPickerOpen ? (
                    <div className="gt-assistant-picker" role="group" aria-label="Pick a job">
                      <p>
                        <strong>Which job?</strong> Pick one of your top
                        matched roles and I&apos;ll check your eligibility
                        against its real requirements.
                      </p>
                      {pickerJobs === null ? (
                        <p className="st-panel-desc">Loading your matches…</p>
                      ) : pickerJobs.length === 0 ? (
                        <p className="st-panel-desc">
                          No matched jobs yet — the matching engine hasn&apos;t
                          scored any roles for you.
                        </p>
                      ) : (
                        pickerJobs.map((j) => (
                          <button
                            key={j.job_id}
                            type="button"
                            className="gt-assistant-job"
                            onClick={() =>
                              sendMessage(
                                `Am I eligible for the ${j.job_title} role at ${j.company_name ?? "this company"}?`,
                                j.job_id,
                              )
                            }
                          >
                            <Briefcase size={15} aria-hidden="true" />
                            {j.job_title} · {j.company_name ?? "Unknown company"}
                          </button>
                        ))
                      )}
                      <button
                        type="button"
                        className="st-btn st-btn-outline st-btn-sm"
                        onClick={() => setJobPickerOpen(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  ) : null}

                  <div className="gt-assistant-messages" aria-live="polite">
                    {chat.length === 0 ? (
                      <div className="gt-assistant-empty">
                        <Bot size={22} aria-hidden="true" />
                        <p>
                          Hi {firstName}! Ask me about your profile, your
                          matches, or which skills to learn next — I answer
                          from your real profile, never from guesses.
                        </p>
                      </div>
                    ) : (
                      chat.map((m, i) => (
                        <div
                          key={i}
                          className={`gt-assistant-msg ${m.role}`}
                        >
                          {m.role === "assistant" ? (
                            <AssistantReply content={m.content} />
                          ) : (
                            m.content
                          )}
                        </div>
                      ))
                    )}
                    {sending ? (
                      <div className="gt-assistant-msg assistant typing">
                        Thinking…
                      </div>
                    ) : null}
                    <div ref={messagesEndRef} />
                  </div>
                  {chatError ? (
                    <p className="st-error-text" role="alert">
                      {chatError}
                    </p>
                  ) : null}
                  <div className="gt-assistant-chips">
                    {QUICK_ACTIONS.slice(0, 4).map((a) => (
                      <button
                        key={a.label}
                        type="button"
                        className="gt-assistant-chip"
                        disabled={aiAvailable === false || sending}
                        onClick={() => sendMessage(a.prompt)}
                      >
                        {a.label}
                      </button>
                    ))}
                  </div>
                  <form
                    className="gt-assistant-input"
                    onSubmit={(e) => {
                      e.preventDefault();
                      sendMessage(input);
                    }}
                  >
                    <input
                      className="st-input"
                      type="text"
                      value={input}
                      placeholder={
                        aiAvailable === false
                          ? "AI chat is unavailable right now"
                          : "Ask about your profile or jobs…"
                      }
                      aria-label="Message the assistant"
                      disabled={aiAvailable === false || sending}
                      onChange={(e) => setInput(e.target.value)}
                    />
                    <button
                      type="submit"
                      className="st-btn st-btn-blue"
                      disabled={aiAvailable === false || sending || input.trim() === ""}
                      aria-label="Send message"
                    >
                      <Send size={16} aria-hidden="true" />
                    </button>
                  </form>
                  <button
                    type="button"
                    className="gt-assistant-home"
                    onClick={() => setView("home")}
                  >
                    <ArrowLeft size={15} aria-hidden="true" /> Back to assistant home
                  </button>
                </>
              )}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
