-- 016_saved_jobs.sql — candidate-saved jobs (Phase 5 dashboard redesign).
-- Additive only: no existing table is altered. A candidate can save a job
-- once (UNIQUE candidate+job); deleting the candidate or the job removes
-- the save. Idempotent by convention (IF NOT EXISTS).
CREATE TABLE IF NOT EXISTS saved_jobs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    candidate_id UUID NOT NULL REFERENCES candidates (id) ON DELETE CASCADE,
    job_id       UUID NOT NULL REFERENCES jobs (id) ON DELETE CASCADE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (candidate_id, job_id)
);
CREATE INDEX IF NOT EXISTS idx_saved_jobs_candidate ON saved_jobs (candidate_id);
CREATE INDEX IF NOT EXISTS idx_saved_jobs_job ON saved_jobs (job_id);
