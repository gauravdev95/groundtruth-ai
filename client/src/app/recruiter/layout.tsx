import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import "../auth/auth.css";
import "../student/student.css";
import "./recruiter.css";

// Shared panels/grids/buttons come from student.css; recruiter.css only
// adds the .st-recruiter page base.
export default function RecruiterLayout({ children }: { children: ReactNode }) {
  return <div className={fontVariables}>{children}</div>;
}
