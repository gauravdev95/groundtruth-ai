import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import "../auth/auth.css";
import "./student.css";

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <div className={fontVariables}>{children}</div>;
}
