import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import "../auth/auth.css";
import "../student/student.css";
import "./assessment.css";

export default function AssessmentLayout({ children }: { children: ReactNode }) {
  return <div className={fontVariables}>{children}</div>;
}
