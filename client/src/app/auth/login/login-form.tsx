"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, Briefcase, GraduationCap, Zap } from "lucide-react";
import { AuthBrand } from "@/components/auth/AuthBrand";
import { AuthShell } from "@/components/auth/AuthShell";
import { Alert, PasswordField } from "@/components/auth/AuthForm";
import { useAuth } from "@/lib/auth-context";
import { dashboardPathForRole } from "@/lib/dashboard-path";
import type { SignupRole } from "@/lib/auth";

export default function LoginForm({ next }: { next?: string }) {
  const { login, user } = useAuth();
  const router = useRouter();
  const [role, setRole] = useState<SignupRole>("student");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in (e.g. came back to /auth/login) — go where you belong.
  useEffect(() => {
    if (user) router.replace(dashboardPathForRole(user.role));
  }, [user, router]);

  if (user) return null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      // The role tab is checked by the auth context before any session is
      // stored: a student account on the Recruiter tab (or vice versa) is
      // refused with a plain message instead of landing on the wrong
      // dashboard. Admins pass through either tab.
      const authed = await login(
        email.trim(),
        password,
        role === "student" ? "candidate" : "recruiter",
      );
      const dest =
        next && next.startsWith("/") && !next.startsWith("//")
          ? next
          : dashboardPathForRole(authed.role);
      router.replace(dest);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't sign you in. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      split
      side={
        <>
          <span className="st-nav-label">New to GroundTruth?</span>
          <Link href="/auth/signup" className="st-btn st-btn-blue st-btn-sm">
            Sign Up
          </Link>
        </>
      }
      brand={<AuthBrand />}
    >
      <span className="st-login-logo" aria-hidden="true">
        <Zap size={26} strokeWidth={2.75} fill="currentColor" />
      </span>
      <h1 className="st-login-title">
        Welcome <span className="blue">Back</span>
      </h1>
      <p className="st-sub">Sign in to your GroundTruth account</p>

      <form className="st-form" onSubmit={onSubmit} noValidate>
        {error ? <Alert kind="error">{error}</Alert> : null}

        <div className="st-role-tabs" role="tablist" aria-label="Sign in as">
          <span
            className="st-role-ind"
            aria-hidden="true"
            style={{ transform: role === "recruiter" ? "translateX(100%)" : "translateX(0)" }}
          />
          <button
            type="button"
            role="tab"
            aria-selected={role === "student"}
            className={role === "student" ? "active" : ""}
            onClick={() => setRole("student")}
            disabled={busy}
          >
            <GraduationCap size={17} aria-hidden="true" /> Student
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={role === "recruiter"}
            className={role === "recruiter" ? "active" : ""}
            onClick={() => setRole("recruiter")}
            disabled={busy}
          >
            <Briefcase size={17} aria-hidden="true" /> Recruiter
          </button>
        </div>

        <div className="st-field">
          <label className="st-label" htmlFor="email">
            Email <span className="req" aria-hidden="true">*</span>
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="st-input"
          />
        </div>

        <PasswordField
          id="password"
          name="password"
          label="Password"
          value={password}
          onChange={setPassword}
          autoComplete="current-password"
          placeholder="Your password"
          required
        />

        <div className="st-row-between" style={{ justifyContent: "flex-end" }}>
          <Link href="/auth/forgot-password" className="st-link">
            Forgot password?
          </Link>
        </div>

        <button type="submit" className="st-btn st-btn-blue st-btn-block" disabled={busy}>
          {busy ? (
            <>
              <span className="st-spinner" aria-hidden="true" /> Signing you in…
            </>
          ) : (
            <>
              Sign In <ArrowRight size={17} aria-hidden="true" />
            </>
          )}
        </button>
      </form>

      <p className="st-foot" style={{ marginTop: 22 }}>
        New here?{" "}
        <Link href="/auth/signup">
          Create a free account <ArrowRight size={14} aria-hidden="true" />
        </Link>
      </p>
    </AuthShell>
  );
}
