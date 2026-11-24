import test from "node:test";
import assert from "node:assert/strict";

// Phase F — recruiter dashboard competency surfaces: the applications
// list carries each candidate's latest computed competency profile
// (score / category / status, null when nothing was computed), and the
// verified evidence payload carries the full assessment history with
// each assessment's interview id and stored competency profile.
// Service-level tests against DATABASE_URL when a Postgres is reachable,
// SKIPPING (not failing) when there is none — the existing DB-test
// convention (see tests/auth.db.test.ts). Migrations 000–012 must have
// been applied first (npm run migrate).

import { pool } from "../src/config/db";
import { ApiError } from "../src/middleware/errorHandler";
import { listRecruiterApplications } from "../src/services/applications";
import {
  buildVerifiedProfile,
  getCandidateEvidenceForRecruiter,
  recruiterMayViewCandidate,
} from "../src/services/verified";

const RUN = Date.now();
let seedCounter = 0;

async function dbAvailable(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}

async function skipIfNoDb(t: { skip: (msg: string) => void }): Promise<boolean> {
  if (!(await dbAvailable())) {
    t.skip("no Postgres reachable at DATABASE_URL");
    return true;
  }
  return false;
}

interface Seed {
  recruiterUserId: string;
  strangerUserId: string;
  candidateId: string;
  assessedCandidateId: string;
  assessmentId: string;
  interviewId: string;
}

// Minimal stored-profile result JSONB — the shape compute writes
// (see competencyProfile.ts rowToStoredProfile): result.profile carries
// the role/category/component data, result.* the lists and formula.
// NOTE: this fixture deliberately omits the provisional-vs-verified
// fields (verifiedCategory, provisionalCategory, ...), so it exercises
// the legacy-row path: a stored Complete row keeps its column category
// as the verified category; a non-Complete old row would get none.
const PROFILE_RESULT = {
  roleResolvedFrom: "default",
  strengths: ["Clear API design"],
  improvementAreas: ["Add tests for edge cases"],
  evidenceReferences: [],
  formulaVersion: "1",
  formula: "S = C*0.50 + I*0.30 + E*0.20",
  sources: { evaluation: null, interview: null, evidenceItems: 0 },
  profile: {
    roleName: "Backend Developer",
    overallCategoryLabel: "L3 · Job Ready",
    componentScores: { coding: 70, interview: 72, evidence: 60 },
    competencies: [],
    evidenceCoveragePercent: 100,
    confidence: "high",
    frameworkSnapshot: {
      version: "v1.0.0",
      categories: [],
      componentWeights: { coding: 0.5, interview: 0.3, evidence: 0.2 },
      practicalMinimumCodingScore: 40,
    },
    notes: [],
  },
};

async function seed(): Promise<Seed> {
  const seedTag = `${RUN}-${seedCounter++}`;
  const recruiter = await pool.query(
    `INSERT INTO users (email, full_name, role, password_hash)
     VALUES ($1, $2, 'recruiter', 'test-hash') RETURNING id`,
    [`phasef-rec-${seedTag}@example.com`, `Phase F Recruiter`],
  );
  const recruiterUserId = recruiter.rows[0].id as string;
  const stranger = await pool.query(
    `INSERT INTO users (email, full_name, role, password_hash)
     VALUES ($1, $2, 'recruiter', 'test-hash') RETURNING id`,
    [`phasef-stranger-${seedTag}@example.com`, `Phase F Stranger`],
  );
  const strangerUserId = stranger.rows[0].id as string;
  const company = await pool.query(
    `INSERT INTO companies (name, created_by) VALUES ($1, $2) RETURNING id`,
    [`Phase F Corp`, recruiterUserId],
  );
  const job = await pool.query(
    `INSERT INTO jobs (company_id, title, description) VALUES ($1, $2, $3) RETURNING id`,
    [company.rows[0].id, "Backend Engineer (Fresher)", "Python backend role."],
  );
  const jobId = job.rows[0].id as string;

  async function seedCandidate(tag: string): Promise<string> {
    const user = await pool.query(
      `INSERT INTO users (email, full_name, role, password_hash)
       VALUES ($1, $2, 'candidate', 'test-hash') RETURNING id`,
      [`phasef-${tag}-${seedTag}@example.com`, `Phase F ${tag}`],
    );
    const cand = await pool.query(
      `INSERT INTO candidates (user_id, full_name, email, target_roles)
       VALUES ($1, $2, $3, $4) RETURNING id`,
      [user.rows[0].id, `Phase F ${tag}`, `phasef-${tag}-${seedTag}@example.com`, ["Backend Developer"]],
    );
    return cand.rows[0].id as string;
  }

  const candidateId = await seedCandidate("plain");
  const assessedCandidateId = await seedCandidate("assessed");
  for (const cid of [candidateId, assessedCandidateId]) {
    await pool.query(
      `INSERT INTO applications (candidate_id, job_id, status) VALUES ($1, $2, 'applied')`,
      [cid, jobId],
    );
  }
  const assessment = await pool.query(
    `INSERT INTO assessments (candidate_id, status, submitted_at)
     VALUES ($1, 'completed', now()) RETURNING id`,
    [assessedCandidateId],
  );
  const assessmentId = assessment.rows[0].id as string;
  const interview = await pool.query(
    `INSERT INTO interviews (candidate_id, assessment_id, interview_type, status, score)
     VALUES ($1, $2, 'assessment', 'completed', 72) RETURNING id`,
    [assessedCandidateId, assessmentId],
  );
  const interviewId = interview.rows[0].id as string;
  await pool.query(
    `INSERT INTO competency_results
       (candidate_id, role_id, framework_version, overall_score, overall_category,
        status, component_scores, result, assessment_id, interview_id)
     VALUES ($1, 'backend-developer', 'v1.0.0', 68, 'L3', 'Complete',
        '{"coding":70,"interview":72,"evidence":60}'::jsonb, $2::jsonb, $3, $4)`,
    [assessedCandidateId, JSON.stringify(PROFILE_RESULT), assessmentId, interviewId],
  );
  return {
    recruiterUserId,
    strangerUserId,
    candidateId,
    assessedCandidateId,
    assessmentId,
    interviewId,
  };
}

