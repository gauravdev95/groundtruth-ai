// Shared app shell: the landing page's blurred nav bar over the Stratify
// gradient, with the signed-in user's avatar on the right. Clicking the
// avatar opens the account menu (Account / Profile / Dashboard /
// Applications / Settings / Log out) — the name, role and Log out button
// never show on the bar itself. The student and recruiter shells are the
// same layout with different links and menu targets; they delegate here
// so the markup lives once.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Briefcase,
  LayoutDashboard,
  LogOut,
  Settings,
  User,
  Zap,
} from "lucide-react";
import { initialsFor } from "@/lib/auth";
import { useAuth } from "@/lib/auth-context";

export interface ShellLink {
  href: string;
  label: string;
  /** Match the path exactly instead of by prefix. */
  exact?: boolean;
}

/** Destinations of the avatar account menu. */
export interface ShellMenu {
  profileHref: string;
  dashboardHref: string;
  applicationsHref: string;
  settingsHref: string;
}

export function AppShell({
  wrapperClass,
  links,
  menu,
  children,
}: {
  wrapperClass: string;
  links: ShellLink[];
  menu: ShellMenu;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  async function onLogout() {
    setBusy(true);
    await logout();
    router.replace("/auth/login");
  }

  // Close the account menu on an outside click or Escape.
  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // Close the menu when the route changes (e.g. after clicking an item).
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  const menuItems = [
    { href: menu.profileHref, label: "Profile", icon: User },
    { href: menu.dashboardHref, label: "Dashboard", icon: LayoutDashboard },
    {
      href: menu.applicationsHref,
      label: "Applications",
      icon: Briefcase,
    },
    { href: menu.settingsHref, label: "Settings", icon: Settings },
  ];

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
          </div>
          {user ? (
            <div className="st-menu-wrap" ref={menuRef}>
              <button
                type="button"
                className="st-avatar-btn"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label="Account menu"
                onClick={() => setMenuOpen((v) => !v)}
              >
                <span className="st-avatar" aria-hidden="true">
                  {initialsFor(user.full_name)}
                </span>
              </button>
              {menuOpen ? (
                <div className="st-menu" role="menu">
                  <div className="st-menu-head">
                    <p className="st-menu-label">Account</p>
                    <p className="st-menu-name">{user.full_name}</p>
                    <p className="st-menu-email">{user.email}</p>
                  </div>
                  {menuItems.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      role="menuitem"
                      className="st-menu-item"
                      onClick={() => setMenuOpen(false)}
                    >
                      <item.icon size={16} aria-hidden="true" />
                      {item.label}
                    </Link>
                  ))}
                  <div className="st-menu-div" aria-hidden="true" />
                  <button
                    type="button"
                    role="menuitem"
                    className="st-menu-item st-menu-logout"
                    onClick={onLogout}
                    disabled={busy}
                  >
                    <LogOut size={16} aria-hidden="true" /> Log out
                  </button>
                </div>
              ) : null}
            </div>
          ) : null}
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
