// Stratify fonts, shared by every route layout except the homepage.
// Defined once here — the documented Next.js pattern is to keep font
// loaders in a shared module and import them from layouts — so the
// seven layouts don't each repeat the identical Plus_Jakarta_Sans +
// Manrope configuration. Loaded per-route (not in the root layout) so
// the homepage keeps its own typography untouched.
import { Manrope, Plus_Jakarta_Sans } from "next/font/google";

export const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-manrope",
  display: "swap",
});

/** The two font CSS-variable classes, for the layout wrapper div. */
export const fontVariables = `${jakarta.variable} ${manrope.variable}`;
