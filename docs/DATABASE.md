# GroundTruth AI — database schema overview

**Date:** 23 November 2026 (ultimate mission, Phase 19).
**Engine:** PostgreSQL 16 + pgvector 0.8.7. **Fresh DB: 46 tables,
130 indexes. Legacy (migrated old Alembic schema): 67 tables,
230 indexes.** Embedding dimension **1536** (`text-embedding-3-small`).
Migrations: `infra/postgres/000_preflight.sql` (639 lines, 29
information_schema guards) + `001_init.sql` through
`009_step5_github_url.sql` (1,609 lines total), applied by
`server/src/scripts/migrate.ts` (`npm run migrate`). Idempotent
re-runs verified. Rollback = pre-migration backup restore only (no DOWN
migrations, by design). Full migration guide: `docs/MIGRATION_GUIDE.md`;
persistence plan: `docs/POSTGRES_MIGRATION_PLAN.md`.

## Core tables

| Table | Purpose |
|---|---|
| `users` | Accounts. `role` is **text** (`candidate` / `recruiter` / `admin`); register accepts `student` → stored `candidate`. `password_hash` bcrypt. |
| `companies` | Recruiter companies (`created_by` → users). |
| `candidates` | Student profiles (one per user: partial unique index on `user_id`; unique `email`). Headline/location/summary/degree/branch/graduation year/target roles. |
| `candidate_skills` / `skills` | Skills with source + confidence. |
| `candidate_projects` | Exactly **one project per candidate** (2nd → 409). |
| `candidate_coding_profiles` | Coding-platform profiles (LeetCode/CodeChef etc.). |
| `certificates` | Certificates. `candidate_id` indexed by `idx_certificates_candidate` (migration 001 statement 15). |
| `resumes` / `evidence_reports` | Cloudinary-backed files (`cloudinary_url`, `public_id`). |
| `jobs` / `job_skills` | Recruiter jobs + skills. `idx_jobs_status` serves the list query (0.1ms). |
| `applications` | Student → job. Unique (candidate, job) — duplicate apply 409. Status pipeline (`reviewing` etc.). |
| `messages` | Per-application threads (`application_id`). |
| `notifications` | `application_status`, `assessment`, `interview`, `message` (+ defined-but-unwired `job_match`). |
| `embeddings` | pgvector `vector(1536)` rows per candidate/job (`owner_type`, `owner_id`). Upserted by re-embedding workers. |
| `assessments` / `assessment_*` | Assessment runs, challenges, files, events, monitoring, evaluations, interviews. |
| `password_reset_tokens` | SHA-256 hashed tokens, 30-min expiry, single-use. |
| `contact_messages` | Public contact / demo-request form submissions. |
| `verification_results` / `matches` | GitHub verification evidence + match rows. |

## Key invariants (verified 23 Nov 2026)

- FKs: 62 (fresh) / 88 (legacy). All queries parameterised ($1, $2…).
- `users.role` is text on both schemas (legacy Alembic used a different type — the preflight normalises it).
- Profile completeness requires headline + location + summary + degree +
  branch + graduation year + target role + skills (basic) + 1 project.
- Degree/branch/target-role are lowercase enum slugs (`btech`, `cse`,
  `backend`).
- No production data is ever deleted by migrations; never
  DROP/TRUNCATE/RESET production tables.

## Verification queries (run read-only)

```sql
SELECT count(*) FROM information_schema.tables WHERE table_schema='public'; -- 46
SELECT count(*) FROM pg_indexes WHERE schemaname='public';                  -- 130
SELECT count(*) FROM users; SELECT count(*) FROM jobs;
SELECT count(*) FROM applications; SELECT count(*) FROM embeddings;
SELECT extname, extversion FROM pg_extension ORDER BY 1; -- plpgsql, vector 0.8.7
SELECT vector_dims(embedding) FROM embeddings LIMIT 1;   -- 1536
SELECT data_type FROM information_schema.columns
  WHERE table_name='users' AND column_name='role';        -- text
SELECT count(*) FROM pg_indexes
  WHERE indexname='idx_certificates_candidate';           -- 1
```
