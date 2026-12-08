"use client";

import { useEffect, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Briefcase,
  Check,
  Code2,
  Github,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { AuthShell } from "@/components/auth/AuthShell";
import { Alert, PasswordField } from "@/components/auth/AuthForm";
import { useAuth } from "@/lib/auth-context";
import { dashboardPathForRole } from "@/lib/dashboard-path";
import type { SignupRole } from "@/lib/auth";

/** Headline words, staggered one by one (see auth.css .st-brand-title .w).
 *  `gradAt` is the word index inside `text` painted in the blue gradient. */
function words(text: string, start: number, gradAt = -1) {
  return text.split(" ").map((w, k) => (
    <span
      key={k}
      className={k === gradAt ? "w grad" : "w"}
      style={{ "--i": start + k } as CSSProperties}
    >
      {w}
    </span>
  ));
}

/**
 * The verification visual: four floating glass cards (the verification
 * steps) around a central GroundTruth bolt, connected by glowing lines
 * with a light travelling along each one. Decorative — the flow is
 * described in the aria-label.
 */
function VerificationVisual() {
  return (
    <div
      className="st-visual"
      role="img"
      aria-label="Verification flow: GitHub Analysis, Coding Challenge, AI Interview, and Verified Profile, all connected to GroundTruth"
    >
      <svg
        className="st-v-lines"
        viewBox="0 0 560 300"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <g fill="none" strokeLinecap="round">
          <path className="st-v-line" d="M280 150 L105 32" />
          <path className="st-v-line" d="M280 150 L455 32" />
          <path className="st-v-line" d="M280 150 L105 268" />
          <path className="st-v-line" d="M280 150 L455 268" />
          <path className="st-v-pulse" pathLength={100} style={{ animationDelay: "0s" }} d="M280 150 L105 32" />
          <path className="st-v-pulse" pathLength={100} style={{ animationDelay: ".35s" }} d="M280 150 L455 32" />
          <path className="st-v-pulse" pathLength={100} style={{ animationDelay: ".7s" }} d="M280 150 L105 268" />
          <path className="st-v-pulse" pathLength={100} style={{ animationDelay: "1.05s" }} d="M280 150 L455 268" />
        </g>
      </svg>
      <span className="st-v-dot" style={{ left: "18%", top: "46%", animationDelay: "0s" }} aria-hidden="true" />
      <span className="st-v-dot" style={{ left: "82%", top: "52%", animationDelay: ".8s" }} aria-hidden="true" />
      <span className="st-v-dot" style={{ left: "48%", top: "8%", animationDelay: "1.6s" }} aria-hidden="true" />
      <span className="st-v-dot" style={{ left: "30%", top: "88%", animationDelay: "2.4s" }} aria-hidden="true" />
      <div className="st-v-center" aria-hidden="true">
        <span className="st-v-bolt">
          <Zap size={34} strokeWidth={2.75} fill="currentColor" />
        </span>
      </div>
      <div className="st-v-card v-tl" style={{ animationDelay: "0s" }}>
        <span className="st-v-ic" aria-hidden="true">
          <Github size={16} />
        </span>
        GitHub Analysis
        <span className="st-v-check" aria-hidden="true">
          <Check size={11} strokeWidth={3.5} />
        </span>
      </div>
      <div className="st-v-card v-tr" style={{ animationDelay: ".25s" }}>
        <span className="st-v-ic" aria-hidden="true">
          <Code2 size={16} />
        </span>
        Coding Challenge
        <span className="st-v-check" aria-hidden="true">
          <Check size={11} strokeWidth={3.5} />
        </span>
      </div>
      <div className="st-v-card v-bl" style={{ animationDelay: ".5s" }}>
        <span className="st-v-ic" aria-hidden="true">
          <Sparkles size={16} />
        </span>
        AI Interview
        <span className="st-v-check" aria-hidden="true">
          <Check size={11} strokeWidth={3.5} />
        </span>
      </div>
      <div className="st-v-card v-br" style={{ animationDelay: ".75s" }}>
        <span className="st-v-ic" aria-hidden="true">
          <BadgeCheck size={16} />
        </span>
        Verified Profile
        <span className="st-v-check" aria-hidden="true">
          <Check size={11} strokeWidth={3.5} />
        </span>
      </div>
    </div>
  );
}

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
      brand={
        <>
          <div className="st-brand-eyebrow">
            <Sparkles size={14} aria-hidden="true" />
            AI-Verified Talent Intelligence
          </div>
          <h1 className="st-brand-title">
            <span className="st-line">{words("Hire on Proof,", 0, 2)}</span>
            <span className="st-line">{words("Not Promises.", 3)}</span>
          </h1>
          <p className="st-brand-sub">
            Verify real engineering skills through GitHub repository analysis,
            personalized coding challenges and AI interviews grounded in
            candidates&apos; own code.
          </p>
          <VerificationVisual />
          <div className="st-benefits">
            <div className="st-benefit">
              <ShieldCheck size={20} aria-hidden="true" />
              <div>
                <strong>Real Evidence</strong>
                <span>From actual code</span>
              </div>
            </div>
            <div className="st-benefit">
              <BarChart3 size={20} aria-hidden="true" />
              <div>
                <strong>Fair Evaluation</strong>
                <span>Skill-based scoring</span>
              </div>
            </div>
            <div className="st-benefit">
              <Zap size={20} aria-hidden="true" />
              <div>
                <strong>Better Matches</strong>
                <span>AI-powered job matching</span>
              </div>
            </div>
          </div>
        </>
      }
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
