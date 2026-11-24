# Email — providers, Render setup, and testing

Last updated: 24 Nov 2026. Status: Resend provider implemented locally;
**no real email has been sent yet** (live delivery test is a user step).

## Current state

The server sends exactly one kind of email today: the password-reset link
from `POST /api/auth/forgot-password` (`server/src/routes/auth.ts` via
`server/src/services/email.ts`: `sendMail()` + `resetPasswordMail()`).
The contact form (`server/src/routes/contact.ts`) stores the message in the
database and sends **no** email. There are no job alerts, assessment, or
interview notification emails yet.

When no provider is configured, forgot-password still returns its generic
200 (never revealing whether the account exists) and simply sends nothing;
in development only, the reset link is returned in the response. A send
failure is logged server-side only and the generic reply is still returned.

## Providers

`EMAIL_PROVIDER` selects the provider. Default is `smtp`, so existing
behaviour is unchanged wherever SMTP already works.

| | `smtp` (default) | `resend` (production on Render Free) |
|---|---|---|
| Transport | Nodemailer over SMTP | Resend HTTPS Email API (`POST https://api.resend.com/emails`, port 443) |
| Env vars | `SMTP_HOST`, `SMTP_PORT` (default 587), `SMTP_SECURE` (default `false`), `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM` | `RESEND_API_KEY`, `EMAIL_FROM` (shared with SMTP) |
| Works on Render Free? | **No** — Render Free blocks outbound SMTP on ports 25, 465, 587 (Render docs: "Deploy for Free"; port 25 is blocked for all services). The connection times out. | **Yes** — pure HTTPS, no SMTP ports involved. |
| Cost | Depends on the SMTP provider | **$0** — Resend Free: 3,000 emails/month, 100/day, 3 domains, 30-day retention (resend.com/pricing, checked 24 Nov 2026). Pro is $20/month for 50,000. |
| Code | `server/src/services/email.ts` (`getTransporter()`) | Same file (`sendViaResend()`), same `sendMail()` interface — no caller changes. |

### Why Resend (recommendation)

Safest and lowest-cost for this deployment: $0, permanent free tier,
no code change beyond the provider switch, and it sidesteps the Render
Free SMTP block entirely. The two alternatives, verified 24 Nov 2026:

1. **SMTP on an alternative port (e.g. SendGrid port 2525).** Render
   blocks only 25/465/587, so port 2525 is technically open, and SendGrid
   documents 2525 as a STARTTLS fallback. But SendGrid's free sending is
   a **60-day trial** (100/day), after which sending stops unless you pay
   (Essentials from $19.95/month). It is not a durable $0 path, and it
   keeps the app dependent on a port Render could block later. Not
   recommended.
2. **Upgrade the Render server to a paid instance for SMTP.** Cheapest
   paid web-service instance is **Starter, $7/month** (0.5 CPU / 512 MB,
   render.com/pricing). That unblocks ports 465/587 and the existing SMTP
   code works unchanged with any SMTP provider. Cost is $84/year, forever,
   for a feature that currently sends one email type. Only worth it if
   the project later needs SMTP for another reason. Not recommended now.

### The one Resend catch: domain verification

Resend only delivers to **any** recipient from an address on a domain
verified in your Resend account. Without a verified domain, the test
sender `onboarding@resend.dev` works — but **only to the email address
that owns the Resend account**; any other recipient gets
`403 — You can only send testing emails to your own email address`
(Resend docs, "403 Error Using resend.dev Domain").

