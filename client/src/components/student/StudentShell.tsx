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
// primary navigation. Order and labels match the dashboard reference:
// Overview first, then the pages, then the dashboard anchors and the
// assistant. Messages carries the live unread badge (it used to live on
// the top bar). Applications / Learning / Career Insights are dashboard
// anchors; Saved Jobs is the saved-jobs page; AI Assistant opens the
// assistant panel via a window event so the shell never imports the
// assistant directly.
const STUDENT_SIDEBAR: ShellSidebarItem[] = [
  { href: "/student/dashboard", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/student/profile", label: "Profile", icon: User },
  { href: "/assessment", label: "Assessments", icon: ClipboardList },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/student/dashboard#applications", label: "Applications", icon: FileText },
  {
    href: "/student/messages",
    label: "Messages",
    icon: MessageCircle,
    countBadge: "messages",
  },
  { action: "assistant", label: "AI Assistant", icon: Sparkles },
  { href: "/student/dashboard#roadmap", label: "Learning", icon: GraduationCap },
  { href: "/student/dashboard#insights", label: "Career Insights", icon: TrendingUp },
  { href: "/student/saved-jobs", label: "Saved Jobs", icon: Bookmark },
  { href: "/account", label: "Settings", icon: Settings },
];

function openAssistant() {
  window.dispatchEvent(new CustomEvent("gt:open-assistant"));
}

// Avatar menu (now at the bottom of the sidebar): Applications jumps to
// the "My applications" section of the student dashboard (it has no page
// of its own); Settings opens the account page, the account-management
// hub.
const STUDENT_MENU: ShellMenu = {
  profileHref: "/student/profile",
  dashboardHref: "/student/dashboard",
  applicationsHref: "/student/dashboard#applications",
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
