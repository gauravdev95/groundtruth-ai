import type { ReactNode } from "react";
import {
  Bookmark,
  Briefcase,
  ClipboardList,
  FileText,
  GraduationCap,
  Home,
  Layers,
  LayoutDashboard,
  MessageCircle,
  Settings,
  Sparkles,
  TrendingUp,
  User,
} from "lucide-react";
import {
  AppShell,
  type ShellLink,
  type ShellMenu,
  type ShellSidebarItem,
} from "@/components/AppShell";
import { AssistantPanel } from "@/components/student/AssistantPanel";

export { PageHead as StudentPageHead } from "@/components/AppShell";

const STUDENT_LINKS: ShellLink[] = [
  { href: "/student/dashboard", label: "Dashboard", exact: true, icon: Home },
  { href: "/student/profile", label: "Profile", icon: User },
  { href: "/assessment", label: "Assessments", icon: Layers },
  {
    href: "/student/messages",
    label: "Messages",
    icon: MessageCircle,
    countBadge: "messages",
  },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
];

// Sidebar (Phase 2). Applications / Learning / Career Insights are
// dashboard anchors; Saved Jobs is the saved-jobs page (Phase 5); AI
// Assistant opens the assistant panel (Phase 6) via a window event so
// the shell never imports the assistant directly.
const STUDENT_SIDEBAR: ShellSidebarItem[] = [
  { href: "/student/dashboard", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/student/profile", label: "Profile", icon: User },
  { href: "/assessment", label: "Assessments", icon: ClipboardList },
  { href: "/jobs", label: "Jobs", icon: Briefcase },
  { href: "/student/dashboard#applications", label: "Applications", icon: FileText },
  { action: "assistant", label: "AI Assistant", icon: Sparkles },
  { href: "/student/dashboard#roadmap", label: "Learning", icon: GraduationCap },
  { href: "/student/dashboard#insights", label: "Career Insights", icon: TrendingUp },
  { href: "/student/saved-jobs", label: "Saved Jobs", icon: Bookmark },
  { href: "/account", label: "Settings", icon: Settings },
];

function openAssistant() {
  window.dispatchEvent(new CustomEvent("gt:open-assistant"));
}

// Avatar menu: Applications jumps to the "My applications" section of the
// student dashboard (it has no page of its own); Settings opens the
// account page, the account-management hub.
const STUDENT_MENU: ShellMenu = {
  profileHref: "/student/profile",
  dashboardHref: "/student/dashboard",
  applicationsHref: "/student/dashboard#applications",
  settingsHref: "/account",
};

/**
 * Student shell: the landing page's blurred nav bar over the Stratify
 * gradient, with Dashboard / Profile links and the signed-in student's
 * avatar menu. Used by every /student page.
 */
export function StudentShell({ children }: { children: ReactNode }) {
  return (
    <>
      <AppShell
        wrapperClass="st-student"
        links={STUDENT_LINKS}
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
