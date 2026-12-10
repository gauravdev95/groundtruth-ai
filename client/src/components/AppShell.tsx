// Shared app shell. Two modes:
//
// - Top-nav mode (`topNav`, the default): the landing page's blurred nav
//   bar over the Stratify gradient, with links, a search box, the
//   notification bell, help and the signed-in user's avatar menu. Used
//   by pages with no sidebar (none of the role shells use it now).
// - Sidebar-only mode (`topNav={false}`): no horizontal nav at all.
//   The left sidebar is the only navigation — it carries the brand at
//   the top and the user card + account menu at the bottom. Used by the
//   student shell and the recruiter shell. On mobile the sidebar is a
//   slide-out drawer opened by a small floating menu button (there is
//   no top bar to hold one).
//
// The student and recruiter shells delegate here so the markup lives
// once; the mode switch is a single prop, so the recruiter layout is
// untouched by the student change.

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  Bell,
  Briefcase,
  ChevronDown,
  CircleHelp,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  User,
  X,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { initialsFor, roleLabel } from "@/lib/auth";
import { useAuth } from "@/lib/auth-context";
import { fetchMessageThreads, fetchUnreadCount } from "@/lib/api";

export interface ShellLink {
  href: string;
  label: string;
  /** Match the path exactly instead of by prefix. */
  exact?: boolean;
  /** Leading icon shown before the label. */
  icon: LucideIcon;
  /** Show the live unread count badge on this link. */
  countBadge?: "messages";
}

/** One sidebar entry. A link entry navigates; an `assistant` entry opens
 * the AI assistant panel (via `onOpenAssistant`). */
