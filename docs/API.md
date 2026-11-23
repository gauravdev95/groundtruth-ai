# GroundTruth AI — API reference

**Date:** 23 November 2026 (ultimate mission, Phase 19).
**Base:** `http://127.0.0.1:4000` locally;
`https://groundtruth-ai-server.onrender.com` in production.
**Auth:** `Authorization: Bearer <JWT>` (HS256, 1d expiry). Roles stored
as `candidate` / `recruiter` (register accepts `student` / `recruiter`).
**Errors:** `{ "error": "<message>" }` — no stack traces, no internals.
**Validation:** Zod bodies; malformed UUIDs → 400/404 (never 500);
malformed JSON → 400. **77 route handlers across 12 routers.**
Verified end-to-end 23 Nov 2026: API flow 69/69, integrated E2E 28/28.

## Health

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/health` | — | `{status, dependencies:{postgres, redis}}`; 200 ok, 503 degraded. Pings DB + Redis (2s timeout). |

## Auth — `/api/auth`

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/register` | — | `{email, password, full_name, role, company_name?}` (company required for recruiters). 201 + token. Duplicate email 409; weak password 400. |
| POST | `/login` | — | 200 + token. Wrong credentials 401 (same message either way). Rate-limited 5/min/IP. |
| GET | `/me` | Yes | Current user. No token 401. |
| POST | `/logout` | Yes | Stateless JWT — client discards the token; no server-side revocation. |
| POST | `/forgot-password` | — | Always the same generic 200 (never reveals existence). Issues a 30-min token (SHA-256 stored, single-use). In dev only, also returns `resetUrl`. When SMTP is configured, emails the link. Rate-limited 5/min. |
| POST | `/reset-password` | — | `{token, new_password}`. Invalid/expired/used token 400. |

## Jobs — `/api/jobs`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/` | — | List/search/filter/pagination (`?search=&page=&limit=`). 200. |
| GET | `/:id` | — | Detail. Bad id 404. |
| POST | `/` | Recruiter | `{company_id, title, description, location, employment_type, ...}`. 201. Enqueues job re-embedding. Student 403; other-company 403. |
| POST | `/:id/apply` | Candidate | `{cover_letter?}`. 201. Duplicate apply 409. |
| GET | `/:id/applications` | Recruiter (own company) | Other company 404. |

## Applications — `/api/applications`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/mine` | Candidate | Own applications. |
| GET | `/:id` | Owner side | Student (own) or recruiter (own company). Others 404. |
| PATCH | `/:id/status` | Recruiter (own company) | `{status}`. Invalid status 400; student 403. Status change notifies the student. |

## Candidates — `/api/candidates`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/` | Recruiter/Admin | Anon 401, student 403. No `password_hash` in responses. |
| GET | `/:id` | Recruiter | Student 403. |
| POST | `/` | Admin only | Recruiter 403. |

## Student — `/api/student`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/profile` | Candidate | Own profile (creates candidate row on first call). |
| PUT | `/profile` | Candidate | Headline/location/summary/degree/branch/graduation year/skills/target roles. Enqueues candidate re-embedding (deduped). |
| POST | `/onboarding/choice` | Candidate | `manual_entry` etc. |
| POST | `/profile/complete` | Candidate | Marks profile complete (requires basic + 1 project). |
| PUT | `/profile/github` | Candidate | `{github_username}`. |
| GET | `/dashboard` | Candidate | Real counts (profile %, applications, matches, open roles). |
| POST | `/resume` | Candidate | Resume metadata. |
| GET | `/resume/:id/file` | Candidate | Resume file. |

## Recruiter — `/api/recruiter`

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/profile` | Recruiter | Own profile + company. |
| PUT | `/profile` | Recruiter | Company/job-title updates. |
| GET | `/dashboard` | Recruiter | Own-company stats. |
| GET | `/analytics` | Recruiter | Own-company analytics. |
| GET | `/applications` | Recruiter | Own-company applications only. |

## Uploads — `/api/uploads`

| Method | Path | Auth | Notes |
|---|---|---|---|
| POST | `/` | Candidate | Multipart `file` + `kind` (`resume`/`certificate`/`evidence-report`). 10 MB, PDF/JPG/PNG only, 10/min. Own candidate only (other id 403). Stores in Cloudinary, returns 202 + `job_id` (resume parsing enqueued). Cloudinary unconfigured → 503. |

## Assessments — `/api/assessments`

34 handlers: profile analyze/strength/recommendations/verified,
demo project, project select/analyze (+ GitHub URL), assessment CRUD,
challenge generate, consent, start, files, events, monitoring,
execution session/status/run/test (local `unshare` sandbox — Judge0 is
NOT configured), submit, evaluate (weights 30/20/20/15/15), evaluation,
monitoring report, interview generate/answer/report (interview code
exists but the AI Interview + report feature is DISPUTED — excluded by
Gaurav's 17 Nov 2026 decision; do not present as approved), verified
skills. GitHub-based assessment returns 409 (no GitHub OAuth yet).

## Messages / Notifications / Contact

| Method | Path | Auth | Notes |
|---|---|---|---|
| GET | `/api/messages/threads` | Yes | Own threads. |
| GET | `/api/messages/threads/:applicationId` | Participant | Other side 403/404. |
| POST | `/api/messages/threads/:applicationId/messages` | Participant | `{body}` 1–5000 chars. 201. |
| GET | `/api/notifications` | Yes | Own notifications. |
| GET | `/api/notifications/unread-count` | Yes | — |
| PATCH | `/api/notifications/:id/read` | Yes (own) | 200. |
| POST | `/api/notifications/mark-all-read` | Yes | 200. |
| POST | `/api/contact` | — | `{name, email, message, source?}`. 201, stored in `contact_messages`. No email sent. Rate-limited 5/min. |

## ai-service (FastAPI, :8000)

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | 200. |
| POST | `/embed` | Compute-only embedding for text. Without `OPENAI_API_KEY` returns a labelled local-hash DEV-ONLY vector (no semantic meaning). |
| POST | `/match` | `{candidate_id, job_id}` → score. Missing side → honest 503 naming the side. Malformed UUIDs → 422. |
