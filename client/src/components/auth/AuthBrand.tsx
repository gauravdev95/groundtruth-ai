import type { CSSProperties } from "react";
import {
  BadgeCheck,
  BarChart3,
  Check,
  Code2,
  Github,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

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

/**
 * The shared branding panel for the split auth pages (login and signup):
 * eyebrow, headline, description, verification visual and benefits.
 * Identical on both pages so the two halves of the auth flow look like
 * one product.
 */
export function AuthBrand() {
  return (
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
  );
}
