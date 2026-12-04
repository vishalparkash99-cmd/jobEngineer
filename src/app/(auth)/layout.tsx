import { redirect } from "next/navigation";
import { Bot, FileCheck2, Radar, ShieldCheck, Sparkles, Zap } from "lucide-react";
import { getSessionUser } from "@/lib/auth/session";

const FEATURES = [
  { icon: Radar, title: "Continuous discovery", copy: "Pluggable adapters pull relevant jobs from public feeds." },
  { icon: Sparkles, title: "Transparent matching", copy: "Deterministic 5-factor scoring you can inspect and tune." },
  { icon: FileCheck2, title: "Tailored documents", copy: "Resume and cover letter built only from verified facts." },
  { icon: Bot, title: "Assisted applications", copy: "Email and browser workflows with human approval gates." },
];

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (user) redirect("/");

  return (
    <div className="flex min-h-screen">
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden border-r border-border p-12 lg:flex">
        <div className="absolute inset-0 grid-lines opacity-40" />
        <div className="relative">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-primary to-sky-500 shadow-lg shadow-primary/30">
              <Zap className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-lg font-semibold tracking-tight">JobPilot AI</div>
              <div className="text-xs text-muted-foreground">Autonomous career agent</div>
            </div>
          </div>
          <h1 className="mt-16 max-w-lg text-4xl font-semibold leading-[1.1] tracking-tight">
            Your job search, <span className="gradient-text">on autopilot</span> — with you in control.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-relaxed text-muted-foreground">
            Discover roles, score compatibility, tailor documents and submit applications through channels you
            explicitly authorize. Bring your own AI key. No lock-in.
          </p>
        </div>

        <div className="relative grid max-w-lg grid-cols-2 gap-3">
          {FEATURES.map((feature) => (
            <div key={feature.title} className="rounded-2xl border border-border bg-card/50 p-4">
              <feature.icon className="h-4 w-4 text-[#a99fff]" />
              <div className="mt-2 text-sm font-medium">{feature.title}</div>
              <div className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{feature.copy}</div>
            </div>
          ))}
        </div>

        <div className="relative flex items-center gap-2 text-[11px] text-muted-foreground">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
          Keys and OAuth tokens are encrypted at rest. You can disconnect and delete them at any time.
        </div>
      </div>

      <div className="flex w-full items-center justify-center p-6 lg:w-1/2">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </div>
  );
}
