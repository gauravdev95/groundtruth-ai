/**
 * Latest competency profile per candidate, as a lateral join on the
 * `applications a` alias. Shared by services/applications.ts and
 * services/recruiter.ts (both select the same comp.* columns from it —
 * the extra assessment_id/computed_at columns are simply not selected
 * by the dashboard query). Keep the CASE/COALESCE derivation identical
 * to rowToStoredProfile() in services/competencyProfile.ts.
 *
 * Lives in its own module because applications.ts and recruiter.ts
 * import each other (recruiter profile helpers) — a fragment defined in
 * either one would create a circular import.
 */
export const LATEST_COMPETENCY_SQL = `LEFT JOIN LATERAL (
    SELECT cr.overall_score,
           CASE WHEN cr.status = 'Complete'
                     AND COALESCE((cr.result->'profile'->'interviewCoverage'->>'complete')::boolean, true)
                THEN cr.overall_category ELSE NULL END AS overall_category,
           cr.status,
           COALESCE(cr.result->'profile'->>'provisionalCategory', cr.overall_category) AS provisional_category,
           COALESCE(cr.result->'profile'->>'classificationRuleVersion', 'pre-provisional-vs-verified (overallCategory was provisional)') AS classification_rule_version,
           cr.result->'profile'->'interviewCoverage'->>'provisionalNote' AS provisional_note,
           cr.assessment_id, cr.computed_at
    FROM competency_results cr
    WHERE cr.candidate_id = a.candidate_id
    ORDER BY cr.computed_at DESC LIMIT 1
  ) comp ON true`;
