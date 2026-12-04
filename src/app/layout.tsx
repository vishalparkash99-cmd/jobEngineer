import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "JobPilot AI — Autonomous Job Application Agent",
  description:
    "Discover, match, tailor and submit job applications with a transparent AI agent. Open source and bring-your-own-key.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
