"use client";

import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { StudentPageHead, StudentShell } from "@/components/student/StudentShell";
import { CareerInsights } from "@/components/student/CareerInsights";
import { fetchDashboard, type DashboardData } from "@/lib/student";

function LearningContent() {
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
            : "Could not load your skill roadmap.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <StudentPageHead
        eyebrow="Learning"
        title={
          <>
            Your skill <span className="blue">roadmap.</span>
          </>
        }
        sub="Skills worth learning next — from your profile analysis and from what real open roles ask for."
      />

      {loading ? (
        <div className="st-loading" role="status" aria-label="Loading">
          <span className="st-spinner" aria-hidden="true" />
          <p>Loading your roadmap…</p>
        </div>
      ) : error || !data ? (
        <div className="st-empty" role="alert">
          <h2>Couldn&apos;t load your roadmap</h2>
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
          section="roadmap"
        />
      )}
    </>
  );
}

export default function LearningPage() {
  return (
    <RequireAuth roles={["candidate"]}>
      <StudentShell>
        <LearningContent />
      </StudentShell>
    </RequireAuth>
  );
}