export interface ShellSidebarItem {
  href?: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  action?: "assistant";
  /** Show the live unread count badge on this entry. */
  countBadge?: "messages";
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
  links = [],
  menu,
  sidebar,
  topNav = true,
  onOpenAssistant,
  children,
}: {
  wrapperClass: string;
  /** Top-nav links; ignored when `topNav` is false. */
  links?: ShellLink[];
  menu: ShellMenu;
  /** Sidebar entries; when omitted the shell is top-nav only. */
  sidebar?: ShellSidebarItem[];
  /** False removes the horizontal nav entirely (sidebar-only shell). */
  topNav?: boolean;
  /** Called when the sidebar's AI Assistant entry is clicked. */
  onOpenAssistant?: () => void;
  children: ReactNode;
}) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [busy, setBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsed, setCollapsed] = useState(
    () =>
      typeof window !== "undefined" &&
      window.localStorage.getItem("gt-sidebar-collapsed") === "1",
  );

  async function onLogout() {
    setBusy(true);
    await logout();
    router.replace("/auth/login");
  }

  function onSearchSubmit(e: FormEvent) {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/jobs?search=${encodeURIComponent(q)}` : "/jobs");
  }

  // Persist the collapsed sidebar (desktop icon rail).
  useEffect(() => {
    try {
      window.localStorage.setItem(
        "gt-sidebar-collapsed",
        collapsed ? "1" : "0",
      );
    } catch {
      // Private mode etc. — collapsing still works for the session.
    }
  }, [collapsed]);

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

  // Close the menu and the mobile drawer when the route changes (e.g.
  // after clicking an item).
  useEffect(() => {
    setMenuOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  // Close the mobile drawer on Escape, and move focus into it when it
  // opens so keyboard users land on the close button, not behind it.
  const sidebarCloseRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!mobileOpen) return;
    sidebarCloseRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  // Live badge counts for the nav: unread messages (summed over threads)
  // and unread notifications. Refreshed on every navigation so the counts
  // stay fresh after reading a thread or the inbox; a failed fetch hides
  // the badge instead of showing a wrong number.
  const [msgUnread, setMsgUnread] = useState(0);
  const [notifUnread, setNotifUnread] = useState(0);
  useEffect(() => {
    if (!user) return;
    let alive = true;
    fetchMessageThreads()
      .then((threads) => {
        if (alive) {
          setMsgUnread(
            threads.reduce((n, t) => n + (t.unread_count || 0), 0),
          );
        }
      })
      .catch(() => {});
    fetchUnreadCount()
      .then((c) => {
        if (alive) setNotifUnread(c.unread || 0);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [user, pathname]);

  const menuItems = [
    { href: menu.profileHref, label: "Profile", icon: User },
    { href: menu.dashboardHref, label: "Dashboard", icon: LayoutDashboard },
    {
      href: menu.applicationsHref,
      label: "Applications",
      icon: Briefcase,
    },
    // Sidebar-only shells have no bell or help icon in a top bar, so
    // those two destinations live in the account menu instead. The
    // top-nav shells keep their bell/help buttons and skip these.
    ...(topNav
      ? []
      : [
          {
            href: "/account/notifications",
            label: "Notifications",
            icon: Bell,
            dot: notifUnread > 0,
          },
          { href: "/contact", label: "Help & contact", icon: CircleHelp },
        ]),
    { href: menu.settingsHref, label: "Settings", icon: Settings },
  ];

  const linkClass = (href: string, exact = false) => {
    const active = exact ? pathname === href : pathname.startsWith(href);
    return active ? "st-link" : undefined;
  };

  // The account menu body, rendered either from the top-nav avatar
  // (top-nav mode) or from the sidebar user card (sidebar-only mode).
  // `up` opens it above the trigger instead of below it.
  const accountMenu = (up: boolean) =>
    menuOpen ? (
      <div className={`st-menu${up ? " st-menu-up" : ""}`} role="menu">
        <div className="st-menu-head">
          <p className="st-menu-label">Account</p>
          <p className="st-menu-name">{user?.full_name}</p>
          <p className="st-menu-email">{user?.email}</p>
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
            {"dot" in item && item.dot ? (
              <span className="st-menu-dot" aria-label="Unread notifications" />
            ) : null}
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
    ) : null;

  return (
    <div className={`${wrapperClass}${topNav ? "" : " st-no-topnav"}`}>
      <span className="st-blob st-blob-a" aria-hidden="true" />
      <span className="st-blob st-blob-b" aria-hidden="true" />
      {topNav ? (
        <div className="st-nav-wrap">
          <nav className="st-nav" aria-label="Main">
            {sidebar ? (
              <button
                type="button"
                className="st-nav-hamburger"
                aria-label="Open menu"
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((v) => !v)}
              >
                <Menu size={20} aria-hidden="true" />
              </button>
            ) : null}
            <Link href="/" className="st-logo">
              <span className="st-logo-mark" aria-hidden="true">
                <Zap size={16} strokeWidth={2.75} fill="currentColor" />
              </span>
              GroundTruth
              <span className="st-logo-badge">AI Recruiter</span>
            </Link>
            <div className="st-nav-side">
              {links.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  className={["st-nav-link", linkClass(link.href, link.exact)]
                    .filter(Boolean)
                    .join(" ")}
                >
                  <link.icon size={17} aria-hidden="true" />
                  <span className="st-nav-label">{link.label}</span>
                  {link.countBadge === "messages" && msgUnread > 0 ? (
                    <span
                      className="st-nav-badge"
                      aria-label={`${msgUnread} unread messages`}
                    >
                      {msgUnread}
                    </span>
                  ) : null}
                </Link>
              ))}
            </div>
            {sidebar ? (
              <form
                className="st-nav-search"
                role="search"
                onSubmit={onSearchSubmit}
              >
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  placeholder="Search jobs, companies…"
                  aria-label="Search jobs"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </form>
            ) : null}
            {user ? (
              <div className="st-nav-actions">
                <Link
                  href="/account/notifications"
                  className="st-nav-icon-btn"
                  aria-label="Notifications"
                >
                  <Bell size={19} aria-hidden="true" />
                  {notifUnread > 0 ? (
                    <span className="st-nav-dot" aria-hidden="true" />
                  ) : null}
                </Link>
                <Link
                  href="/contact"
                  className="st-nav-icon-btn"
                  aria-label="Help and contact"
                >
                  <CircleHelp size={19} aria-hidden="true" />
                </Link>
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
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className="st-avatar-chev"
                    />
                  </button>
                  {accountMenu(false)}
                </div>
              </div>
            ) : null}
          </nav>
        </div>
      ) : null}
      {!topNav && sidebar ? (
        <button
          type="button"
          className="st-mobile-menu-btn"
          aria-label="Open menu"
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(true)}
        >
          <Menu size={20} aria-hidden="true" />
        </button>
      ) : null}
      {sidebar ? (
        <div className={`st-body ${collapsed ? "st-body-collapsed" : ""}`}>
          <aside
            className={`st-sidebar ${mobileOpen ? "st-mobile-open" : ""}`}
            aria-label="Sections"
          >
            <button
              type="button"
              className="st-sidebar-close"
              aria-label="Close menu"
              ref={sidebarCloseRef}
              onClick={() => setMobileOpen(false)}
            >
              <X size={18} aria-hidden="true" />
            </button>
            {!topNav ? (
              <Link href="/" className="st-sidebar-brand">
                <span className="st-logo-mark" aria-hidden="true">
                  <Zap size={16} strokeWidth={2.75} fill="currentColor" />
                </span>
                <span className="st-sidebar-label st-sidebar-brand-name">
                  GroundTruth AI
                </span>
              </Link>
            ) : null}
            <nav aria-label="Sections">
              {sidebar.map((item) => {
                const active = item.href
                  ? linkClass(item.href, item.exact)
                  : undefined;
                const cls = ["st-sidebar-item", active]
                  .filter(Boolean)
                  .join(" ");
                const inner = (
                  <>
                    <item.icon size={18} aria-hidden="true" />
                    <span className="st-sidebar-label">{item.label}</span>
                    {item.countBadge === "messages" && msgUnread > 0 ? (
                      <span
                        className="st-sidebar-badge"
                        aria-label={`${msgUnread} unread messages`}
                      >
                        {msgUnread}
                      </span>
                    ) : null}
                  </>
                );
                if (item.action === "assistant") {
                  return (
                    <button
                      key={item.label}
                      type="button"
                      className={cls}
                      onClick={() => {
                        setMobileOpen(false);
                        onOpenAssistant?.();
                      }}
                    >
                      {inner}
                    </button>
                  );
                }
                return (
                  <Link
                    key={item.href}
                    href={item.href as string}
                    className={cls}
                    onClick={() => setMobileOpen(false)}
                  >
                    {inner}
                  </Link>
                );
              })}
            </nav>
            <div className="st-sidebar-foot">
              {!topNav && user ? (
                <div className="st-menu-wrap st-sidebar-user-wrap" ref={menuRef}>
                  <button
                    type="button"
                    className="st-sidebar-user"
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    aria-label="Account menu"
                    onClick={() => setMenuOpen((v) => !v)}
                  >
                    <span
                      className="st-avatar st-sidebar-avatar"
                      aria-hidden="true"
                    >
                      {initialsFor(user.full_name)}
                    </span>
                    <span className="st-sidebar-label st-sidebar-user-meta">
                      <span className="st-sidebar-user-name">
                        {user.full_name}
                      </span>
                      <span className="st-sidebar-user-role">
                        {roleLabel(user.role)}
                      </span>
                    </span>
                    <ChevronDown
                      size={16}
                      aria-hidden="true"
                      className="st-sidebar-label st-avatar-chev"
                    />
                  </button>
                  {accountMenu(true)}
                </div>
              ) : null}
              <button
                type="button"
                className="st-sidebar-toggle"
                onClick={() => setCollapsed((v) => !v)}
                aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
              >
                {collapsed ? (
                  <PanelLeftOpen size={18} aria-hidden="true" />
                ) : (
                  <PanelLeftClose size={18} aria-hidden="true" />
                )}
                <span className="st-sidebar-label">
                  {collapsed ? "Expand" : "Collapse"}
                </span>
              </button>
            </div>
          </aside>
          {mobileOpen ? (
            <button
              type="button"
              className="st-sidebar-backdrop"
              aria-label="Close menu"
              onClick={() => setMobileOpen(false)}
            />
          ) : null}
          <main className="st-page">{children}</main>
        </div>
      ) : (
        <main className="st-page">{children}</main>
      )}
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
