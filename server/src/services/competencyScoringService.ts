// ── Deterministic competency scoring service ──────────────────────────────
// Pure arithmetic only. No LLM decides any category, score or status here.
// The framework (roles, weights, categories, thresholds, practical minimum)
// is LOADED from server/src/config/competencyFramework.ts — nothing about
// the framework is hardcoded in this file. Historical results carry
// `frameworkVersion` + a snapshot of the settings used, so a framework
// version change can never rewrite an old result.
//
// Overall score:  S = C*0.50 + I*0.30 + E*0.20
//   C = coding (practical task) component, I = interview component,
//   E = evidence (portfolio/project) component. Component weights come from
//   the framework config, not from literals here.
//
// Honesty rules (same discipline as services/strength.ts):
//   - Missing source  -> the competency is "Incomplete" (score computed over
//     the sources that ARE present, renormalised, and flagged) — never a
//     silent zero for the missing source.
//   - No evidence at all -> "Not Assessed" (score null), never 0.
//   - Fewer distinct evidence items than the competency requires ->
//     "Insufficient Evidence" (score null), never fabricated.
//   - The same evidence item id supplied to both the coding and the
//     evidence source is counted ONCE (deduplicated, reported).
//   - Same inputs + same framework version -> byte-identical outputs.
//     No Date.now(), no randomness, no LLM in this module.

import {
  COMPETENCY_FRAMEWORK_V1,
  FRAMEWORK_VERSION,
} from "../config/competencyFramework";
import type {
  CompetencyFramework,
  ProficiencyCategory,
  ProficiencyCategoryId,
  RoleCompetency,
  RoleFramework,
} from "../config/competencyFramework";

export type CompetencyStatus =
  | "Assessed"
  | "Incomplete"
  | "Insufficient Evidence"
  | "Not Assessed";

export type ProfileStatus =
  | "Complete"
  | "Incomplete"
  | "Insufficient Evidence"
  | "Practical Threshold Not Met";

export type ConfidenceLevel = "high" | "medium" | "low";

export type EvidenceSource = "coding" | "interview" | "evidence";

export interface CompetencyEvidenceInput {
  competencyId: string;
  /** 0–100 from the practical/coding task. Null/undefined = source missing. */
  codingScore?: number | null;
  /** 0–100 from the interview. Null/undefined = source missing. */
  interviewScore?: number | null;
  /** 0–100 from portfolio/project evidence. Null/undefined = missing. */
  evidenceScore?: number | null;
  /** Evidence-item ids backing the coding score. */
  codingEvidenceIds?: string[];
  /** Evidence-item ids backing the evidence score. */
  evidenceIds?: string[];
  /**
   * Total distinct evidence items supplied for this competency. When ids
   * are also supplied, the unique-id count wins (ids are authoritative).
   */
  evidenceCount?: number;
}

export interface CompetencyProfileInput {
  roleId: string;
  /** Defaults to the current framework version. */
  frameworkVersion?: string;
  /** One entry per competency being assessed. Competencies absent from
   *  this list are reported "Not Assessed". Unknown ids throw. */
  competencies: CompetencyEvidenceInput[];
  /** Overrides the framework's practical minimum for this computation. */
  practicalMinimumCodingScore?: number;
}

export interface CompetencyScoreResult {
  competencyId: string;
  competencyName: string;
  weight: number;
  codingScore: number | null;
  interviewScore: number | null;
  evidenceScore: number | null;
  /** Weighted score, or null when Not Assessed / Insufficient Evidence. */
  score: number | null;
  category: ProficiencyCategoryId | null;
  categoryLabel: string | null;
  status: CompetencyStatus;
  /** Distinct evidence items counted (after de-duplication). */
  evidenceProvided: number;
  evidenceRequired: number;
  evidenceCoveragePercent: number;
  /** Ids that appeared in BOTH coding and evidence lists (counted once). */
  dedupedEvidenceIds: string[];
  sourcesPresent: EvidenceSource[];
  sourcesMissing: EvidenceSource[];
  practicalMinimumMet: boolean;
  notes: string[];
}

