import { pool } from "../config/db";
import { ApiError } from "../middleware/errorHandler";

/**
 * Saved jobs — a candidate's own bookmarks. Only reads/writes the
 * candidate's own rows; the job must exist or the call is a 404.
 * Saving twice is idempotent (returns the existing row).
 */

export interface SavedJobRow {
  job_id: string;
  job_title: string;
  company_name: string | null;
  job_location: string | null;
  employment_type: string;
  salary_min: number | null;
  salary_max: number | null;
  created_at: string;
}

export async function listSavedJobs(
  candidateId: string,
): Promise<SavedJobRow[]> {
  const { rows } = await pool.query<SavedJobRow>(
    `SELECT sj.job_id, j.title AS job_title, c.name AS company_name,
            j.location AS job_location, j.employment_type,
            j.salary_min, j.salary_max, sj.created_at
       FROM saved_jobs sj
       JOIN jobs j ON j.id = sj.job_id
       LEFT JOIN companies c ON c.id = j.company_id
      WHERE sj.candidate_id = $1
      ORDER BY sj.created_at DESC`,
    [candidateId],
  );
  return rows;
}

export async function saveJob(
  candidateId: string,
  jobId: string,
): Promise<SavedJobRow> {
  const job = await pool.query<{ id: string }>(
    "SELECT id FROM jobs WHERE id = $1",
    [jobId],
  );
  if (job.rows.length === 0) throw new ApiError(404, "Job not found");
  await pool.query(
    `INSERT INTO saved_jobs (candidate_id, job_id) VALUES ($1, $2)
     ON CONFLICT (candidate_id, job_id) DO NOTHING`,
    [candidateId, jobId],
  );
  const { rows } = await pool.query<SavedJobRow>(
    `SELECT sj.job_id, j.title AS job_title, c.name AS company_name,
            j.location AS job_location, j.employment_type,
            j.salary_min, j.salary_max, sj.created_at
       FROM saved_jobs sj
       JOIN jobs j ON j.id = sj.job_id
       LEFT JOIN companies c ON c.id = j.company_id
      WHERE sj.candidate_id = $1 AND sj.job_id = $2`,
    [candidateId, jobId],
  );
  if (rows.length === 0) throw new ApiError(500, "Could not save this job");
  return rows[0];
}

export async function unsaveJob(
  candidateId: string,
  jobId: string,
): Promise<void> {
  const { rowCount } = await pool.query(
    "DELETE FROM saved_jobs WHERE candidate_id = $1 AND job_id = $2",
    [candidateId, jobId],
  );
  if (rowCount === 0) throw new ApiError(404, "That job is not saved");
}
