import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import "./auth.css";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className={fontVariables}>{children}</div>;
}