export interface ComponentScores {
  coding: number | null;
  interview: number | null;
  evidence: number | null;
}

export interface FrameworkSnapshot {
  version: string;
  categories: ProficiencyCategory[];
  componentWeights: { coding: number; interview: number; evidence: number };
  practicalMinimumCodingScore: number;
}

export interface CompetencyProfileResult {
  roleId: string;
  roleName: string;
  frameworkVersion: string;
  overallScore: number | null;
  overallCategory: ProficiencyCategoryId | null;
  overallCategoryLabel: string | null;
  status: ProfileStatus;
  componentScores: ComponentScores;
  competencies: CompetencyScoreResult[];
  /** % of the role's competencies with a computed score. */
  evidenceCoveragePercent: number;
  confidence: ConfidenceLevel;
  frameworkSnapshot: FrameworkSnapshot;
  notes: string[];
}

// ── Framework registry ────────────────────────────────────────────────────
// The current version is registered at load; validateFramework() runs on
// every registration, so a bad framework fails loudly at startup/test time
// instead of silently producing wrong scores.

const frameworks = new Map<string, CompetencyFramework>();

export function validateFramework(fw: CompetencyFramework): void {
  if (!fw || typeof fw.version !== "string" || fw.version.trim() === "") {
    throw new Error("competency framework: version must be a non-empty string");
  }
  if (!Array.isArray(fw.categories) || fw.categories.length === 0) {
    throw new Error(
      `competency framework ${fw.version}: at least one proficiency category is required`,
    );
  }
  // Categories must tile 0–100 contiguously with no gaps or overlaps.
  const sorted = [...fw.categories].sort((a, b) => a.min - b.min);
  if (sorted[0].min !== 0 || sorted[sorted.length - 1].max !== 100) {
    throw new Error(
      `competency framework ${fw.version}: categories must cover 0–100 exactly`,
    );
  }
  for (let i = 0; i < sorted.length; i++) {
    const c = sorted[i];
    if (c.min > c.max) {
      throw new Error(
        `competency framework ${fw.version}: category ${c.id} has min > max`,
      );
    }
    if (!c.description || c.description.trim() === "") {
      throw new Error(
        `competency framework ${fw.version}: category ${c.id} needs a description`,
      );
    }
    if (i > 0 && c.min !== sorted[i - 1].max + 1) {
      throw new Error(
        `competency framework ${fw.version}: categories ${sorted[i - 1].id} and ${c.id} do not tile contiguously (gap/overlap at ${sorted[i - 1].max}/${c.min})`,
      );
    }
  }
  const w = fw.componentWeights;
  if (!w) {
    throw new Error(`competency framework ${fw.version}: componentWeights missing`);
  }
  const wSum = w.coding + w.interview + w.evidence;
  if (Math.abs(wSum - 1) > 0.001 || w.coding < 0 || w.interview < 0 || w.evidence < 0) {
    throw new Error(
      `competency framework ${fw.version}: component weights must be non-negative and sum to 1 (got ${wSum})`,
    );
  }
  if (
    typeof fw.practicalMinimumCodingScore !== "number" ||
    fw.practicalMinimumCodingScore < 0 ||
    fw.practicalMinimumCodingScore > 100
  ) {
    throw new Error(
      `competency framework ${fw.version}: practicalMinimumCodingScore must be 0–100`,
    );
  }
  if (!Array.isArray(fw.roles) || fw.roles.length === 0) {
    throw new Error(`competency framework ${fw.version}: at least one role is required`);
  }
  const roleIds = new Set<string>();
  for (const role of fw.roles) {
    if (roleIds.has(role.roleId)) {
      throw new Error(
        `competency framework ${fw.version}: duplicate role id "${role.roleId}"`,
      );
    }
    roleIds.add(role.roleId);
    if (!Array.isArray(role.competencies) || role.competencies.length === 0) {
      throw new Error(
        `competency framework ${fw.version}: role "${role.roleId}" has no competencies`,
      );
    }
    // Role weights must sum to exactly 100% — fail loudly otherwise.
    const weightSum = role.competencies.reduce((s, c) => s + c.weight, 0);
    if (Math.abs(weightSum - 100) > 0.001) {
      throw new Error(
        `competency framework ${fw.version}: role "${role.roleId}" weights sum to ${weightSum}, not 100`,
      );
    }
    const compIds = new Set<string>();
    for (const comp of role.competencies) {
      if (compIds.has(comp.id)) {
        throw new Error(
          `competency framework ${fw.version}: role "${role.roleId}" has duplicate competency id "${comp.id}"`,
        );
      }
      compIds.add(comp.id);
      if (!(comp.weight > 0)) {
        throw new Error(
          `competency framework ${fw.version}: competency "${comp.id}" weight must be > 0`,
        );
      }
      if (!comp.skills || comp.skills.length === 0) {
        throw new Error(
          `competency framework ${fw.version}: competency "${comp.id}" needs at least one skill`,
        );
      }
      if (!comp.evidenceTypes || comp.evidenceTypes.length === 0) {
        throw new Error(
          `competency framework ${fw.version}: competency "${comp.id}" needs at least one evidence type`,
        );
      }
      if (!comp.codingTaskMapping || !comp.interviewQuestionMapping) {
        throw new Error(
          `competency framework ${fw.version}: competency "${comp.id}" needs coding-task and interview-question mappings`,
        );
      }
      for (const cat of fw.categories) {
        if (!comp.rubric || !comp.rubric[cat.id] || comp.rubric[cat.id].trim() === "") {
          throw new Error(
            `competency framework ${fw.version}: competency "${comp.id}" rubric is missing category ${cat.id}`,
          );
        }
      }
      if (!Number.isInteger(comp.minEvidence) || comp.minEvidence < 1) {
        throw new Error(
          `competency framework ${fw.version}: competency "${comp.id}" minEvidence must be an integer >= 1`,
        );
      }
    }
  }
}

