import { pool } from "../config/db";

/**
 * Application-ownership gate, shared by every recruiter read of a
 * candidate's evidence (verified profile, competency profile, interview
 * report, monitoring report): true when the recruiter owns a company
 * whose job the candidate applied to. Admins bypass it at the call site
 * (each caller checks `isAdmin` first) — this helper only answers the
 * ownership question, it never grants access by itself.
 */
export async function recruiterOwnsApplication(
  candidateId: string,
  recruiterUserId: string,
): Promise<boolean> {
  const res = await pool.query(
    `SELECT 1 FROM applications a
       JOIN jobs j ON j.id = a.job_id
       JOIN companies c ON c.id = j.company_id
      WHERE a.candidate_id = $1 AND c.created_by = $2 LIMIT 1`,
    [candidateId, recruiterUserId],
  );
  return res.rows.length > 0;
}
