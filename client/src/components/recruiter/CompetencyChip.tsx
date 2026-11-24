"use client";

// Phase F — compact competency chip for recruiter list views (applications
// list, pipeline cards, dashboard). Shows the candidate's latest computed
// competency profile at a glance.
//
// Provisional vs verified (classification rule
// `provisional-vs-verified-v1`): the `category` prop is the VERIFIED
// category only — the server returns null for it unless every mandatory
// condition held (all sources complete, minimum evidence per
// competency, practical coding minimum met, interview fully evaluated).
// So:
//   - category present  -> a verified result: "64 · L3 Job Ready"
//     (green), titled "Verified Competency Category".
//   - score present, category null -> PROVISIONAL only: "Provisional 64
//     · Assessment Incomplete" (amber). The number may be shown, but
//     no band is ever presented as verified.
//   - both null -> "Not assessed" (grey) — never a category or a score
//     that does not exist.
// Only the L1–L4 categories from the competency framework are ever
// shown; no other label (e.g. "Verified Expert") is used anywhere.

export const COMPETENCY_CATEGORY_LABELS: Record<string, string> = {
  L1: "Foundation",
  L2: "Developing",
  L3: "Job Ready",
  L4: "Strong",
};

export function competencyCategoryLabel(category: string | null): string | null {
  if (!category) return null;
  return COMPETENCY_CATEGORY_LABELS[category] ?? category;
}

/** Display label for a stored profile status. Stored "Incomplete"
 *  renders as "Assessment Incomplete"; see profileStatusLabel in
 *  server/src/services/competencyScoringService.ts (single definition
 *  server-side — this mirrors it for list rows that only carry the
 *  stored status string). */
export function competencyStatusLabel(status: string | null): string | null {
  if (!status) return null;
  if (status === "Incomplete") return "Assessment Incomplete";
  return status;
}

export function CompetencyChip({
  overallScore,
  category,
  status,
  statusLabel,
  provisionalNote,
}: {
  /** Provisional overall score (renormalised blend). May be shown when
   *  useful, but must never imply verification. */
  overallScore: number | null;
  /** VERIFIED category only (null unless verified). Never pass a
   *  provisional band here. */
  category: string | null;
  /** Stored profile status. */
  status: string | null;
  /** Display label for `status` when the caller has it (e.g. from the
   *  stored profile's statusLabel); derived from `status` otherwise. */
  statusLabel?: string | null;
  /** Interview coverage note for a provisional score, e.g.
   *  "provisional — 6 of 7 questions scored". */
  provisionalNote?: string | null;
}) {
  if (overallScore === null && category === null) {
    return <span className="st-chip st-chip-grey">Not assessed</span>;
  }
  const displayStatus = statusLabel ?? competencyStatusLabel(status);
  if (category) {
    const label = competencyCategoryLabel(category);
    return (
      <span
        className="st-chip st-chip-green"
        title={`Verified Competency Category${status ? ` · ${status}` : ""}`}
      >
        {overallScore !== null ? `${Math.round(overallScore)} · ` : ""}
        {`${category}${label ? ` ${label}` : ""}`}
      </span>
    );
  }
  // Provisional: a number, a status, and — when known — the coverage
  // that makes it provisional. Never a band presented as verified.
  return (
    <span
      className="st-chip st-chip-amber"
      title={
        provisionalNote
          ? `Provisional score — ${provisionalNote}${displayStatus ? ` · ${displayStatus}` : ""}`
          : `Provisional score — not a verified result${displayStatus ? ` · ${displayStatus}` : ""}`
      }
    >
      {overallScore !== null ? `Provisional ${Math.round(overallScore)}` : "Provisional"}
      {displayStatus ? ` · ${displayStatus}` : ""}
    </span>
  );
}
