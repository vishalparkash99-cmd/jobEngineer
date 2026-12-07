import type { Metadata } from "next";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { DEFAULT_THEME, normalizeTheme } from "@/lib/theme";

export const metadata: Metadata = {
  title: "Job Engineer — Your career, engineered.",
  description:
    "Job Engineer discovers relevant roles, matches them to your profile, tailors your documents, and helps you apply with a transparent AI workflow.",
  applicationName: "Job Engineer",
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }],
    shortcut: ["/icon.svg"],
  },
};

async function getInitialTheme() {
  try {
    const { getSessionUser } = await import("@/lib/auth/session");
    const user = await getSessionUser();
    if (!user) return DEFAULT_THEME;
    const { prisma } = await import("@/lib/db");
    const settings = await prisma.appSettings.findUnique({ where: { userId: user.id }, select: { theme: true } });
    return normalizeTheme(settings?.theme);
  } catch {
    return DEFAULT_THEME;
  }
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const initialTheme = await getInitialTheme();
  return (
    <html lang="en" data-theme={initialTheme} suppressHydrationWarning>
      <body>
        <ThemeProvider initialTheme={initialTheme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
