"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Bookmark, Briefcase, Search } from "lucide-react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { StudentPageHead, StudentShell } from "@/components/student/StudentShell";
import {
  fetchSavedJobs,
  unsaveJob,
  type SavedJob,
} from "@/lib/student";
import { employmentTypeLabel, formatSalaryRange } from "@/lib/api";

function SavedJobsContent() {
  const [jobs, setJobs] = useState<SavedJob[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<string | null>(null);

  useEffect(() => {
    fetchSavedJobs()
      .then(setJobs)
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not load saved jobs."),
      )
      .finally(() => setLoading(false));
  }, []);

  async function remove(jobId: string) {
    setRemoving(jobId);
    try {
      await unsaveJob(jobId);
      setJobs((prev) => (prev ?? []).filter((j) => j.job_id !== jobId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove this job.");
    } finally {
      setRemoving(null);
    }
  }

  return (
    <>
      <StudentPageHead
        eyebrow="Saved jobs"
        title={
          <>
            Roles you <span className="blue">saved for later.</span>
          </>
        }
        sub="Jobs you bookmarked from your recommendations. Saving is only a bookmark — it never applies for you."
      />

      {loading ? (
        <div className="st-loading" role="status" aria-label="Loading">
          <span className="st-spinner" aria-hidden="true" />
          <p>Loading saved jobs…</p>
        </div>
      ) : error ? (
        <div className="st-empty" role="alert">
          <h2>Couldn&apos;t load saved jobs</h2>
          <p>{error}</p>
          <button
            type="button"
            className="st-btn st-btn-blue"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      ) : (jobs ?? []).length === 0 ? (
        <div className="st-empty">
          <span className="st-empty-icon" aria-hidden="true">
            <Bookmark size={22} />
          </span>
          <h2>No saved jobs yet</h2>
          <p>
            Save a role from your recommendations and it shows up here until
            you remove it or apply.
          </p>
          <Link href="/student/dashboard#recommended" className="st-btn st-btn-blue st-btn-sm">
            <Search size={15} aria-hidden="true" /> See recommendations
          </Link>
        </div>
      ) : (
        <div className="gt-job-grid">
          {(jobs ?? []).map((j) => {
            const salary = formatSalaryRange({
              salary_min: j.salary_min,
              salary_max: j.salary_max,
              salary_currency: "INR",
            });
            return (
              <article key={j.job_id} className="gt-job-card" aria-label={j.job_title}>
                <div className="gt-job-head">
                  <span className="gt-company-mark" aria-hidden="true">
                    {(j.company_name ?? "?").trim().charAt(0).toUpperCase()}
                  </span>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <h3>
                      <Link href={`/jobs/${j.job_id}`}>{j.job_title}</Link>
                    </h3>
                    <p className="gt-job-meta">
                      {j.company_name ?? "Unknown company"}
                      {j.job_location ? ` · ${j.job_location}` : ""}
                    </p>
                  </div>
                </div>
                <div className="gt-job-tags">
                  <span className="st-chip">{employmentTypeLabel(j.employment_type)}</span>
                  <span className="st-chip">{salary ?? "Salary not listed"}</span>
                </div>
                <p className="st-panel-desc">
                  Saved {new Date(j.created_at).toLocaleDateString()}
                </p>
                <div className="gt-job-actions">
                  <Link href={`/jobs/${j.job_id}`} className="st-btn st-btn-blue st-btn-sm">
                    View Details
                  </Link>
                  <button
                    type="button"
                    className="st-btn st-btn-outline st-btn-sm"
                    disabled={removing === j.job_id}
                    onClick={() => remove(j.job_id)}
                  >
                    <Briefcase size={15} aria-hidden="true" /> Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}

export default function SavedJobsPage() {
  return (
    <RequireAuth roles={["candidate"]}>
      <StudentShell>
        <SavedJobsContent />
      </StudentShell>
    </RequireAuth>
  );
}
