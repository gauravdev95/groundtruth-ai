// Shared app shell: the landing page's blurred nav bar over the Stratify
// gradient, with the signed-in user's chip. The student and recruiter
// shells are the same layout with different links and role label —
// StudentShell / RecruiterShell delegate here so the markup lives once.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { LogOut, Zap } from "lucide-react";
import { initialsFor } from "@/lib/auth";
import { useAuth } from "@/lib/auth-context";

export interface ShellLink {
  href: string;
  label: string;
  /** Match the path exactly instead of by prefix. */
  exact?: boolean;
}

export function AppShell({
  wrapperClass,
  links,
  roleLabel,
  children,
}: {
  wrapperClass: string;
  links: ShellLink[];
  roleLabel: string;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);

  async function onLogout() {
    setBusy(true);
    await logout();
    router.replace("/auth/login");
  }

  const linkClass = (href: string, exact = false) => {
    const active = exact ? pathname === href : pathname.startsWith(href);
    return active ? "st-link" : undefined;
  };

  return (
    <div className={wrapperClass}>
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
          <div className="st-nav-side">
            {links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={linkClass(link.href, link.exact)}
              >
                {link.label}
              </Link>
            ))}
            {user ? (
              <span className="st-user-chip">
                <span className="st-user-meta">
                  <span className="st-user-name">{user.full_name}</span>
                  <br />
                  <span className="st-user-role">{roleLabel}</span>
                </span>
                <span className="st-avatar" aria-hidden="true">
                  {initialsFor(user.full_name)}
                </span>
                <button
                  type="button"
                  className="st-btn st-btn-outline st-btn-sm"
                  onClick={onLogout}
                  disabled={busy}
                >
                  <LogOut size={15} aria-hidden="true" /> Log out
                </button>
              </span>
            ) : null}
          </div>
        </nav>
      </div>
      <main className="st-page">{children}</main>
    </div>
  );
}

export function PageHead({
  eyebrow,
  title,
  sub,
  actions,
}: {
  eyebrow: string;
  title: ReactNode;
  sub?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="st-page-head">
      <div>
        <p className="st-eyebrow">{eyebrow}</p>
        <h1 className="st-page-title">{title}</h1>
        {sub ? <p className="st-page-sub">{sub}</p> : null}
      </div>
      {actions ? <div style={{ display: "flex", gap: 10 }}>{actions}</div> : null}
    </div>
  );
}
