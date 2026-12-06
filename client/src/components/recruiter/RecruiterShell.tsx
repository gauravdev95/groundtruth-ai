import type { ReactNode } from "react";
import {
  Briefcase,
  FileText,
  Home,
  ListChecks,
  MessageCircle,
  Plus,
  TrendingUp,
  User,
} from "lucide-react";
import { AppShell, type ShellLink, type ShellMenu } from "@/components/AppShell";

export { PageHead as RecruiterPageHead } from "@/components/AppShell";

const RECRUITER_LINKS: ShellLink[] = [
  { href: "/recruiter/dashboard", label: "Dashboard", exact: true, icon: Home },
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
];

// Avatar menu: Settings opens the account page, the account-management hub.
const RECRUITER_MENU: ShellMenu = {
  profileHref: "/recruiter/profile",
  dashboardHref: "/recruiter/dashboard",
  applicationsHref: "/recruiter/applications",
  settingsHref: "/account",
};

/**
 * Recruiter shell: the landing page's blurred nav bar over the Stratify
 * gradient, with Dashboard / Profile links and the signed-in recruiter's
 * avatar menu. Mirrors the student shell (components/student/StudentShell.tsx);
 * shared panel/grid/button classes come from student.css, imported by
 * the recruiter layout.
 */
export function RecruiterShell({ children }: { children: ReactNode }) {
  return (
    <AppShell wrapperClass="st-recruiter" links={RECRUITER_LINKS} menu={RECRUITER_MENU}>
      {children}
    </AppShell>
  );
}
