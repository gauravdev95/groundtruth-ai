import nodemailer, { type Transporter } from "nodemailer";
import { ApiError } from "../middleware/errorHandler";
import { emailConfigured, env } from "../config/env";

// Outgoing email (Phase 14, 23 Nov 2026; Resend provider added 24 Nov 2026).
// Two providers behind one interface — selected by EMAIL_PROVIDER:
//
//   EMAIL_PROVIDER=smtp   (default) Nodemailer over plain SMTP.
//   EMAIL_PROVIDER=resend Resend HTTPS Email API (POST https://api.resend.com/emails).
//
// The SMTP path is unchanged: any SMTP host works (Gmail, SendGrid, SES, ...),
// configured env-only (SMTP_HOST / SMTP_PORT / SMTP_SECURE / SMTP_USER /
// SMTP_PASS / EMAIL_FROM — see config/env.ts). Render Free blocks outbound
// SMTP on ports 25/465/587, so SMTP cannot deliver from the production
// server; Resend (pure HTTPS, port 443) is the production provider there.
// Resend needs RESEND_API_KEY + EMAIL_FROM. The from address must be on a
// domain verified in Resend to deliver to anyone other than the Resend
// account owner; without a verified domain only the test sender
// onboarding@resend.dev works, and only to the account owner's own address
// (Resend answers 403 otherwise). See docs/EMAIL.md.
//
// Behaviour mirrors the Cloudinary integration: when the selected provider
// is not configured the service fails closed with a clear 503 instead of
// pretending mail was sent. NOTHING in this module sends mail at import
// time; the SMTP transport is created lazily on first use. Credentials are
// never logged. Delivery is NOT claimed without a real delivery test —
// that test needs a Resend key + Gaurav's approval to send to his own
// address (BLOCKED user step, see docs/EMAIL.md).

const RESEND_API_URL = "https://api.resend.com/emails";
const RESEND_TIMEOUT_MS = 15000;

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (!emailConfigured()) {
    throw new ApiError(503, "Email is not configured (SMTP_* env vars missing)");
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: { user: env.smtpUser, pass: env.smtpPass },
    });
  }
  return transporter;
}

/** Short, secret-free reason for a failed Resend call, for logs and the
 *  502 message. The API response body is never logged or returned. */
function resendFailureReason(status: number): string {
  switch (status) {
    case 400:
      return "Resend rejected the request (400 — check EMAIL_FROM)";
    case 401:
      return "Resend API key invalid (401)";
    case 403:
      return "Resend domain not verified, or test sender restricted to the account owner (403)";
    case 422:
      return "Resend validation error (422 — check from/to/subject)";
    case 429:
      return "Resend rate limit reached (429)";
    default:
      return `Resend request failed (${status})`;
  }
}

async function sendViaResend(options: MailOptions): Promise<void> {
  let res: Response;
  try {
    res = await fetch(RESEND_API_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.resendApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.emailFrom,
        to: options.to,
        subject: options.subject,
        text: options.text,
        html: options.html,
      }),
      signal: AbortSignal.timeout(RESEND_TIMEOUT_MS),
    });
  } catch {
    // Network error / timeout — no response body exists to leak.
    console.error("[email] Resend send failed: network error or timeout");
    throw new ApiError(502, "Failed to send email");
  }
  if (!res.ok) {
    // Never log the response body: Resend error payloads can echo the
    // request. The mapped reason is enough to act on.
    const reason = resendFailureReason(res.status);
    console.error(`[email] Resend send failed: ${reason}`);
    throw new ApiError(502, `Failed to send email (${reason})`);
  }
  // Success body ({ id }) is intentionally discarded — the id is not
  // needed by any caller today.
}

export interface MailOptions {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

/** Send one email via the configured provider. Throws ApiError(503) when
 *  the selected provider is unconfigured, and ApiError(502) on failure.
 *  The SMTP path is byte-identical to before the Resend provider was
 *  added; the Resend path throws the same 502 shape. */
export async function sendMail(options: MailOptions): Promise<void> {
  if (env.emailProvider === "resend") {
    if (!emailConfigured()) {
      throw new ApiError(
        503,
        "Email is not configured (RESEND_API_KEY / EMAIL_FROM missing)",
      );
    }
    await sendViaResend(options);
    return;
  }
  const transport = getTransporter();
  try {
    await transport.sendMail({
      from: env.emailFrom,
      to: options.to,
      subject: options.subject,
      text: options.text,
      html: options.html,
    });
  } catch (err) {
    // Never log the error object here — some transports include auth
    // material in it. Callers log a short message only.
    throw new ApiError(502, "Failed to send email");
  }
}

/** Password-reset email body. The link is built by the caller (auth route);
 *  this only renders the message so the wording stays in one place. */
export function resetPasswordMail(resetUrl: string): {
  subject: string;
  text: string;
  html: string;
} {
  return {
    subject: "Reset your GroundTruth password",
    text:
      "You asked to reset your GroundTruth password.\n\n" +
      `Open this link to choose a new password (valid for 30 minutes):\n${resetUrl}\n\n` +
      "If you did not ask for this, ignore this email — your password will not change.",
    html:
      "<p>You asked to reset your GroundTruth password.</p>" +
      `<p><a href="${resetUrl}">Choose a new password</a> (valid for 30 minutes).</p>` +
      "<p>If you did not ask for this, ignore this email — your password will not change.</p>",
  };
}
