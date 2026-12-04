/** Shared stat card for the student and recruiter dashboards and the
 *  recruiter analytics page — one definition, same markup everywhere. */
export function StatCard({
  num,
  label,
  sub,
}: {
  num: string;
  label: string;
  sub: string;
}) {
  return (
    <div className="st-panel st-stat">
      <span className="st-stat-num">{num}</span>
      <span className="st-stat-label">{label}</span>
      <span className="st-stat-sub">{sub}</span>
    </div>
  );
}