export function registerFramework(fw: CompetencyFramework): void {
  validateFramework(fw);
  frameworks.set(fw.version, fw);
}

/** Load a framework by version. Throws (fail loudly) on unknown versions. */
export function getFramework(version: string = FRAMEWORK_VERSION): CompetencyFramework {
  const fw = frameworks.get(version);
  if (!fw) {
    throw new Error(
      `competency framework: unknown version "${version}" (known: ${[...frameworks.keys()].join(", ") || "none"})`,
    );
  }
  return fw;
}

export function listFrameworkVersions(): string[] {
  return [...frameworks.keys()].sort();
}

registerFramework(COMPETENCY_FRAMEWORK_V1);

// ── Pure helpers ──────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function assertScoreRange(value: number, label: string): void {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError(`competency scoring: ${label} must be a number 0–100 (got ${value})`);
  }
}

/** Category for a 0–100 score, using the framework's configured categories.
 *  Categories are stored with integer bounds (0–39, 40–59, …) but blended
 *  scores are fractional — 59.97 must land in L2, not in a gap. Ranges
 *  are therefore read half-open: [min, next.min), with the last category
 *  closed at 100. Integer scores map exactly as before (39→L1, 40→L2,
 *  59→L2, 60→L3, 79→L3, 80→L4, 100→L4). */
export function categoryForScore(
  score: number,
  framework: CompetencyFramework = getFramework(),
): ProficiencyCategory {
  assertScoreRange(score, "score");
  const sorted = [...framework.categories].sort((a, b) => a.min - b.min);
  const cat = sorted.find(
    (c, i) =>
      score >= c.min &&
      (i === sorted.length - 1 ? score <= c.max : score < sorted[i + 1].min),
  );
  if (!cat) {
    throw new Error(
      `competency framework ${framework.version}: no category covers score ${score}`,
    );
  }
  return cat;
}

function getRole(fw: CompetencyFramework, roleId: string): RoleFramework {
  const role = fw.roles.find((r) => r.roleId === roleId);
  if (!role) {
    throw new Error(
      `competency framework ${fw.version}: unknown role "${roleId}" (known: ${fw.roles.map((r) => r.roleId).join(", ")})`,
    );
  }
  return role;
}

