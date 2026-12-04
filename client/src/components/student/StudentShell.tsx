import type { ReactNode } from "react";
import { AppShell, type ShellLink } from "@/components/AppShell";

export { PageHead as StudentPageHead } from "@/components/AppShell";

const STUDENT_LINKS: ShellLink[] = [
  { href: "/student/dashboard", label: "Dashboard", exact: true },
  { href: "/student/profile", label: "Profile" },
  { href: "/assessment", label: "Assessments" },
  { href: "/student/messages", label: "Messages" },
  { href: "/jobs", label: "Jobs" },
];

/**
 * Student shell: the landing page's blurred nav bar over the Stratify
 * gradient, with Dashboard / Profile links and the signed-in student's
 * chip. Used by every /student page.
 */
export function StudentShell({ children }: { children: ReactNode }) {
  return (
    <AppShell wrapperClass="st-student" links={STUDENT_LINKS} roleLabel="Student">
      {children}
    </AppShell>
  );
}
