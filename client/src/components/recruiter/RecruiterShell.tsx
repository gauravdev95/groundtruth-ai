import type { ReactNode } from "react";
import { AppShell, type ShellLink, type ShellMenu } from "@/components/AppShell";

export { PageHead as RecruiterPageHead } from "@/components/AppShell";

const RECRUITER_LINKS: ShellLink[] = [
  { href: "/recruiter/dashboard", label: "Dashboard", exact: true },
  { href: "/recruiter/jobs/new", label: "Post a job" },
  { href: "/recruiter/applications", label: "Applications" },
  { href: "/recruiter/messages", label: "Messages" },
  { href: "/recruiter/pipeline", label: "Pipeline" },
  { href: "/recruiter/analytics", label: "Analytics" },
  { href: "/recruiter/profile", label: "Profile" },
  { href: "/jobs", label: "Jobs" },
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