/**
 * Weighted blend of the sources that are present. Weights are renormalised
 * over present sources only, so a missing source is never a silent zero —
 * the caller records which sources were missing and marks the result
 * "Incomplete". Returns null when no source is present.
 */
function blendSources(
  present: { source: EvidenceSource; score: number; weight: number }[],
): number | null {
  if (present.length === 0) return null;
  const totalWeight = present.reduce((s, p) => s + p.weight, 0);
  return round2(
    present.reduce((s, p) => s + p.score * (p.weight / totalWeight), 0),
  );
}

// ── Per-competency scoring ────────────────────────────────────────────────

function scoreCompetency(
  def: RoleCompetency,
  input: CompetencyEvidenceInput | undefined,
  fw: CompetencyFramework,
  practicalMinimum: number,
): CompetencyScoreResult {
  const base: Omit<
    CompetencyScoreResult,
    "score" | "category" | "categoryLabel" | "status" | "notes"
  > = {
    competencyId: def.id,
    competencyName: def.name,
    weight: def.weight,
    codingScore: null,
    interviewScore: null,
    evidenceScore: null,
    evidenceProvided: 0,
    evidenceRequired: def.minEvidence,
    evidenceCoveragePercent: 0,
    dedupedEvidenceIds: [],
    sourcesPresent: [],
    sourcesMissing: ["coding", "interview", "evidence"],
    practicalMinimumMet: true,
  };

  if (!input) {
    return {
      ...base,
      score: null,
      category: null,
      categoryLabel: null,
      status: "Not Assessed",
      notes: [`No evidence submitted for "${def.name}".`],
    };
  }

  const coding = input.codingScore ?? null;
  const interview = input.interviewScore ?? null;
  const evidence = input.evidenceScore ?? null;
  if (coding !== null) assertScoreRange(coding, `codingScore for ${def.id}`);
  if (interview !== null) assertScoreRange(interview, `interviewScore for ${def.id}`);
  if (evidence !== null) assertScoreRange(evidence, `evidenceScore for ${def.id}`);

  // Evidence de-duplication: an id in BOTH the coding and evidence lists
  // is one piece of evidence, counted once. Ids are authoritative when
  // supplied; otherwise the caller-supplied count is used as-is.
  const codingIds = [...new Set(input.codingEvidenceIds ?? [])];
  const evidenceIds = [...new Set(input.evidenceIds ?? [])];
  const deduped = codingIds.filter((id) => evidenceIds.includes(id)).sort();
  const hasIds = codingIds.length > 0 || evidenceIds.length > 0;
  const evidenceProvided = hasIds
    ? new Set([...codingIds, ...evidenceIds]).size
    : (input.evidenceCount ?? 0);
  if (!Number.isInteger(evidenceProvided) || evidenceProvided < 0) {
    throw new RangeError(
      `competency scoring: evidenceCount for ${def.id} must be a non-negative integer`,
    );
  }

  const sourcesPresent: EvidenceSource[] = [];
  if (coding !== null) sourcesPresent.push("coding");
  if (interview !== null) sourcesPresent.push("interview");
  if (evidence !== null) sourcesPresent.push("evidence");
  const sourcesMissing: EvidenceSource[] = (["coding", "interview", "evidence"] as EvidenceSource[]).filter(
    (s) => !sourcesPresent.includes(s),
  );

  const coverage = Math.min(100, round2((evidenceProvided / def.minEvidence) * 100));
  const notes: string[] = [];
  if (deduped.length > 0) {
    notes.push(
      `${deduped.length} evidence item(s) appeared in both coding and evidence sources and were counted once: ${deduped.join(", ")}.`,
    );
  }

  const practicalMinimumMet = coding === null || coding >= practicalMinimum;
  if (coding !== null && coding < practicalMinimum) {
    notes.push(
      `Coding score ${coding} is below the practical minimum ${practicalMinimum}.`,
    );
  }

  // No source at all -> Not Assessed. Never a zero.
  if (sourcesPresent.length === 0) {
    return {
      ...base,
      codingScore: coding,
      interviewScore: interview,
      evidenceScore: evidence,
      evidenceProvided,
      evidenceCoveragePercent: coverage,
      dedupedEvidenceIds: deduped,
      sourcesPresent,
      sourcesMissing,
      practicalMinimumMet,
      score: null,
      category: null,
      categoryLabel: null,
      status: "Not Assessed",
      notes: [...notes, `No scored source submitted for "${def.name}".`],
    };
  }

  // Fewer distinct evidence items than required -> Insufficient Evidence.
  // The score is NOT computed from thin evidence.
  if (evidenceProvided < def.minEvidence) {
    return {
      ...base,
      codingScore: coding,
      interviewScore: interview,
      evidenceScore: evidence,
      evidenceProvided,
      evidenceCoveragePercent: coverage,
      dedupedEvidenceIds: deduped,
      sourcesPresent,
      sourcesMissing,
      practicalMinimumMet,
      score: null,
      category: null,
      categoryLabel: null,
      status: "Insufficient Evidence",
      notes: [
        ...notes,
        `"${def.name}" needs at least ${def.minEvidence} distinct evidence items; only ${evidenceProvided} supplied.`,
      ],
    };
  }

  const w = fw.componentWeights;
  const score = blendSources([
    ...(coding !== null ? [{ source: "coding" as const, score: coding, weight: w.coding }] : []),
    ...(interview !== null
      ? [{ source: "interview" as const, score: interview, weight: w.interview }]
      : []),
    ...(evidence !== null ? [{ source: "evidence" as const, score: evidence, weight: w.evidence }] : []),
  ]);
  // blendSources returns non-null here (sourcesPresent is non-empty).
  const category = categoryForScore(score as number, fw);
  const status: CompetencyStatus =
    sourcesMissing.length === 0 ? "Assessed" : "Incomplete";
  if (status === "Incomplete") {
    notes.push(
      `Partial evidence: missing ${sourcesMissing.join(", ")} source(s); score is computed over the present source(s) only.`,
    );
  }
  return {
    ...base,
    codingScore: coding,
    interviewScore: interview,
    evidenceScore: evidence,
    evidenceProvided,
    evidenceCoveragePercent: coverage,
    dedupedEvidenceIds: deduped,
    sourcesPresent,
    sourcesMissing,
    practicalMinimumMet,
    score,
    category: category.id,
    categoryLabel: category.label,
    status,
    notes,
  };
}

