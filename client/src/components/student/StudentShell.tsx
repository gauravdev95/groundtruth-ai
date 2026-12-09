import type { ReactNode } from "react";
import {
  Bookmark,
  Briefcase,
  ClipboardList,
  FileText,
  GraduationCap,
  LayoutDashboard,
  MessageCircle,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  User,
} from "lucide-react";
import {
  AppShell,
  type ShellMenu,
  type ShellSidebarItem,
} from "@/components/AppShell";
import { AssistantPanel } from "@/components/student/AssistantPanel";

export { PageHead as StudentPageHead } from "@/components/AppShell";

// Sidebar-only shell (no top navbar): the sidebar is the student's only
// primary navigation. Every item is its own page — the Overview keeps
// only the important numbers, profile strength and the application
// tracker; every other section (Jobs, AI Matches, Applications,
// Learning, Career Insights, Saved Jobs, Assessments, Profile) lives on
// its own page. Messages carries the live unread badge (it used to live
// on the top bar). AI Assistant opens the assistant panel via a window
// event so the shell never imports the assistant directly.
const STUDENT_SIDEBAR: ShellSidebarItem[] = [
  { href: "/student/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/student/profile", label: "Profile", icon: User },
  { href: "/assessment", label: "Assessments", icon: ClipboardList },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/student/matches", label: "AI Matches", icon: Target },
  { href: "/student/applications", label: "Applications", icon: FileText },
  {
    href: "/student/messages",
    label: "Messages",
    icon: MessageCircle,
    countBadge: "messages",
  },
  { action: "assistant", label: "AI Assistant", icon: Sparkles },
  { href: "/student/learning", label: "Learning", icon: GraduationCap },
  { href: "/student/insights", label: "Career Insights", icon: TrendingUp },
  { href: "/student/saved-jobs", label: "Saved Jobs", icon: Bookmark },
  { href: "/account", label: "Settings", icon: Settings },
];

function openAssistant() {
  window.dispatchEvent(new CustomEvent("gt:open-assistant"));
}

// Avatar menu (now at the bottom of the sidebar): Applications jumps to
// the applications page; Settings opens the account page, the
// account-management hub.
const STUDENT_MENU: ShellMenu = {
  profileHref: "/student/profile",
  dashboardHref: "/student/dashboard",
  applicationsHref: "/student/applications",
  settingsHref: "/account",
};

/**
 * Student shell: sidebar-only navigation — the horizontal top bar is
 * gone, so the sidebar carries the brand, the nav, the user card and
 * the account menu. Used by every /student page.
 */
export function StudentShell({ children }: { children: ReactNode }) {
  return (
    <>
      <AppShell
        wrapperClass="st-student"
        topNav={false}
        menu={STUDENT_MENU}
        sidebar={STUDENT_SIDEBAR}
        onOpenAssistant={openAssistant}
      >
        {children}
      </AppShell>
      {/* Phase 6: the assistant lives in the student shell so the sidebar
          action and the floating button work on every student page. */}
      <AssistantPanel />
    </>
  );
}
