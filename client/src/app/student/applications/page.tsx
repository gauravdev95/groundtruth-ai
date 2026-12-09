"use client";

import { useEffect, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { StudentPageHead, StudentShell } from "@/components/student/StudentShell";
import { ApplicationTracker } from "@/components/student/ApplicationTracker";
import { fetchMyApplications, type Application } from "@/lib/api";

function ApplicationsContent() {
  const [applications, setApplications] = useState<Application[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchMyApplications()
      .then(setApplications)
      .catch((err) =>
        setError(
          err instanceof Error
            ? err.message
            : "Could not load your applications.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  return (
    <>
      <StudentPageHead
        eyebrow="Applications"
        title={
          <>
            Every application, <span className="blue">in one place.</span>
          </>
        }
        sub="Every application you have submitted, newest first — with its real status and last update."
      />

      {loading ? (
        <div className="st-loading" role="status" aria-label="Loading">
          <span className="st-spinner" aria-hidden="true" />
          <p>Loading your applications…</p>
        </div>
      ) : error ? (
        <div className="st-empty" role="alert">
          <h2>Couldn&apos;t load your applications</h2>
          <p>{error}</p>
          <button
            type="button"
            className="st-btn st-btn-blue"
            onClick={() => window.location.reload()}
          >
            Try again
          </button>
        </div>
      ) : (
        <ApplicationTracker applications={applications ?? []} />
      )}
    </>
  );
}

export default function ApplicationsPage() {
  return (
    <RequireAuth roles={["candidate"]}>
      <StudentShell>
        <ApplicationsContent />
      </StudentShell>
    </RequireAuth>
  );
}
