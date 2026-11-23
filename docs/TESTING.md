# GroundTruth AI — testing report

**Date:** 23 November 2026 (ultimate mission, Phases 0–19).
**Rule:** every result below was re-run against the actual current repo
this mission. Nothing is carried forward on trust from the prior report.
LOCAL PASS is never a PRODUCTION PASS.

## Suites (all local, 23 Nov 2026)

| Suite | Result | Command / script |
|---|---|---|
| Server unit + DB tests | **111 pass / 0 fail / 1 skipped** (112 total) | `cd server && npm test` (tsx --test). Skip: live-GitHub test, needs `GITHUB_LIVE=1`. |
| ai-service pytest | **10/10** | `cd ai-service && .venv/bin/python -m pytest tests -q` (1 pre-existing Starlette deprecation warning). |
| E2E assessment | **62/62** | `BASE_URL=http://127.0.0.1:4000 node server/scripts/e2e-assessment.mjs` (Lab + tests + evaluation 76.7 + interview 7 questions). |
| API flow | **69/69** | `~/workspace/groundtruth-all-steps/ult-api-journey.py` (auth, profiles, jobs, apply, pipeline, messaging, notifications, RBAC, contact, bad ids, assessment, CORS, rate limit). |
| Integrated E2E | **28/28** | `~/workspace/groundtruth-all-steps/ult-e2e-full.py` (student → recruiter → status → notify → both message; isolation; duplicates; persistence; queue → /match; AI + upload failure handling). |
| Security | **24/24** | `~/workspace/groundtruth-all-steps/ult-security.py`. |
| Browser (headless Chrome) | **11/11** | `~/workspace/groundtruth-all-steps/ult-browser-test.mjs` (real mouse-click login, dashboards, protected routes, no console errors). |
| GitHub verification | **8/8** | `~/workspace/groundtruth-all-steps/ult-github-test.py` (live unauthenticated GitHub API). |
| Responsive | **111/116, then 5/5 on re-test** | `~/workspace/groundtruth-all-steps/ult-responsive.mjs` (8 public pages × 10 widths + 11 auth pages × 3 widths). The 5 failures were a harness timing artifact (CDP viewport-override lag), re-verified PASS. |
| Migrations | Fresh 46 tables / 130 indexes; legacy 67 / 230; idempotent | `~/workspace/groundtruth-all-steps/ult-p1-migrate.sh`. |
| Backup / restore | Exact match, twice | `pg_dump -Fc` → `pg_restore` into a scratch DB; all counts identical (see `docs/POSTGRES_MIGRATION_PLAN.md` §2). |
| Performance | See `docs/RUNBOOK.md` § performance | `/tmp/ult-perf.py` (median API latency 2ms; 20 parallel jobs 38ms, all 200). |

## New tests added this mission

- `server/tests/errorHandler.test.ts` (5): malformed JSON 400, 413
  passthrough, 22P02 → 400, ApiError passthrough, unknown → 500 generic.
- `server/tests/email.test.ts` (3): unconfigured → 503 fail-closed,
  reset-mail rendering.
- `server/tests/queues-dedup.test.ts` (6, live Redis): same entity
  twice → same job; different entities → different jobs.
- `server/tests/student-race.test.ts` (1, live DB): 5 concurrent
  `getOrCreateCandidateForUser` → same id, exactly 1 row.

## NOT TESTED / BLOCKED (never claimed)

- **Production smoke tests** — need an authorised deployment.
- **Docker image builds** — no Docker in this VM; verify on Render or a
  Docker-enabled machine (Dockerfiles reviewed only).
- **Email delivery** — needs SMTP credentials + Gaurav's approval to
  send to his own address (and Render Free blocks outbound SMTP).
- **Real AI calls** — need `OPENAI_API_KEY` / `AI_API_KEY` from Gaurav.
  Local AI results are mock (server) / local-hash dev-only (ai-service).
- **Judge0** — not configured anywhere; Lab execution verified only via
  the local `unshare` sandbox.
- **WebSocket guard under load** — not tested.
- **Load beyond 20 concurrent requests** — not tested (local data tiny).

## How to run locally

```bash
# Services (local launchers live outside the repo):
#   ~/workspace/groundtruth-all-steps/launchers/gt-start-{server,aiservice,client}.sh
# Server: Postgres (pgserver socket + socat :5432, DB gt_p2_api),
# Redis :6379, AI_MOCK=true, fresh JWT secret per launch.
cd server && npm test
cd ../ai-service && .venv/bin/python -m pytest tests -q
BASE_URL=http://127.0.0.1:4000 node server/scripts/e2e-assessment.mjs
```
