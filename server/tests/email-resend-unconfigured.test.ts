import test, { after, before } from "node:test";
import assert from "node:assert/strict";

// Unit tests for the Resend provider when it is NOT configured, and for
// the SMTP provider's default. NO real email is sent and NO real key is used.
process.env.EMAIL_PROVIDER = "resend";
process.env.EMAIL_FROM = "GroundTruth <onboarding@resend.dev>";
// NOTE: RESEND_API_KEY is deliberately NOT set.

let sendMail: typeof import("../src/services/email").sendMail;
let emailConfigured: typeof import("../src/config/env").emailConfigured;
let env: typeof import("../src/config/env").env;

before(async () => {
  ({ sendMail } = await import("../src/services/email"));
  ({ emailConfigured, env } = await import("../src/config/env"));
});

test("provider is resend but emailConfigured() is false without a key", () => {
  assert.equal(env.emailProvider, "resend");
  assert.equal(emailConfigured(), false);
});

test("sendMail() fails closed with 503 when Resend is unconfigured", async () => {
  await assert.rejects(
    sendMail({ to: "a@example.dev", subject: "x", text: "y" }),
    (err: unknown) => {
      const e = err as { status?: number; message?: string };
      return e.status === 503 && /not configured/.test(e.message ?? "");
    },
  );
});
