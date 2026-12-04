import { companySizeLabel, type Company } from "@/lib/recruiter";

/** The six company-profile rows (name / website / industry / size /
 *  location / about), shared by the recruiter dashboard and the recruiter
 *  profile page. */
export function CompanyDetails({ company }: { company: Company }) {
  return (
    <div className="st-kv">
      <div className="st-kv-row">
        <span>Company</span>
        <strong>{company.name}</strong>
      </div>
      <div className="st-kv-row">
        <span>Website</span>
        <strong>
          {company.website ? (
            <a href={company.website} target="_blank" rel="noopener noreferrer">
              {company.website.replace(/^https?:\/\//, "")}
            </a>
          ) : (
            "—"
          )}
        </strong>
      </div>
      <div className="st-kv-row">
        <span>Industry</span>
        <strong>{company.industry ?? "—"}</strong>
      </div>
      <div className="st-kv-row">
        <span>Size</span>
        <strong>{companySizeLabel(company.size)}</strong>
      </div>
      <div className="st-kv-row">
        <span>Location</span>
        <strong>{company.location ?? "—"}</strong>
      </div>
      <div className="st-kv-row">
        <span>About</span>
        <strong>{company.description ?? "—"}</strong>
      </div>
    </div>
  );
}
