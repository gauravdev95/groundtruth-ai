import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import "../auth/auth.css";
import "../student/student.css";

// The public job board shares the landing page's panel styles without
// touching the homepage.
export default function JobsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={fontVariables}>
      <div className="st-student">{children}</div>
    </div>
  );
}
