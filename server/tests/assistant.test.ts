import test, { after } from "node:test";
import assert from "node:assert/strict";

// Phase 6 assistant tests — pure logic, no Postgres/Redis needed:
// the context formatter only ever renders real loaded data, the chat
// request schema rejects bad input, and the unavailable path (LLM not
// configured) fails with 503 before any database or model call.
import {
  answerAssistant,
  assistantChatSchema,
  formatAssistantContext,
  type AssistantContext,
} from "../src/services/assistant";

const savedMock = process.env.AI_MOCK;
after(() => {
  if (savedMock === undefined) delete process.env.AI_MOCK;
  else process.env.AI_MOCK = savedMock;
});

function fakeContext(): AssistantContext {
  return {
    dashboard: {
      profile: {
        candidate: {
          full_name: "Gaurav Yadav",
          headline: null,
          location: "Agra, India",
          degree: "btech",
          branch: "cse",
          graduation_year: 2027,
          target_roles: ["backend"],
        },
        skills: [{ name: "Python" }, { name: "FastAPI" }],
        projects: [
          {
            title: "GroundTruth AI",
            technologies: ["Python", "FastAPI"],
            description: "AI hiring verification platform.",
          },
        ],
        experience: [],
        certificates: [{ title: "Infosys Springboard AI/ML" }],
        completeness: { percent: 72, missing: ["experience"] },
      },
      counts: { applications: 2, matches: 1, open_jobs: 5 },
      matches: [
        {
          job_title: "Backend Engineer",
          company_name: "Acme",
          score: "0.82",
        },
      ],
      applications: [{ job_title: "Backend Engineer", status: "applied" }],
    } as unknown as AssistantContext["dashboard"],
    verified: {
      verifiedSkills: [{ skill: "Python" }],
      pendingSkills: [{ skill: "FastAPI" }],
    } as unknown as AssistantContext["verified"],
    job: null,
  };
}

test("context: only real facts are rendered, missing fields say so", () => {
  const text = formatAssistantContext(fakeContext());
  assert.match(text, /Gaurav Yadav/);
  assert.match(text, /headline: not set/);
  assert.match(text, /Python \(verified\)/);
  assert.match(text, /FastAPI/);
  assert.match(text, /pending verification: FastAPI/);
  assert.match(text, /Profile completeness: 72%/);
  assert.match(text, /Backend Engineer at Acme — 82% match/);
  assert.match(text, /Applications: 2 total/);
  // Nothing invented: no salary, no score guarantee, no fake company.
  assert.doesNotMatch(text, /guarantee/i);
  assert.doesNotMatch(text, /₹/);
});

test("context: a selected job renders its real requirements", () => {
  const ctx = fakeContext();
  ctx.job = {
    id: "00000000-0000-0000-0000-000000000001",
    title: "Backend Engineer",
    company_name: "Acme",
    location: "Bengaluru",
    employment_type: "full_time",
    salary_min: 500000,
    salary_max: 800000,
    skills: [
      { name: "Python", required: true },
      { name: "Docker", required: true },
    ],
  };
  const text = formatAssistantContext(ctx);
  assert.match(text, /SELECTED JOB for eligibility/);
  assert.match(text, /required skills: Python, Docker/);
  assert.match(text, /₹5,00,000–₹8,00,000/);
});

test("chat schema: rejects empty history, overlong content, bad roles", () => {
  assert.equal(assistantChatSchema.safeParse({ messages: [] }).success, false);
  assert.equal(
    assistantChatSchema.safeParse({
      messages: [{ role: "user", content: "x".repeat(2001) }],
    }).success,
    false,
  );
  assert.equal(
    assistantChatSchema.safeParse({
      messages: [{ role: "system", content: "hello" }],
    }).success,
    false,
  );
  assert.equal(
    assistantChatSchema.safeParse({
      messages: [{ role: "user", content: "hello" }],
    }).success,
    true,
  );
});

test("chat: unconfigured LLM fails 503 before any DB or model call", async () => {
  // Force the mock path: llmConfigured() is false when AI_MOCK=true, so
  // the endpoint must refuse instead of returning mock text as an answer.
  process.env.AI_MOCK = "true";
  await assert.rejects(
    answerAssistant("00000000-0000-0000-0000-000000000002", [
      { role: "user", content: "hello" },
    ]),
    (err: unknown) => {
      assert.equal((err as { status?: number }).status, 503);
      assert.match((err as Error).message, /unavailable/i);
      return true;
    },
  );
});
