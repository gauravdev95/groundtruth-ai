"use client";

import { useEffect, useMemo, useState } from "react";
import { RequireAuth } from "@/components/auth/RequireAuth";
import { StudentPageHead, StudentShell } from "@/components/student/StudentShell";
import { RecommendedJobs } from "@/components/student/RecommendedJobs";
import { fetchMyApplications, type Application } from "@/lib/api";
import {
  fetchDashboard,
  fetchSavedJobs,
  saveJob,
  unsaveJob,
  type DashboardData,
  type SavedJob,
} from "@/lib/student";

function MatchesContent() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [myApplications, setMyApplications] = useState<Application[]>([]);
  const [savedJobs, setSavedJobs] = useState<SavedJob[]>([]);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchDashboard(), fetchMyApplications(), fetchSavedJobs()])
      .then(([dashboard, apps, saved]) => {
        setData(dashboard);
        setMyApplications(apps);
        setSavedJobs(saved);
        setSavedIds(new Set(saved.map((s) => s.job_id)));
      })
      .catch((err) =>
        setError(
          err instanceof Error ? err.message : "Could not load your matches.",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  const appliedMap = useMemo(
    () => new Map(myApplications.map((a) => [a.job_id, a.status])),
    [myApplications],
  );

  async function toggleSave(jobId: string) {
    if (savingId !== null) return;
    setSaveError(null);
    setSavingId(jobId);
    try {
      if (savedIds.has(jobId)) {
        await unsaveJob(jobId);
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(jobId);
          return next;
        });
        setSavedJobs((prev) => prev.filter((j) => j.job_id !== jobId));
      } else {
        // saveJob returns the created row, so the saved list stays real.
        const saved = await saveJob(jobId);
        setSavedIds((prev) => new Set(prev).add(jobId));
        setSavedJobs((prev) => [saved, ...prev]);
      }
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Could not update saved jobs.",
      );
    } finally {
      setSavingId(null);
    }
  }

  async function handleApplied() {
    // Re-fetch the real list — the new row comes from the server.
    try {
      setMyApplications(await fetchMyApplications());
    } catch {
      // The apply itself succeeded; the list refreshes on next load.
    }
  }

  return (
    <>
      <StudentPageHead
        eyebrow="AI job matches"
        title={
          <>
            Roles matched <span className="blue">to you.</span>
          </>
        }
        sub="Open roles ranked by how well they match your verified skills and profile — with the skills you already have and the ones you still need."
      />

      {loading ? (
        <div className="st-loading" role="status" aria-label="Loading">
          <span className="st-spinner" aria-hidden="true" />
          <p>Loading your matches…</p>
        </div>
      ) : error || !data ? (
        <div className="st-empty" role="alert">
          <h2>Couldn&apos;t load your matches</h2>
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
        <>
          {saveError ? (
            <p
              className="st-error-text"
              role="alert"
              style={{ marginBottom: 12 }}
            >
              {saveError}
            </p>
          ) : null}
          <RecommendedJobs
            matches={data.matches}
            openJobs={data.open_jobs}
            profile={data.profile}
            applied={appliedMap}
            savedIds={savedIds}
            savingId={savingId}
            onToggleSave={toggleSave}
            onApplied={handleApplied}
          />
        </>
      )}
    </>
  );
}

export default function MatchesPage() {
  return (
    <RequireAuth roles={["candidate"]}>
      <StudentShell>
        <MatchesContent />
      </StudentShell>
    </RequireAuth>
  );
}
