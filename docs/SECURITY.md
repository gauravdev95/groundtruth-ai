# GroundTruth AI — security audit

**Date:** 23 November 2026 (ultimate mission, Phase 19; re-audit Phase 11).
**Result: 24/24 checks PASS** (script
`~/workspace/groundtruth-all-steps/ult-security.py`, live local server).
Prior audit: 20/20 (Phases 7–11). Every finding below is classified
PASS / FAIL / BLOCKED / NOT TESTED; nothing is claimed without evidence.

## Verified PASS (live, 23 Nov 2026)

- **Candidate PII locked:** `GET /api/candidates` anon 401, student 403,
  recruiter 200; detail student 403 / recruiter 200; responses contain
  no `password_hash`. `POST /api/candidates` recruiter 403 (admin only).
- **Uploads locked:** anon 401; candidate-only + ownership (another
  candidate's id 403); 10/min; 10 MB; MIME allowlist PDF/JPG/PNG;
  wrong type 400; no file 400.
- **Rate limits:** login 5/min (5× 401 then 429); forgot-password 5/min;
  register/reset 10/min; uploads 10/min; contact 5/min.
- **CORS allowlist:** `FRONTEND_URL` + localhost:3000 + 127.0.0.1:3000
  (trust proxy 1). Evil origin gets no ACAO header; allowed origin does.
- **Injection:** SQLi probes in search/id params → 200/404, never 500
  (all queries parameterised; only static constants interpolated).
  Stored XSS payload is inert (API 200, React escapes on render).
- **Ownership:** other student cannot edit/delete a project (404);
  recruiter cannot post a job for another company (403); other-company
  recruiter cannot read applications (404); other student cannot read
  an application (404).
- **JWT:** HS256, required secret (server refuses to sign without one),
  1d expiry; tampered token 401; garbage token 401.
- **Password reset:** random 32-byte token, SHA-256 stored, 30-min
  expiry, single-use, no enumeration (unknown email gets the identical
  generic reply); invalid token 400; reuse 400.
- **Error handling:** malformed JSON → 400 (fixed this mission; was
  500); malformed UUIDs → 400/404; error bodies leak no stack traces.
  Postgres 22P02 → 400 "Invalid id format".
- **Headers:** helmet on (`X-Content-Type-Options: nosniff`, CSP);
  no `x-powered-by`.
- **Passwords:** bcrypt (salted; two hashes of the same password differ).
- **Secrets:** env-only, never in the repo, never logged (verified by
  grep + log review). Cloudinary/SMTP unconfigured → honest 503, not a
  silent failure.
- **Code execution:** local `unshare` sandbox (user+net+mount+pid
  namespaces), fail-closed, 30s timeout. Judge0 is NOT configured
  anywhere (grep: zero hits) — do not describe the Lab as Judge0-ready.
- **Queues:** BullMQ deduplication (this mission) — no duplicate jobs
  per entity; retries 3× exponential backoff 2s; graceful shutdown.
- **WebSocket:** one-command-at-a-time guard (load behaviour NOT TESTED).

## Defects fixed this mission

1. **Malformed JSON → 500** (`errorHandler` ignored body-parser 4xx).
   Fixed: honour numeric 4xx status; 5 unit tests added.
2. **Duplicate queue jobs** (no dedup key on enqueue). Fixed with
   BullMQ `deduplication` (see `docs/TESTING.md`).
3. **Candidate-create race → 500** (`getOrCreateCandidateForUser`
   check-then-insert, `23505 candidates_email_key`). Fixed with
   `INSERT ... ON CONFLICT DO NOTHING` + re-SELECT; race test added.

## Still open (user decisions / NOT TESTED)

- **JWT in localStorage** (XSS-sensitive by design) + **stateless
  logout** (token valid until 1d expiry, no denylist) — user decisions.
- **No error-monitoring service** (Sentry/Bugsnag/Datadog — zero hits);
  adding one is a new vendor dependency needing approval.
- **WebSocket one-command guard under load** — NOT TESTED.
- **Email delivery** — BLOCKED (no SMTP credentials, no delivery test;
  Render Free blocks outbound SMTP 25/465/587).
- **Monitoring events** store command + 500-char output excerpt (could
  hold a secret if a candidate pastes one into code — noted, not fixed).
- **Terminal monitoring / interview code** is DISPUTED (17 Nov 2026
  exclusion) — held, not approved, not presented as a feature.
