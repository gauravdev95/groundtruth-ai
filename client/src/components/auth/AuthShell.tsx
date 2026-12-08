import Link from "next/link";
import type { ReactNode } from "react";
import { Zap } from "lucide-react";

/**
 * Premium Stratify shell for every auth page: the landing page's blurred
 * nav bar, gradient backdrop with soft blue blobs, and a centered white
 * card. `side` is the small link shown at the right of the nav
 * (e.g. "New here? Sign up").
 *
 * Split mode (`split` + `brand`, used by the login page only): a plain
 * minimal header and a two-column layout — the branding panel on the
 * left, the glass login card on the right. Every other auth page keeps
 * the centered card above, unchanged.
 */
export function AuthShell({
  side,
  wide,
  split,
  brand,
  children,
}: {
  side: ReactNode;
  wide?: boolean;
  split?: boolean;
  brand?: ReactNode;
  children: ReactNode;
}) {
  if (split) {
    return (
      <div className="st-auth st-auth-split">
        <span className="st-orb st-orb-a" aria-hidden="true" />
        <span className="st-orb st-orb-b" aria-hidden="true" />
        <span className="st-orb st-orb-c" aria-hidden="true" />
        <header className="st-split-nav-wrap">
          <nav className="st-split-nav" aria-label="Main">
            <Link href="/" className="st-logo">
              <span className="st-logo-mark" aria-hidden="true">
                <Zap size={16} strokeWidth={2.75} fill="currentColor" />
              </span>
              GroundTruth
            </Link>
            <div className="st-nav-side">{side}</div>
          </nav>
        </header>
        <main className="st-split">
          <div className="st-brand">{brand}</div>
          <div className="st-card st-card-glass">{children}</div>
        </main>
      </div>
    );
  }

  return (
    <div className="st-auth">
      <span className="st-blob st-blob-a" aria-hidden="true" />
      <span className="st-blob st-blob-b" aria-hidden="true" />
      <div className="st-nav-wrap">
        <nav className="st-nav" aria-label="Main">
          <Link href="/" className="st-logo">
            <span className="st-logo-mark" aria-hidden="true">
              <Zap size={16} strokeWidth={2.75} fill="currentColor" />
            </span>
            GroundTruth
          </Link>
          <div className="st-nav-side">{side}</div>
        </nav>
      </div>
      <main className="st-main">
        <div className={`st-card${wide ? " st-card-wide" : ""}`}>{children}</div>
        <p className="st-foot">
          Hire on proof, not promises. Your skills, backed by evidence.
        </p>
      </main>
    </div>
  );
}
