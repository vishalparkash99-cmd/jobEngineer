"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import {
  Bot,
  Cpu,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Radar,
  ScrollText,
  Send,
  SlidersHorizontal,
  Sparkles,
  X,
  Zap,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const NAV = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/discover", label: "Discover Jobs", icon: Radar },
  { href: "/jobs", label: "Matched Jobs", icon: Sparkles },
  { href: "/applications", label: "Applications", icon: Send },
  { href: "/resumes", label: "Resume Manager", icon: FileText },
  { href: "/settings/ai", label: "AI Configuration", icon: Cpu },
  { href: "/settings/preferences", label: "Job Preferences", icon: SlidersHorizontal },
  { href: "/settings/automation", label: "Automation Settings", icon: Bot },
  { href: "/activity", label: "Activity Logs", icon: ScrollText },
];

export function Sidebar({ user }: { user: { name: string | null; email: string } }) {
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  const content = (
    <div className="flex h-full flex-col">
      <Link href="/" className="flex items-center gap-3 px-5 py-6" onClick={() => setOpen(false)}>
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-sky-500 shadow-lg shadow-primary/30">
          <Zap className="h-5 w-5 text-white" />
        </div>
        <div>
          <div className="text-[15px] font-semibold tracking-tight">JobPilot AI</div>
          <div className="text-[11px] text-muted-foreground">Autonomous career agent</div>
        </div>
      </Link>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3">
        {NAV.map((item) => {
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors",
                active
                  ? "bg-primary/15 text-white shadow-[inset_0_0_0_1px_rgba(124,108,255,0.25)]"
                  : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
              )}
            >
              <Icon className={cn("h-[18px] w-[18px]", active ? "text-[#a99fff]" : "text-muted-foreground group-hover:text-foreground")} />
              {item.label}
              {active && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-border p-3">
        <div className="mb-2 flex items-center gap-3 rounded-xl bg-white/[0.03] px-3 py-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/20 text-xs font-semibold text-[#c7bfff]">
            {(user.name || user.email).slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium">{user.name || "Candidate"}</div>
            <div className="truncate text-[11px] text-muted-foreground">{user.email}</div>
          </div>
        </div>
        <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground" onClick={logout}>
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 border-r border-border bg-[#090b12]/90 backdrop-blur-xl lg:block">
        {content}
      </aside>

      <div className="sticky top-0 z-40 flex items-center justify-between border-b border-border bg-[#090b12]/90 px-4 py-3 backdrop-blur-xl lg:hidden">
        <Link href="/" className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-sky-500">
            <Zap className="h-4 w-4 text-white" />
          </div>
          <span className="text-sm font-semibold">JobPilot AI</span>
        </Link>
        <Button variant="ghost" size="icon" onClick={() => setOpen(true)} aria-label="Open navigation">
          <Menu className="h-5 w-5" />
        </Button>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={() => setOpen(false)} aria-label="Close" />
          <div className="absolute inset-y-0 left-0 w-72 border-r border-border bg-[#090b12]">
            <Button
              variant="ghost"
              size="icon"
              className="absolute right-3 top-3"
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </Button>
            {content}
          </div>
        </div>
      )}
    </>
  );
}