Consequence for GroundTruth: password-reset emails to real users need a
verified sending domain. Until then, Resend is test-only (owner's inbox).
There is no code workaround — this is a Resend account rule.

## Render configuration (user step — server service only)

Service: `groundtruth-ai-server`
(`https://dashboard.render.com/web/srv-dbursl61egvs73ehejtg/env`).

1. Create a Resend account at resend.com and an API key
   (Dashboard → API Keys → Create API Key; permission "Sending access").
   Copy the key once — it is shown only once. **Never paste it in chat.**
2. In the Render dashboard, open the server service → **Environment** →
   **Add Environment Variable**, and add exactly:
   - `EMAIL_PROVIDER` = `resend`
   - `RESEND_API_KEY` = `<the key from step 1>`
   - `EMAIL_FROM` = the verified-domain sender, e.g.
     `GroundTruth <noreply@<your-domain>>` — or, for the first test only,
     `GroundTruth <onboarding@resend.dev>` (see "Controlled test" below).
   Leave the `SMTP_*` variables unset (or leave them as they are — they
   are ignored while `EMAIL_PROVIDER=resend`).
3. Save. Render redeploys the server automatically. Confirm the deploy is
   live, then check the server logs for `[email]` lines on the first send.

No changes are needed on the client service or the ai-service.

## Domain verification (needed for delivery to real users)

1. In the Resend dashboard: **Domains → Add Domain**, enter the domain
   you own (a subdomain such as `mail.<your-domain>` is recommended —
   it isolates sending reputation from the root domain).
2. Resend shows three DNS records to publish at your DNS host:
   - **SPF** (TXT record) — authorises Resend to send for the domain.
   - **DKIM** (TXT record) — cryptographic signature for the domain.
   - **DMARC** (TXT record) — policy for failed authentication; not
     strictly required to verify, but add it afterwards for deliverability.
3. Publish the records, then wait for Resend to show the domain as
   **Verified** (usually minutes; DNS propagation can take longer).
4. Set `EMAIL_FROM` on Render to an address on the verified domain, e.g.
   `GroundTruth <noreply@mail.<your-domain>>`, and redeploy.
5. If the domain is a subdomain, add it in Resend as its own entry —
   each subdomain is verified separately.

If you do not own a domain yet, that is a separate purchase (typically
~$10/year from any registrar) — the only cost in this setup.

## Controlled test-email procedure (user step)

Do this in order; stop at the first failure and check the server logs
for the `[email] Resend send failed: ...` line, which names the cause
(invalid key 401 / domain not verified 403 / rate limit 429).

1. **Test mode (no domain needed).** Set `EMAIL_FROM` to
   `GroundTruth <onboarding@resend.dev>` and `EMAIL_PROVIDER=resend`
   with a real `RESEND_API_KEY`. From the **live client**, submit
   forgot-password for the **Resend account owner's own email address**.
   Expected: the reset email arrives in that inbox within a minute.
   Sending the same test to any other address must fail with 403 in the
   server logs — that failure proves the restriction is real, not a bug.
2. **Verify the domain** (section above) and switch `EMAIL_FROM` to the
   verified-domain address.
3. **Real-user test.** Submit forgot-password for a second, non-owner
   address you control (e.g. Gaurav's own Gmail). Expected: the reset
   email arrives; the link opens the reset-password page and works.
4. **Widen.** Only after steps 1–3 pass is email considered working.
   Check the Resend dashboard (Emails page) for delivery status.

## Failure modes (what the logs say)

| Symptom | Cause | Fix |
|---|---|---|
| `[email] Resend send failed: Resend API key invalid (401)` | Wrong / revoked / deleted key | Create a new key in Resend, update `RESEND_API_KEY` on Render. |
| `... domain not verified, or test sender restricted to the account owner (403)` | `EMAIL_FROM` is on an unverified domain, or `onboarding@resend.dev` used for a non-owner recipient | Verify the domain (section above) or send only to the account owner. |
| `... rate limit reached (429)` | Over 100/day (Free) or 10 requests/second | Wait; check the Resend dashboard quota. |
| `... network error or timeout` | Resend unreachable (15 s timeout) | Retry; the caller keeps the generic reply, so the user can retry. |
| No email, no log line | Provider not configured (`emailConfigured()` false) | Check `EMAIL_PROVIDER` / `RESEND_API_KEY` / `EMAIL_FROM` are all set on Render. |

## Rollback

- Set `EMAIL_PROVIDER=smtp` (or unset it) on Render and redeploy: the
  app goes back to the untouched SMTP path. Note SMTP cannot deliver
  from Render Free, so this is a rollback to "no email", not to working
  email — the real fix for a Resend outage is a new key or domain fix.
- To disable email entirely, unset `RESEND_API_KEY`: forgot-password
  keeps its generic reply and sends nothing (fail-closed 503 in the mail
  service, swallowed by the route).

## Tests (local, no real send)

- `server/tests/email-resend.test.ts` — Resend request shape, 200 success,
  401/403/429/network error mapping (fetch stubbed, fake key).
- `server/tests/email-resend-unconfigured.test.ts` — Resend selected but
  no key → `emailConfigured()` false, `sendMail()` 503.
- `server/tests/email-smtp-stub.test.ts` — SMTP path against a minimal
  in-process stub SMTP server: real Nodemailer transport delivers the
  reset mail (MAIL FROM / RCPT TO / DATA verified).
- `server/tests/email.test.ts` — pre-existing SMTP fail-closed tests.

Live delivery (a real Resend send to a real inbox) is **NOT TESTED** —
it needs a real key and the user's approval to send to his own address.
See "Controlled test-email procedure" above.
