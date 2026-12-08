import type { Metadata } from "next";
import { AuthProvider } from "@/lib/auth-context";
import "./globals.css";

export const metadata: Metadata = {
  title: "GroundTruth AI — Don't Just Claim Skills. Prove Them.",
  description:
    "AI-verified talent marketplace. GitHub repository analysis, personalized coding challenges with visible and hidden tests, and code-grounded AI interviews — one competency profile built on proof, not claims.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
