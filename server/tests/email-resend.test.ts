import test, { after, before } from "node:test";
import assert from "node:assert/strict";

// Unit tests for the Resend email provider (EMAIL_PROVIDER=resend).
// NO real email is sent and NO real key is used: global fetch is stubbed
// in every test, and the key below is a fake placeholder value.
//
// Env vars are set before the dynamic import because config/env.ts reads
// process.env at import time. Each test file runs in its own process, so
// these assignments cannot leak into other files.
process.env.EMAIL_PROVIDER = "resend";
process.env.RESEND_API_KEY = "re_test_fake_key_do_not_use";
process.env.EMAIL_FROM = "GroundTruth <onboarding@resend.dev>";

const originalFetch = globalThis.fetch;

type Captured = { url: string; init: RequestInit };
let captured: Captured | null = null;
let nextResponse: { status: number; body: unknown } | Error = {
  status: 200,
  body: { id: "test-msg-id" },
};

let sendMail: typeof import("../src/services/email").sendMail;
let emailConfigured: typeof import("../src/config/env").emailConfigured;
let env: typeof import("../src/config/env").env;

before(async () => {
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    captured = { url, init: init ?? {} };
    if (nextResponse instanceof Error) throw nextResponse;
    return new Response(JSON.stringify(nextResponse.body), {
      status: nextResponse.status,
    });
  }) as typeof fetch;
  ({ sendMail } = await import("../src/services/email"));
  ({ emailConfigured, env } = await import("../src/config/env"));
});

after(() => {
  globalThis.fetch = originalFetch;
});

function setResponse(status: number, body: unknown): void {
  nextResponse = { status, body };
  captured = null;
}

test("provider is resend and emailConfigured() is true with key + from", () => {
  assert.equal(env.emailProvider, "resend");
  assert.equal(emailConfigured(), true);
});

test("sendMail() posts the right Resend request and resolves on 200", async () => {
  setResponse(200, { id: "test-msg-id" });
  await sendMail({
    to: "user@example.dev",
    subject: "Reset your GroundTruth password",
    text: "reset link here",
    html: "<p>reset link here</p>",
  });
  assert.ok(captured, "fetch was called");
  assert.equal(captured?.url, "https://api.resend.com/emails");
  assert.equal(captured?.init.method, "POST");
  const headers = captured?.init.headers as Record<string, string>;
  assert.equal(headers.Authorization, "Bearer re_test_fake_key_do_not_use");
  assert.equal(headers["Content-Type"], "application/json");
  const body = JSON.parse(String(captured?.init.body));
  assert.equal(body.from, "GroundTruth <onboarding@resend.dev>");
  assert.equal(body.to, "user@example.dev");
  assert.equal(body.subject, "Reset your GroundTruth password");
  assert.equal(body.text, "reset link here");
  assert.equal(body.html, "<p>reset link here</p>");
});

test("sendMail() rejects 502 naming an invalid key on 401", async () => {
  setResponse(401, { message: "Invalid API key" });
  await assert.rejects(
    sendMail({ to: "a@example.dev", subject: "x", text: "y" }),
    (err: unknown) => {
      const e = err as { status?: number; message?: string };
      return e.status === 502 && /api key invalid/i.test(e.message ?? "");
    },
  );
});

test("sendMail() rejects 502 naming domain verification on 403", async () => {
  setResponse(403, {
    message: "You can only send testing emails to your own email address",
  });
  await assert.rejects(
    sendMail({ to: "a@example.dev", subject: "x", text: "y" }),
    (err: unknown) => {
      const e = err as { status?: number; message?: string };
      return e.status === 502 && /domain not verified/i.test(e.message ?? "");
    },
  );
});

test("sendMail() rejects 502 naming the rate limit on 429", async () => {
  setResponse(429, { message: "Too many requests" });
  await assert.rejects(
    sendMail({ to: "a@example.dev", subject: "x", text: "y" }),
    (err: unknown) => {
      const e = err as { status?: number; message?: string };
      return e.status === 502 && /rate limit/i.test(e.message ?? "");
    },
  );
});

test("sendMail() rejects 502 on a network error (no secret in the message)", async () => {
  nextResponse = new Error("fetch failed");
  captured = null;
  await assert.rejects(
    sendMail({ to: "a@example.dev", subject: "x", text: "y" }),
    (err: unknown) => {
      const e = err as { status?: number; message?: string };
      return (
        e.status === 502 &&
        e.message === "Failed to send email" &&
        !/re_test_fake_key/.test(e.message ?? "")
      );
    },
  );
});
