"use client";

// Phase F — compact competency chip for recruiter list views (applications
// list, pipeline cards, dashboard). Shows the candidate's latest computed
// competency profile at a glance: overall score + proficiency category.
// A candidate with no computed profile shows "Not assessed" — never a
// category or a score that does not exist. Only the L1–L4 categories from
// the competency framework are ever shown; no other label (e.g. "Verified
// Expert") is used anywhere.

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

export function CompetencyChip({
  overallScore,
  category,
  status,
}: {
  overallScore: number | null;
  category: string | null;
  status: string | null;
}) {
  if (overallScore === null && category === null) {
    return <span className="st-chip st-chip-grey">Not assessed</span>;
  }
  const label = competencyCategoryLabel(category);
  const chipClass =
    status === "Practical Threshold Not Met"
      ? "st-chip st-chip-amber"
      : status === "Complete"
        ? "st-chip st-chip-green"
        : "st-chip st-chip-amber";
  return (
    <span
      className={chipClass}
      title={
        status
          ? `Competency profile: ${status}${status !== "Complete" ? " — provisional, not a final result" : ""}`
          : "Competency profile"
      }
    >
      {overallScore !== null ? `${Math.round(overallScore)} · ` : ""}
      {category ? `${category}${label ? ` ${label}` : ""}` : "No category yet"}
      {status && status !== "Complete" ? ` · ${status}` : ""}
    </span>
  );
}
