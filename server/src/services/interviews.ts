import { pool } from "../config/db";

/**
 * Student interviews (Phase 8) — read-only list of the candidate's
 * upcoming AI interviews. An interview row is created with status
 * 'scheduled' when its assessment's questions are pre-generated; it has
 * no calendar time (`scheduled_at` is usually null), so the UI shows
 * "start when ready" instead of inventing a date. Only the candidate's
 * own rows are ever returned.
 */

export interface StudentInterview {
  id: string;
  status: string;
  scheduled_at: string | null;
  created_at: string;
  assessment_id: string | null;
  assessment_status: string | null;
  job_id: string | null;
  job_title: string | null;
  company_name: string | null;
}

export async function listUpcomingInterviews(
  candidateId: string,
): Promise<StudentInterview[]> {
  const { rows } = await pool.query<StudentInterview>(
    `SELECT i.id, i.status, i.scheduled_at, i.created_at,
            i.assessment_id, a.status AS assessment_status,
            j.id AS job_id, j.title AS job_title, c.name AS company_name
       FROM interviews i
       LEFT JOIN assessments a ON a.id = i.assessment_id
       LEFT JOIN jobs j ON j.id = i.job_id
       LEFT JOIN companies c ON c.id = j.company_id
      WHERE i.candidate_id = $1 AND i.status = 'scheduled'
      ORDER BY i.scheduled_at ASC NULLS LAST, i.created_at DESC`,
    [candidateId],
  );
  return rows;
}