// ── Whole-profile scoring ─────────────────────────────────────────────────

export function computeCompetencyProfile(
  input: CompetencyProfileInput,
): CompetencyProfileResult {
  const fw = getFramework(input.frameworkVersion ?? FRAMEWORK_VERSION);
  const role = getRole(fw, input.roleId);
  const practicalMinimum =
    input.practicalMinimumCodingScore ?? fw.practicalMinimumCodingScore;
  if (
    typeof practicalMinimum !== "number" ||
    practicalMinimum < 0 ||
    practicalMinimum > 100
  ) {
    throw new RangeError(
      `competency scoring: practicalMinimumCodingScore must be 0–100 (got ${practicalMinimum})`,
    );
  }

  // Unknown competency ids are a caller bug — fail loudly, never ignore.
  const knownIds = new Set(role.competencies.map((c) => c.id));
  for (const entry of input.competencies) {
    if (!knownIds.has(entry.competencyId)) {
      throw new Error(
        `competency scoring: unknown competency "${entry.competencyId}" for role "${input.roleId}"`,
      );
    }
  }
  // Duplicate entries for one competency would double-count it — refuse.
  const seen = new Set<string>();
  for (const entry of input.competencies) {
    if (seen.has(entry.competencyId)) {
      throw new Error(
        `competency scoring: duplicate entry for competency "${entry.competencyId}"`,
      );
    }
    seen.add(entry.competencyId);
  }
  const byId = new Map(input.competencies.map((e) => [e.competencyId, e]));

  const competencies = role.competencies.map((def) =>
    scoreCompetency(def, byId.get(def.id), fw, practicalMinimum),
  );

  // Component scores: weight-averaged over competencies that produced a
  // score (score !== null). A competency that is Not Assessed or has
  // Insufficient Evidence contributes NOTHING — never a silent zero and
  // never a fabricated input value.
  const componentScores: ComponentScores = { coding: null, interview: null, evidence: null };
  for (const key of ["coding", "interview", "evidence"] as const) {
    const field = `${key}Score` as "codingScore" | "interviewScore" | "evidenceScore";
    let weightSum = 0;
    let weighted = 0;
    for (const c of competencies) {
      if (c.score === null) continue;
      const v = c[field];
      if (v !== null) {
        weightSum += c.weight;
        weighted += v * c.weight;
      }
    }
    componentScores[key] = weightSum > 0 ? round2(weighted / weightSum) : null;
  }

  // Overall S = C*0.50 + I*0.30 + E*0.20 over the components present,
  // renormalised when a component is entirely absent (flagged Incomplete).
  const w = fw.componentWeights;
  const overallScore = blendSources([
    ...(componentScores.coding !== null
      ? [{ source: "coding" as const, score: componentScores.coding, weight: w.coding }]
      : []),
    ...(componentScores.interview !== null
      ? [{ source: "interview" as const, score: componentScores.interview, weight: w.interview }]
      : []),
    ...(componentScores.evidence !== null
      ? [{ source: "evidence" as const, score: componentScores.evidence, weight: w.evidence }]
      : []),
  ]);

  const assessedCount = competencies.filter((c) => c.score !== null).length;
  const evidenceCoveragePercent = round2((assessedCount / competencies.length) * 100);

  // Overall status, in precedence order.
  let status: ProfileStatus;
  const notes: string[] = [];
  if (competencies.some((c) => c.status === "Insufficient Evidence")) {
    status = "Insufficient Evidence";
    notes.push("At least one competency has insufficient evidence.");
  } else if (competencies.some((c) => c.status === "Not Assessed")) {
    status = "Incomplete";
    notes.push("At least one competency was not assessed.");
  } else if (competencies.some((c) => c.status === "Incomplete")) {
    status = "Incomplete";
    notes.push("At least one competency is missing a scoring source.");
  } else {
    status = "Complete";
  }
  if (overallScore === null) {
    notes.push("No overall score: no competency produced a score.");
  }

  // Practical-task safeguard: coding below the minimum blocks L3/L4.
  let overallCategory: ProficiencyCategory | null =
    overallScore !== null ? categoryForScore(overallScore, fw) : null;
  const codingBelowMinimum =
    componentScores.coding !== null && componentScores.coding < practicalMinimum;
  if (codingBelowMinimum && overallCategory) {
    const l2 = fw.categories.find((c) => c.id === "L2");
    if (l2 && overallCategory.min > l2.max) {
      overallCategory = l2;
    }
    status = "Practical Threshold Not Met";
    notes.push(
      `Coding component ${componentScores.coding} is below the practical minimum ${practicalMinimum}; Job Ready / Strong are blocked.`,
    );
  }

  // Confidence: high only for a fully-assessed, complete profile.
  let confidence: ConfidenceLevel;
  if (status === "Complete" && evidenceCoveragePercent === 100) confidence = "high";
  else if (evidenceCoveragePercent >= 60 && status !== "Insufficient Evidence") confidence = "medium";
  else confidence = "low";

  return {
    roleId: role.roleId,
    roleName: role.roleName,
    frameworkVersion: fw.version,
    overallScore,
    overallCategory: overallCategory ? overallCategory.id : null,
    overallCategoryLabel: overallCategory ? overallCategory.label : null,
    status,
    componentScores,
    competencies,
    evidenceCoveragePercent,
    confidence,
    frameworkSnapshot: {
      version: fw.version,
      categories: fw.categories,
      componentWeights: { ...fw.componentWeights },
      practicalMinimumCodingScore: practicalMinimum,
    },
    notes,
  };
}
