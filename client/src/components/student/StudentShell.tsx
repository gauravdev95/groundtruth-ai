import type { ReactNode } from "react";
import { Briefcase, Home, Layers, MessageCircle, User } from "lucide-react";
import { AppShell, type ShellLink, type ShellMenu } from "@/components/AppShell";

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
    <AppShell wrapperClass="st-student" links={STUDENT_LINKS} menu={STUDENT_MENU}>
      {children}
    </AppShell>
  );
}
