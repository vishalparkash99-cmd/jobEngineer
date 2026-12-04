import Link from "next/link";
import {
  ArrowRight,
  Bot,
  BriefcaseBusiness,
  CalendarCheck,
  Cpu,
  FileText,
  Mail,
  Radar,
  Send,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/guard";
import { getDailyApplicationUsage } from "@/lib/applications/service";
import { getProviderKey, getOrCreateProfile, getOrCreateSettings } from "@/lib/services/settings";
import { listProviderStatus } from "@/lib/services/settings";
import { MetricCard, PageHeader, SectionTitle, EmptyState } from "@/components/ui-blocks";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { JobCard } from "@/components/job-card";
import { ScoreRing } from "@/components/score-ring";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, truncate } from "@/lib/utils";

export const dynamic = "force-dynamic";

const LEVEL_STYLES: Record<string, string> = {
  info: "bg-sky-400",
  success: "bg-emerald-400",
  warn: "bg-amber-400",
  error: "bg-red-400",
};

export default async function OverviewPage() {
  const user = await requireUser();
  const [settings, profile, usage, providers] = await Promise.all([
    getOrCreateSettings(user.id),
    getOrCreateProfile(user.id),
    getDailyApplicationUsage(user.id),
    listProviderStatus(user.id),
  ]);
  const key = await getProviderKey(user.id, settings.aiProvider);

  const [
    totalJobs,
    activeJobs,
    relevantMatches,
    highMatches,
    submitted,
    emailApps,
    websiteApps,
    interviews,
    topMatches,
    recentActivity,
    statusCounts,
  ] = await Promise.all([
    prisma.job.count(),
    prisma.job.count({ where: { status: "ACTIVE" } }),
    prisma.jobMatch.count({ where: { userId: user.id, isRelevant: true } }),
    prisma.jobMatch.count({ where: { userId: user.id, overallScore: { gte: 85 } } }),
    prisma.application.count({ where: { userId: user.id, status: { in: ["SUBMITTED", "EMAIL_SENT", "INTERVIEW"] } } }),
    prisma.application.count({ where: { userId: user.id, method: "EMAIL", status: { in: ["EMAIL_SENT", "SUBMITTED", "INTERVIEW"] } } }),
    prisma.application.count({ where: { userId: user.id, method: "WEBSITE", status: { in: ["SUBMITTED", "EMAIL_SENT", "INTERVIEW"] } } }),
    prisma.application.count({ where: { userId: user.id, status: "INTERVIEW" } }),
    prisma.jobMatch.findMany({
      where: { userId: user.id, isRelevant: true },
      include: { job: true },
      orderBy: { overallScore: "desc" },
      take: 3,
    }),
    prisma.activityLog.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 }),
    prisma.application.groupBy({ by: ["status"], where: { userId: user.id }, _count: { _all: true } }),
  ]);

  const profileFields = [
    profile.fullName,
    profile.email,
    profile.phone,
    profile.currentLocation,
    profile.currentDesignation,
    profile.summary,
    profile.totalExperience !== null ? "yes" : "",
    profile.skills.length ? "yes" : "",
    Array.isArray(profile.experience) && profile.experience.length ? "yes" : "",
    profile.preferredLocations.length ? "yes" : "",
  ];
  const completion = Math.round((profileFields.filter(Boolean).length / profileFields.length) * 100);

  const statusMap = Object.fromEntries(statusCounts.map((row) => [row.status, row._count._all]));
  const agentReady = Boolean(key) && profile.skills.length > 0 && completion >= 50;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Command center"
        title={`Welcome back${user.name ? `, ${user.name.split(" ")[0]}` : ""}`}
        description="Your autonomous job agent at a glance — discovery, matching, documents and submissions."
        actions={
          <>
            <span className="inline-flex h-8 items-center gap-2 rounded-xl border border-border px-3 text-xs text-muted-foreground">
              <Cpu className="h-4 w-4" /> {settings.aiProvider} · {settings.aiModel || "default model"}
            </span>
            <Link href="/discover">
              <Button size="sm">
                <Radar className="h-4 w-4" /> Run discovery
              </Button>
            </Link>
          </>
        }
      />

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-primary/15 via-transparent to-sky-500/10" />
        <div className="relative grid gap-6 p-6 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={agentReady ? "success" : "warning"}>
                <span className={`h-1.5 w-1.5 rounded-full ${agentReady ? "bg-emerald-400" : "bg-amber-400"}`} />
                {agentReady ? "Agent ready" : "Setup needed"}
              </Badge>
              <Badge variant="outline">
                {settings.applicationMode.replace(/_/g, " ").toLowerCase()}
              </Badge>
              {settings.autoApplyEnabled && <Badge variant="primary">Auto-apply on</Badge>}
            </div>
            <h2 className="mt-4 max-w-xl text-2xl font-semibold tracking-tight">
              {agentReady
                ? "Your pipeline is live. Keep the quality bar high."
                : "Finish setup to activate the autonomous pipeline."}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              {agentReady
                ? `${activeJobs} active jobs tracked, ${relevantMatches} above your ${settings.minTechnicalMatch}% technical threshold. ${usage.remaining} application${usage.remaining === 1 ? "" : "s"} left today.`
                : "Add an AI key, complete your profile, and run discovery. Nothing is submitted without your chosen policy."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {!key && (
                <Link href="/settings/ai">
                  <Button size="sm" variant="secondary">
                    <Cpu className="h-4 w-4" /> Configure AI
                  </Button>
                </Link>
              )}
              {completion < 100 && (
                <Link href="/settings/preferences">
                  <Button size="sm" variant="secondary">
                    <Target className="h-4 w-4" /> Complete profile ({completion}%)
                  </Button>
                </Link>
              )}
              <Link href="/discover">
                <Button size="sm">
                  Discover jobs <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </div>

          <div className="flex items-center justify-between gap-5 rounded-2xl border border-border bg-black/20 p-5">
            <ScoreRing score={(usage.used / Math.max(usage.limit, 1)) * 100} label="today" size={92} strokeWidth={8} />
            <div className="flex-1">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Daily applications</div>
              <div className="mt-1 text-xl font-semibold">
                {usage.used} <span className="text-sm font-normal text-muted-foreground">/ {usage.limit}</span>
              </div>
              <Progress value={(usage.used / Math.max(usage.limit, 1)) * 100} className="mt-2" />
              <div className="mt-2 text-[11px] text-muted-foreground">
                {usage.remaining > 0 ? `${usage.remaining} remaining today` : "Limit reached — resets tomorrow"}
              </div>
              <div className="mt-1 text-[10px] text-muted-foreground/70">{usage.timezone}</div>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Jobs discovered" value={totalJobs} hint={`${activeJobs} active`} icon={<BriefcaseBusiness className="h-5 w-5" />} />
        <MetricCard label="Relevant matches" value={relevantMatches} hint={`${highMatches} above 85%`} accent="info" icon={<Sparkles className="h-5 w-5" />} />
        <MetricCard label="Applications sent" value={submitted} hint={`${emailApps} email · ${websiteApps} website`} accent="success" icon={<Send className="h-5 w-5" />} />
        <MetricCard label="Interviews" value={interviews} hint="Keep follow-ups warm" accent="warning" icon={<CalendarCheck className="h-5 w-5" />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <div>
          <SectionTitle
            action={
              <Link href="/jobs" className="text-xs text-[#a99fff] hover:text-white">
                View all matches
              </Link>
            }
          >
            Top opportunities
          </SectionTitle>
          {topMatches.length === 0 ? (
            <EmptyState
              title="No matches yet"
              description="Run discovery to pull jobs, then the deterministic engine will score them against your profile."
              action={
                <Link href="/discover">
                  <Button size="sm">
                    <Radar className="h-4 w-4" /> Discover jobs
                  </Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {topMatches.map((match) => (
                <JobCard key={match.id} job={match.job} match={match} />
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div>
            <SectionTitle
              action={
                <Link href="/activity" className="text-xs text-[#a99fff] hover:text-white">
                  All logs
                </Link>
              }
            >
              Live activity
            </SectionTitle>
            <Card className="divide-y divide-border">
              {recentActivity.length === 0 ? (
                <div className="p-5 text-sm text-muted-foreground">Activity will appear here as the agent runs.</div>
              ) : (
                recentActivity.map((log) => (
                  <div key={log.id} className="flex gap-3 p-4">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${LEVEL_STYLES[log.level] ?? "bg-sky-400"}`} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs leading-relaxed">{truncate(log.message, 120)}</div>
                      <div className="mt-1 flex items-center gap-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                        <span>{log.type}</span>
                        <span>·</span>
                        <span>{formatDate(log.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </Card>
          </div>

          <div>
            <SectionTitle>Pipeline</SectionTitle>
            <Card className="divide-y divide-border">
              {[
                { label: "Awaiting approval", value: statusMap.PENDING_SUBMISSION ?? 0, icon: Bot },
                { label: "Documents ready", value: statusMap.DOCUMENTS_GENERATED ?? 0, icon: FileText },
                { label: "Email sent", value: statusMap.EMAIL_SENT ?? 0, icon: Mail },
                { label: "Submitted", value: statusMap.SUBMITTED ?? 0, icon: TrendingUp },
              ].map((row) => (
                <div key={row.label} className="flex items-center justify-between p-4">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <row.icon className="h-4 w-4" /> {row.label}
                  </div>
                  <div className="text-sm font-semibold">{row.value}</div>
                </div>
              ))}
            </Card>
          </div>

          <div>
            <SectionTitle>Connected providers</SectionTitle>
            <Card className="p-4">
              <div className="space-y-2">
                {providers.map((provider) => (
                  <div key={provider.provider} className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground">{provider.label}</span>
                    {provider.configured ? (
                      <StatusBadge status={provider.selected ? "ACTIVE" : "DISCOVERED"} />
                    ) : (
                      <Link href="/settings/ai" className="text-[#a99fff] hover:text-white">
                        Configure
                      </Link>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
