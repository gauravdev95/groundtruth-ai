"use client";

import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { StudentPageHead, StudentShell } from "@/components/student/StudentShell";
import { CareerInsights } from "@/components/student/CareerInsights";
import { fetchDashboard, type DashboardData } from "@/lib/student";

function InsightsContent() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboard()
      .then(setData)
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Could not load career insights.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <StudentPageHead
        eyebrow="Career insights"
        title={
          <>
            What to fix <span className="blue">next.</span>
          </>
        }
        sub="What to fix next, from your real profile analysis — highest impact first. Nothing here is guessed."
      />

      {loading ? (
        <div className="st-loading" role="status" aria-label="Loading">
          <span className="st-spinner" aria-hidden="true" />
          <p>Loading your insights…</p>
        </div>
      ) : error || !data ? (
        <div className="st-empty" role="alert">
          <h2>Couldn&apos;t load career insights</h2>
          <p>{error ?? "Something went wrong."}</p>
          <button
            type="button"
            className="st-btn st-btn-blue"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      ) : (
        <CareerInsights
          profile={data.profile}
          openJobs={data.open_jobs}
          section="insights"
        />
      )}
    </>
  );
}

export default function InsightsPage() {
  return (
    <RequireAuth roles={["candidate"]}>
      <StudentShell>
        <InsightsContent />
      </StudentShell>
    </RequireAuth>
  );
}
