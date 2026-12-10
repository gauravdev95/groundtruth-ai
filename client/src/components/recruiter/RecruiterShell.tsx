import type { ReactNode } from "react";
import {
  Briefcase,
  FileText,
  Home,
  ListChecks,
  MessageCircle,
  Plus,
  Settings,
  TrendingUp,
  User,
} from "lucide-react";
import {
  AppShell,
  type ShellMenu,
  type ShellSidebarItem,
} from "@/components/AppShell";

export { PageHead as RecruiterPageHead } from "@/components/AppShell";

// Sidebar-only shell (no top navbar), mirroring the student shell
// (components/student/StudentShell.tsx): the sidebar is the recruiter's
// only primary navigation. Every item is its own page. Messages carries
// the live unread badge. Design only — no page logic or data changed.
const RECRUITER_SIDEBAR: ShellSidebarItem[] = [
  { href: "/recruiter/dashboard", label: "Dashboard", icon: Home, exact: true },
  { href: "/recruiter/jobs/new", label: "Post a job", icon: Plus },
  { href: "/recruiter/applications", label: "Applications", icon: FileText },
  {
    href: "/recruiter/messages",
    label: "Messages",
    icon: MessageCircle,
    countBadge: "messages",
  },
  { href: "/recruiter/pipeline", label: "Pipeline", icon: ListChecks },
  { href: "/recruiter/analytics", label: "Analytics", icon: TrendingUp },
  { href: "/recruiter/profile", label: "Profile", icon: User },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/account", label: "Settings", icon: Settings },
];

// Avatar menu (now at the bottom of the sidebar): Applications jumps to
// the applications page; Settings opens the account page, the
// account-management hub.
const RECRUITER_MENU: ShellMenu = {
  profileHref: "/recruiter/profile",
  dashboardHref: "/recruiter/dashboard",
  applicationsHref: "/recruiter/applications",
  settingsHref: "/account",
};

/**
 * Recruiter shell: sidebar-only navigation — the horizontal top bar is
 * gone, so the sidebar carries the brand, the nav, the user card and
 * the account menu. Same design as the student shell. Used by every
 * /recruiter page.
 */
export function RecruiterShell({ children }: { children: ReactNode }) {
  return (
    <AppShell
      wrapperClass="st-recruiter"
      topNav={false}
      menu={RECRUITER_MENU}
      sidebar={RECRUITER_SIDEBAR}
    >
      {children}
    </AppShell>
  );
}
