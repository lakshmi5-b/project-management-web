import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

/**
 * One family for the whole UI (frontend-design plan): Hanken Grotesk, slightly narrow, crisp at
 * 13–14px, with real tabular figures for codes, counts and dates.
 *
 * Self-hosted as a WOFF2 variable font (weights 100–900, Latin subset) in ./fonts, so pages don't
 * depend on Google Fonts at build or run time. Licence: SIL Open Font License (./fonts/HankenGrotesk-OFL.txt).
 */
const hanken = localFont({
  src: "./fonts/HankenGrotesk-Variable-latin.woff2",
  weight: "100 900",
  style: "normal",
  display: "swap",
  variable: "--font-hanken",
});

export const metadata: Metadata = {
  title: { default: "Aapmor PMT", template: "%s · Aapmor PMT" },
  description: "Aapmor project management tool",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${hanken.variable} h-full`} suppressHydrationWarning>
      <body className="h-full">{children}</body>
    </html>
  );
}
