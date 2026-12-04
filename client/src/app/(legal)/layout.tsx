import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import "../auth/auth.css";
import "./legal.css";

export default function LegalLayout({ children }: { children: ReactNode }) {
  return <div className={fontVariables}>{children}</div>;
}
