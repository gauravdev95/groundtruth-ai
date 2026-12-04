import type { ReactNode } from "react";
import { fontVariables } from "@/lib/fonts";
import "../auth/auth.css";

export default function AccountLayout({ children }: { children: ReactNode }) {
  return <div className={fontVariables}>{children}</div>;
}