test("recruiter applications list carries the latest competency profile (or null)", async (t) => {
  if (await skipIfNoDb(t)) return;
  const s = await seed();
  const rows = await listRecruiterApplications(s.recruiterUserId);
  const assessed = rows.find((r) => r.candidate_id === s.assessedCandidateId);
  assert.ok(assessed, "assessed candidate's application is listed");
  assert.equal(assessed.competency_overall_score, 68);
  assert.equal(assessed.competency_category, "L3");
  assert.equal(assessed.competency_status, "Complete");
  assert.equal(assessed.competency_assessment_id, s.assessmentId);
  const plain = rows.find((r) => r.candidate_id === s.candidateId);
  assert.ok(plain, "plain candidate's application is listed");
  assert.equal(plain.competency_overall_score, null);
  assert.equal(plain.competency_category, null);
  assert.equal(plain.competency_status, null);
});

test("verified profile carries assessment history with interview id + competency profile", async (t) => {
  if (await skipIfNoDb(t)) return;
  const s = await seed();
  const profile = await buildVerifiedProfile(s.assessedCandidateId);
  assert.equal(profile.assessments.length, 1);
  const entry = profile.assessments[0];
  assert.equal(entry.id, s.assessmentId);
  assert.equal(entry.status, "completed");
  assert.equal(entry.interviewId, s.interviewId);
  assert.equal(entry.interviewScore, 72);
  assert.ok(entry.competencyProfile, "stored competency profile is attached");
  assert.equal(entry.competencyProfile?.overallScore, 68);
  assert.equal(entry.competencyProfile?.overallCategory, "L3");
  assert.equal(entry.competencyProfile?.status, "Complete");
  // Legacy row (pre-provisional-vs-verified): the stored Complete row
  // keeps its column category as verified, and the same band is the
  // provisional one; the rule version says so.
  assert.equal(entry.competencyProfile?.verifiedCategory, "L3");
  assert.equal(entry.competencyProfile?.provisionalCategory, "L3");
  assert.equal(entry.competencyProfile?.provisionalScore, 68);
  assert.equal(
    entry.competencyProfile?.classificationRuleVersion,
    "pre-provisional-vs-verified (overallCategory was provisional)",
  );
  // latestAssessment is derived from the same history row.
  assert.equal(profile.latestAssessment?.id, s.assessmentId);
  assert.equal(profile.competencyProfile?.overallScore, 68);

  const plain = await buildVerifiedProfile(s.candidateId);
  assert.deepEqual(plain.assessments, []);
  assert.equal(plain.latestAssessment, null);
  assert.equal(plain.competencyProfile, null);
});

test("recruiter evidence gate: owner allowed, stranger rejected (403)", async (t) => {
  if (await skipIfNoDb(t)) return;
  const s = await seed();
  assert.equal(
    await recruiterMayViewCandidate(s.recruiterUserId, s.assessedCandidateId),
    true,
  );
  assert.equal(
    await recruiterMayViewCandidate(s.strangerUserId, s.assessedCandidateId),
    false,
  );
  const allowed = await getCandidateEvidenceForRecruiter({
    recruiterUserId: s.recruiterUserId,
    candidateId: s.assessedCandidateId,
  });
  assert.equal(allowed.candidateId, s.assessedCandidateId);
  assert.equal(allowed.assessments.length, 1);
  await assert.rejects(
    getCandidateEvidenceForRecruiter({
      recruiterUserId: s.strangerUserId,
      candidateId: s.assessedCandidateId,
    }),
    (err: unknown) => err instanceof ApiError && err.status === 403,
  );
});
