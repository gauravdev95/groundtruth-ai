import type { ReactNode } from "react";
import { Pencil, X } from "lucide-react";

/** Shared titled panel section with an optional Edit toggle — used by the
 *  student and recruiter profile pages (edit mode) and the recruiter
 *  evidence page (view-only: no `onEdit`, so no button renders). */
export function Section({
  title,
  desc,
  icon,
  onEdit,
  editing = false,
  children,
  editForm,
}: {
  title: string;
  desc?: string;
  icon: ReactNode;
  onEdit?: () => void;
  editing?: boolean;
  children: ReactNode;
  editForm?: ReactNode;
}) {
  return (
    <section className="st-panel" aria-label={title}>
      <div className="st-panel-head">
        <div>
          <h2>{title}</h2>
          {desc ? <p className="st-panel-desc">{desc}</p> : null}
        </div>
        <span style={{ display: "flex", gap: 8, alignItems: "flex-start" }}>
          <span className="st-panel-icon" aria-hidden="true">
            {icon}
          </span>
          {onEdit ? (
            <button
              type="button"
              className="st-icon-btn"
              onClick={onEdit}
              aria-label={`Edit ${title}`}
            >
              {editing ? <X size={15} aria-hidden="true" /> : <Pencil size={15} aria-hidden="true" />}
              {editing ? "Close" : "Edit"}
            </button>
          ) : null}
        </span>
      </div>
      {editing && editForm ? editForm : children}
    </section>
  );
}
