import Link from "next/link";
import {
  ArrowRight,
  Bot,
  BriefcaseBusiness,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  Cpu,
  FileSearch,
  FileText,
  PauseCircle,
  PlayCircle,
  Radar,
  Send,
  ShieldCheck,
  Sparkles,
  Target,
  XCircle,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/guard";
import { getDailyApplicationUsage } from "@/lib/applications/service";
import { getProviderKey, getOrCreateProfile, getOrCreateSettings } from "@/lib/services/settings";
import { MetricCard, PageHeader, SectionTitle, EmptyState } from "@/components/ui-blocks";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { JobCard } from "@/components/job-card";
import { ScoreRing } from "@/components/score-ring";
import { formatDateTime, truncate } from "@/lib/utils";
import { getGmailStatus } from "@/lib/email/gmail";
import { AutopilotControls } from "@/components/autopilot-controls";

export const dynamic = "force-dynamic";

const LEVEL_STYLES: Record<string, string> = {
  info: "bg-sky-400",
  success: "bg-emerald-400",
  warn: "bg-amber-400",
  error: "bg-red-400",
};

export default async function OverviewPage() {
  const user = await requireUser();
  const settings = await getOrCreateSettings(user.id);
  const profile = await getOrCreateProfile(user.id);
  const usage = await getDailyApplicationUsage(user.id, settings);
  const gmail = await getGmailStatus(user.id);
  const key = await getProviderKey(user.id, settings.aiProvider);

  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const totalDiscovered = await prisma.job.count({ where: { status: "ACTIVE" } });
  const matchingJobs = await prisma.jobMatch.count({ where: { userId: user.id, isRelevant: true } });
  const statusGroups = await prisma.application.groupBy({
    by: ["status"],
    where: { userId: user.id },
    _count: { _all: true },
  });
  const processedToday = await prisma.application.count({
    where: {
      userId: user.id,
      updatedAt: { gte: since24h },
      status: { in: ["SUBMITTED", "EMAIL_SENT", "FAILED", "PENDING_SUBMISSION", "DOCUMENTS_GENERATED"] },
    },
  });
  const topMatches = await prisma.jobMatch.findMany({
    where: { userId: user.id, isRelevant: true },
    include: {
      job: {
        select: {
          id: true, title: true, company: true, location: true, remote: true, hybrid: true,
          employmentType: true, requiredExperience: true, requiredSkills: true,
          salaryMin: true, salaryMax: true, salaryCurrency: true, postedAt: true,
          isDemo: true, status: true, source: true,
        },
      },
    },
    orderBy: [{ overallScore: "desc" }, { updatedAt: "desc" }],
    take: 4,
  });
  const recentActivity = await prisma.activityLog.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    take: 10,
    select: { id: true, level: true, message: true, type: true, createdAt: true },
  });
  const lastDiscovery = await prisma.activityLog.findFirst({
    where: { userId: user.id, type: "discovery.run" },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  });
  const lastRun = await prisma.taskRun.findFirst({
    where: { userId: user.id, queue: { in: ["discovery", "application", "scheduler"] } },
    orderBy: { startedAt: "desc" },
    select: { startedAt: true },
  });
  const recentRuns = await prisma.automationRun.findMany({
    where: { userId: user.id },
    orderBy: { startedAt: "desc" },
    take: 5,
    select: {
      id: true,
      status: true,
      startedAt: true,
      workflow: true,
      application: { select: { job: { select: { title: true, company: true } } } },
    },
  });

  const statusCount = (statuses: string[]) =>
    statusGroups
      .filter((g) => statuses.includes(g.status))
      .reduce((sum, g) => sum + g._count._all, 0);

  const readyToApply = statusCount(["PENDING_SUBMISSION", "DOCUMENTS_GENERATED"]);
  const submittedCount = statusCount(["SUBMITTED", "EMAIL_SENT", "INTERVIEW"]);
  const interviews = statusCount(["INTERVIEW"]);
  const rejected = statusCount(["REJECTED"]);
  const failed = statusCount(["FAILED"]);

  const profileFields = [
    profile.fullName, profile.email, profile.phone, profile.currentLocation, profile.currentDesignation,
    profile.summary, profile.totalExperience !== null ? "yes" : "", profile.skills.length ? "yes" : "",
    Array.isArray(profile.experience) && profile.experience.length ? "yes" : "", profile.preferredLocations.length ? "yes" : "",
  ];
  const completion = Math.round((profileFields.filter(Boolean).length / profileFields.length) * 100);
  const agentReady = Boolean(key) && profile.skills.length > 0 && completion >= 50;

  const paused = Boolean(settings.automationPaused);
  const autoOn = settings.autoDiscoveryEnabled && !paused;
  const intervalHours = settings.discoveryIntervalHours ?? 6;
  const nextRun = lastDiscovery
    ? new Date(lastDiscovery.createdAt.getTime() + intervalHours * 3600_000)
    : null;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Command center"
        title={`Welcome back${user.name ? `, ${user.name.split(" ")[0]}` : ""}`}
        description="Your career pipeline, engineered — discovery, matching, documents, and applications in one place."
        actions={
          <>
            <span className="inline-flex h-8 items-center gap-2 rounded-xl border border-border px-3 text-xs text-muted-foreground">
              <Cpu className="h-4 w-4" /> {settings.aiProvider} · {settings.aiModel || "default model"}
            </span>
            <Link href="/discover">
              <Button size="sm"><Radar className="h-4 w-4" /> Run discovery</Button>
            </Link>
          </>
        }
      />

      <Card className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-primary/12 via-transparent to-transparent" />
        <div className="relative grid gap-6 p-6 lg:grid-cols-[1.4fr_1fr]">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant={agentReady ? "success" : "warning"}>
                <span className={`h-1.5 w-1.5 rounded-full ${agentReady ? "bg-emerald-400" : "bg-amber-400"}`} />
                {agentReady ? "Agent ready" : "Setup needed"}
              </Badge>
              <Badge variant={autoOn ? "primary" : "outline"}>
                {paused ? "Automation paused" : settings.autoDiscoveryEnabled ? "Automation active" : "Automation off"}
              </Badge>
              <Badge variant="outline">{settings.applicationMode.replace(/_/g, " ").toLowerCase()}</Badge>
              {gmail.connected && <Badge variant="success">Gmail connected</Badge>}
            </div>
            <h2 className="mt-4 max-w-xl text-2xl font-semibold tracking-tight">
              {agentReady ? "Your pipeline is live. Keep the quality bar high." : "Finish setup to activate the autonomous pipeline."}
            </h2>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              {agentReady
                ? `${matchingJobs} relevant matches above your threshold. ${usage.remaining} application${usage.remaining === 1 ? "" : "s"} left today.`
                : "Add an AI key, complete your profile, and run discovery. Nothing is submitted without your chosen policy."}
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {!key && <Link href="/settings/ai"><Button size="sm" variant="secondary"><Cpu className="h-4 w-4" /> Configure AI</Button></Link>}
              {completion < 100 && <Link href="/settings/preferences"><Button size="sm" variant="secondary"><Target className="h-4 w-4" /> Complete profile ({completion}%)</Button></Link>}
              <Link href="/settings/automation"><Button size="sm" variant="outline"><Bot className="h-4 w-4" /> Automation settings</Button></Link>
            </div>
          </div>
          <div className="flex items-center justify-between gap-5 rounded-2xl border border-border bg-foreground/[0.02] p-5">
            <ScoreRing score={(usage.used / Math.max(usage.limit, 1)) * 100} label="today" size={92} strokeWidth={8} />
            <div className="flex-1">
              <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Daily applications</div>
              <div className="mt-1 text-xl font-semibold">{usage.used} <span className="text-sm font-normal text-muted-foreground">/ {usage.limit}</span></div>
              <Progress value={(usage.used / Math.max(usage.limit, 1)) * 100} className="mt-2" />
              <div className="mt-2 text-[11px] text-muted-foreground">{usage.remaining > 0 ? `${usage.remaining} remaining today` : "Limit reached — resets tomorrow"}</div>
              <div className="mt-1 text-[10px] text-muted-foreground/70">{usage.timezone}</div>
            </div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-6">
        <MetricCard label="Jobs discovered" value={totalDiscovered} hint="Total in your pipeline" icon={<BriefcaseBusiness className="h-5 w-5" />} />
        <MetricCard label="Matching my profile" value={matchingJobs} hint="Above your threshold" accent="info" icon={<Sparkles className="h-5 w-5" />} />
        <MetricCard label="Ready to apply" value={readyToApply} hint="Documents / approval pending" accent="warning" icon={<FileText className="h-5 w-5" />} />
        <MetricCard label="Applications submitted" value={submittedCount} hint="Email + website submissions" accent="success" icon={<Send className="h-5 w-5" />} />
        <MetricCard label="Interviews" value={interviews} hint="Keep follow-ups warm" accent="primary" icon={<CalendarCheck className="h-5 w-5" />} />
        <MetricCard label="Rejected" value={rejected} hint={`${failed} failed`} accent="danger" icon={<XCircle className="h-5 w-5" />} />
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card className="p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Bot className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold">Autopilot status</h2>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">Background automation runs on the server. It can keep working when you are logged out.</p>
              </div>
              <AutopilotControls paused={paused} autoDiscoveryEnabled={settings.autoDiscoveryEnabled} />
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <div className="rounded-xl border border-border bg-foreground/[0.02] p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Status</div>
                <div className="mt-1 flex items-center gap-2 text-sm font-medium">
                  {paused ? <PauseCircle className="h-4 w-4 text-amber-500" /> : <PlayCircle className="h-4 w-4 text-emerald-500" />}
                  {paused ? "Paused" : autoOn ? "Running on schedule" : "Discovery disabled"}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-foreground/[0.02] p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Last execution</div>
                <div className="mt-1 text-sm font-medium">{formatDateTime(lastDiscovery?.createdAt ?? lastRun?.startedAt ?? null)}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{lastDiscovery ? "Last discovery run" : "No run recorded yet"}</div>
              </div>
              <div className="rounded-xl border border-border bg-foreground/[0.02] p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Next scheduled execution</div>
                <div className="mt-1 text-sm font-medium">{paused || !settings.autoDiscoveryEnabled ? "Not scheduled" : formatDateTime(nextRun)}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">Every {intervalHours}h · {settings.timezone}</div>
              </div>
              <div className="rounded-xl border border-border bg-foreground/[0.02] p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Jobs discovered</div>
                <div className="mt-1 text-sm font-medium">{totalDiscovered}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">{matchingJobs} relevant to your profile</div>
              </div>
              <div className="rounded-xl border border-border bg-foreground/[0.02] p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Applications processed</div>
                <div className="mt-1 text-sm font-medium">{processedToday}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">Last 24 hours</div>
              </div>
              <div className="rounded-xl border border-border bg-foreground/[0.02] p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Failed applications</div>
                <div className="mt-1 text-sm font-medium">{failed}</div>
                <div className="mt-0.5 text-[11px] text-muted-foreground">Review in Applications</div>
              </div>
            </div>
          </Card>

          <div>
            <SectionTitle action={<Link href="/jobs" className="text-xs text-primary hover:opacity-80">View all matches</Link>}>
              Top job matches
            </SectionTitle>
            {topMatches.length === 0 ? (
              <EmptyState
                title="No matches yet"
                description="Run discovery to pull jobs, then Job Engineer will score them against your profile."
                action={<Link href="/discover"><Button size="sm"><Radar className="h-4 w-4" /> Discover jobs</Button></Link>}
              />
            ) : (
              <div className="space-y-3">
                {topMatches.map((match) => <JobCard key={match.id} job={match.job} match={match} />)}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div>
            <SectionTitle action={<Link href="/activity" className="text-xs text-primary hover:opacity-80">All logs</Link>}>
              Recent activity
            </SectionTitle>
            <Card className="divide-y divide-border">
              {recentActivity.length === 0 ? (
                <div className="p-5 text-sm text-muted-foreground">Activity will appear here as Job Engineer runs.</div>
              ) : (
                recentActivity.map((log) => (
                  <div key={log.id} className="flex gap-3 p-4">
                    <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${LEVEL_STYLES[log.level] ?? "bg-sky-400"}`} />
                    <div className="min-w-0 flex-1">
                      <div className="text-xs leading-relaxed">{truncate(log.message, 140)}</div>
                      <div className="mt-1 flex items-center gap-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                        <span>{log.type}</span>
                        <span>·</span>
                        <span>{formatDateTime(log.createdAt)}</span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </Card>
          </div>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Execution history</h3>
              <span className="text-[11px] text-muted-foreground">Latest automation runs</span>
            </div>
            {recentRuns.length === 0 ? (
              <p className="text-xs text-muted-foreground">No automation runs yet.</p>
            ) : (
              <div className="space-y-2">
                {recentRuns.map((run) => (
                  <div key={run.id} className="flex items-center justify-between gap-3 rounded-lg border border-border/60 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{run.application?.job?.title ?? run.workflow}</p>
                      <p className="truncate text-[11px] text-muted-foreground">{run.application?.job?.company ?? "Automation"} · {formatDateTime(run.startedAt)}</p>
                    </div>
                    <Badge variant={run.status === "SUBMITTED" ? "success" : run.status === "FAILED" ? "danger" : "muted"}>{run.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <div className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="h-4 w-4 text-primary" /> Safety defaults</div>
            <ul className="mt-3 space-y-2 text-xs leading-relaxed text-muted-foreground">
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> Submissions respect your mode, daily limit, and threshold.</li>
              <li className="flex gap-2"><CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500" /> CAPTCHA/OTP/login walls pause automation for manual action.</li>
              <li className="flex gap-2"><Clock3 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" /> Use a hosted worker/cron for true always-on execution.</li>
            </ul>
          </Card>
        </div>
      </div>
    </div>
  );
}
