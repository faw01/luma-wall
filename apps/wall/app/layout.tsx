import type { Metadata } from "next";
import { Geist } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const display = Geist({
  display: "swap",
  subsets: ["latin"],
  variable: "--font-display",
});
export const metadata: Metadata = {
  robots: { follow: false, index: false },
  title: "Grokbot Meetup Kuala Lumpur",
};
export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html className={`${display.variable} h-full`} lang="en">
      <body className="h-full overflow-hidden antialiased">{children}</body>
    </html>
  );
}
