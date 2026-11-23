# Ground Truth AI

**Hire on proof, not promises.**

Ground Truth AI is an AI-verified talent marketplace. Candidate skills are backed
by real evidence — GitHub activity, coding-platform performance, certificates,
and code-grounded interviews — and candidates are matched to jobs two-way on
dense vector embeddings.

> **Status, 23 November 2026 — LOCAL COMPLETE, PRODUCTION PENDING
> (ultimate completion mission, Phases 0–19).**
> The full product is implemented and verified locally: real JWT auth, student
> + recruiter flows, jobs/applications/pipeline, messaging, notifications,
> assessments with a sandboxed code-execution Lab, AI matching (FastAPI
> ai-service), mobile-responsive landing, and a security audit with fixes.
> Local test evidence (all re-run 23 Nov 2026): server suite 111 pass /
> 0 fail / 1 skipped, ai-service pytest 10 pass, E2E journey 62 pass /
> 0 fail, API flow 69/69, security checks 24/24, integrated E2E 28/28,
> responsive 111/116 (5 mobile landing checks re-verified PASS after a
> harness timing fix), backup/restore rehearsed twice with exact-match
> counts. Fixes landed in this mission: BullMQ duplicate-job prevention,
> a concurrent profile-save race (500), malformed-JSON 500s, and an SMTP
> email integration (code only — delivery NOT tested).
> **Nothing here is deployed yet.** The production deployment is a separate,
> gated step — see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) for the
> checklist and the four open production blockers (Redis, `/api/jobs` 500,
> client API env var, ai-service not deployed). Local verification proves
> the code works locally only; it does not prove the production
> configuration. Honest scope notes: AI matching locally uses a
> local-hash DEV-ONLY embedding model (no real OpenAI calls without
> `OPENAI_API_KEY`); code execution is verified only via the local
> `unshare` sandbox (Judge0 is not configured anywhere); Docker image
> builds are NOT TESTED (no Docker in this environment); email delivery
> is BLOCKED pending credentials + a delivery test (and Render Free
> blocks outbound SMTP).
>
> Earlier phase docs: [`docs/PHASE_ZERO.md`](docs/PHASE_ZERO.md) (scaffolding),
> [`docs/FINAL_AUDIT.md`](docs/FINAL_AUDIT.md) (18 Nov audit + 23 Nov updates),
> [`docs/MIGRATION_GUIDE.md`](docs/MIGRATION_GUIDE.md),
> [`docs/POSTGRES_MIGRATION_PLAN.md`](docs/POSTGRES_MIGRATION_PLAN.md)
> (**Postgres free tier expires 15 Dec 2026 — critical**),
> [`docs/ENVIRONMENT.md`](docs/ENVIRONMENT.md) (env-var reference),
> [`docs/API.md`](docs/API.md), [`docs/DATABASE.md`](docs/DATABASE.md),
> [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/TESTING.md`](docs/TESTING.md),
> [`docs/RUNBOOK.md`](docs/RUNBOOK.md).

## Architecture

```
                         ┌──────────────────────┐
                         │  client (Next.js)    │  :3000
                         │  landing + jobs list │
                         │  + dashboards        │
                         └──────────┬───────────┘
                                    │ REST /api/*
                         ┌──────────▼───────────┐
                         │  server (Node/   │  :4000
                         │  Express + TS)       │
                         │  routes · queues     │
                         │  (BullMQ workers     │
                         │   co-located)        │
                         └──┬───────┬───────┬───┘
                            │       │       │
              ┌─────────────▼┐ ┌────▼────┐ ┌▼──────────────┐
              │ PostgreSQL   │ │ Redis / │ │ ai-service    │ :8000
              │ + pgvector   │ │ BullMQ  │ │ (Python /     │
              │ :5432        │ │ :6379   │ │  FastAPI)     │
              └──────────────┘ └─────────┘ └───────┬───────┘
                                                   │ uploads
                                            ┌──────▼──────┐
                                            │ Cloudinary  │
                                            │ groundtruth │
                                            │ /resumes    │
                                            │ /certificat-│
                                            │ es /evidenc-│
                                            │ e-reports   │
                                            └─────────────┘
```

## Services

| Service     | Tech                      | Port | Path           |
| ----------- | ------------------------- | ---- | -------------- |
| client      | Next.js 14, React 18, TS  | 3000 | `client/`      |
| server  | Node.js 20, Express, TS   | 4000 | `server/`  |
| ai-service  | Python 3.12, FastAPI      | 8000 | `ai-service/`  |
| postgres    | PostgreSQL 16 + pgvector  | 5432 | `infra/postgres/` |
| redis       | Redis 7 (BullMQ queues)   | 6379 | —              |
| Cloudinary  | Object storage (SaaS)     | —    | folders under `groundtruth/` |

## Quick start

### With Docker (recommended)

```bash
cp .env.example .env        # fill in CLOUDINARY_* (and OPENAI_API_KEY if you have one)
docker compose up --build
# client → http://localhost:3000
# api    → http://localhost:4000/health
# ai     → http://localhost:8000/health
```

### Host dev (postgres + redis still via compose)

```bash
docker compose up postgres redis -d
cp .env.example .env
npm install
# terminal 1 — ai-service
cd ai-service && python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt && uvicorn app.main:app --reload --port 8000
# terminal 2 — server
npm run dev --workspace=server
# terminal 3 — client
npm run dev --workspace=client
```

## Environment setup

All variables are documented in [`.env.example`](.env.example). Each service
also ships its own `.env.example` (`client/`, `server/`, `ai-service/`).
Never commit a real `.env`. Cloudinary credentials come from the Cloudinary
console; `OPENAI_API_KEY` is optional — without it, ai-service uses
a deterministic local-hash dev embedding (`model="local-hash-dev-only"`),
which is **not** suitable for production matching. `JWT_SECRET` is
**required** — the server refuses to sign tokens without one
(generate with `openssl rand -hex 32`).
The production deployment checklist, including every variable that must be
set on Render, lives in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## What is done (locally verified, 23 Nov 2026)

- ✅ Real JWT auth (bcrypt 12 rounds, reset tokens hashed + single-use +
  30-min expiry), role-based access (candidate / recruiter / admin),
  ownership checks on jobs, applications, profiles, resumes and messages.
- ✅ Student onboarding + profile + dashboard, recruiter dashboard +
  pipeline + analytics, job posting (own company only), applications,
  messaging, notifications, contact form.
- ✅ Assessment system: profile strength, repo analysis, code challenge
  with sandboxed execution (unshare namespaces, allowlisted commands,
  fail-closed), hidden tests, evaluation, interview, verified profile.
- ✅ AI matching: FastAPI ai-service (`/embed`, `/match`, `/parse-resume`,
  `/analyze-repo`) wired to Express with timeout + retry; pgvector 1536-dim
  embeddings; mock LLM provider when no key is set (honestly labelled).
- ✅ Demo accounts: idempotent seed script (`npm run seed:demo`,
  passwords from env only) — **not** run against production.
- ✅ Mobile responsive: landing + all app pages, 0 horizontal overflow at
  320/360/375/390/414/768/1280 (verified in headless Chrome).
- ✅ Security audit (23 Nov): fixed public candidate PII endpoints, public
  upload endpoint, missing auth rate limits, wide-open CORS, unbounded
  WS commands. See `docs/FINAL_AUDIT.md` for the per-item findings.
- ✅ Migrations `000`–`009` verified on fresh AND legacy-schema databases,
  idempotent re-runs. See `docs/MIGRATION_GUIDE.md`.
- ✅ CI (typecheck, pytest, compose + SQL validation).

## What is NOT done yet (needs Gaurav's decision / action)

- **No production deployment.** The live Render deployment is unhealthy
  (`/health` 503 Redis unreachable, `/api/jobs` 500, client built without
  `NEXT_PUBLIC_API_URL`). Deployment happens only after his explicit
  approval — see `docs/DEPLOYMENT.md`.
- **PostgreSQL free tier expires 15 Dec 2026 (critical).** See
  `docs/POSTGRES_MIGRATION_PLAN.md` — backup by 8 Dec, cutover by 12 Dec,
  decision (Render Starter upgrade vs new provider) by 30 Nov.
- **Demo accounts are not seeded in production** — needs his approval +
  passwords he supplies.
- **No mail sender** — forgot-password reset links go nowhere in
  production (dev returns the link for testing only).
- **AI keys not set in production** — no `AI_API_KEY` / `AI_MODEL` on the
  server, no `OPENAI_API_KEY` on ai-service, no `GITHUB_API_TOKEN`;
  the app runs on the labelled mock provider / local-hash embeddings
  until he pastes them in the Render dashboard.
- **AI Interview + report and git/GitHub-connect are excluded** by his
  17 Nov 2026 decision; the 18 Nov assessment-interview code is held as
  disputed, not approved. The Anima-design homepage is not published
  (awaits his verdict).
- Open security notes (user decisions): JWT lives in localStorage
  (XSS-sensitive by design), logout is stateless (no token denylist),
  WS terminal monitoring stores a 500-char command-output excerpt.
