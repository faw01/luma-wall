import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Geist } from "next/font/google";
import "./globals.css";
const display = Geist({ subsets: ["latin"], variable: "--font-display", display: "swap" });
export const metadata: Metadata = {
  title: "Grokbot Meetup Kuala Lumpur",
  robots: { index: false, follow: false },
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en" className={`${display.variable} h-full`}><body className="h-full overflow-hidden antialiased">{children}</body></html>;
}
