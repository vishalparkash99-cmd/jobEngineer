import Link from "next/link";
import { Prisma } from "@prisma/client";
import { ChevronLeft, ChevronRight, ScrollText, Search } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/guard";
import { PageHeader, EmptyState } from "@/components/ui-blocks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatDateTime } from "@/lib/utils";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

const LEVELS = [
  { value: "", label: "All levels" },
  { value: "success", label: "Success" },
  { value: "info", label: "Info" },
  { value: "warn", label: "Warnings" },
  { value: "error", label: "Errors" },
];

const LEVEL_VARIANT: Record<string, "success" | "info" | "warning" | "danger" | "muted"> = {
  success: "success",
  info: "info",
  warn: "warning",
  error: "danger",
};

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ level?: string; q?: string; page?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const level = params.level ?? "";
  const q = params.q?.trim() ?? "";
  const page = Math.max(1, Number(params.page ?? 1) || 1);

  const where: Prisma.ActivityLogWhereInput = {
    userId: user.id,
    ...(level ? { level } : {}),
    ...(q
      ? {
          OR: [
            { message: { contains: q, mode: "insensitive" } },
            { type: { contains: q, mode: "insensitive" } },
          ],
        }
      : {}),
  };

  const [total, logs, runs] = await Promise.all([
    prisma.activityLog.count({ where }),
    prisma.activityLog.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.automationRun.findMany({
      where: { userId: user.id },
      include: { application: { include: { job: { select: { title: true, company: true } } } } },
      orderBy: { startedAt: "desc" },
      take: 6,
    }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ level, q, page: String(page), ...updates })) {
      if (value) next.set(key, value);
    }
    return `/activity?${next.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Observability"
        title="Activity logs"
        description="A complete audit trail of discovery, matching, document generation, emails and browser workflows."
        actions={<Badge variant="outline">{total} entries</Badge>}
      />

      <div className="grid gap-6 xl:grid-cols-[1.8fr_1fr]">
        <div className="space-y-4">
          <Card className="p-3">
            <form method="get" className="flex flex-wrap gap-2">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input name="q" defaultValue={q} placeholder="Search messages or event types" className="pl-9" />
              </div>
              <select
                name="level"
                defaultValue={level}
                className="h-10 rounded-xl border border-border bg-input px-3 text-sm focus:border-primary/60 focus:outline-none"
              >
                {LEVELS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <Button type="submit" variant="outline" size="sm" className="h-10">
                Filter
              </Button>
            </form>
          </Card>

          {logs.length === 0 ? (
            <EmptyState
              title="No activity recorded yet"
              description="Run discovery or generate documents and events will appear here in real time."
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="divide-y divide-border">
                {logs.map((log) => (
                  <div key={log.id} className="flex gap-3 p-4">
                    <div className="mt-0.5">
                      <Badge variant={LEVEL_VARIANT[log.level] ?? "muted"}>{log.level}</Badge>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs leading-relaxed">{log.message}</div>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] uppercase tracking-wide text-muted-foreground">
                        <span className="rounded bg-white/5 px-1.5 py-0.5">{log.type}</span>
                        <span>{formatDateTime(log.createdAt)}</span>
                        {log.jobId && (
                          <Link href={`/jobs/${log.jobId}`} className="text-[#a99fff] hover:text-white">
                            job
                          </Link>
                        )}
                        {log.applicationId && (
                          <Link href="/applications" className="text-[#a99fff] hover:text-white">
                            application
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>
                Page {page} of {totalPages}
              </span>
              <div className="flex gap-2">
                {page > 1 && (
                  <Link href={href({ page: String(page - 1) })}>
                    <Button variant="outline" size="sm">
                      <ChevronLeft className="h-4 w-4" /> Newer
                    </Button>
                  </Link>
                )}
                {page < totalPages && (
                  <Link href={href({ page: String(page + 1) })}>
                    <Button variant="outline" size="sm">
                      Older <ChevronRight className="h-4 w-4" />
                    </Button>
                  </Link>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ScrollText className="h-4 w-4 text-[#a99fff]" /> Recent browser runs
          </div>
          {runs.length === 0 ? (
            <Card className="p-5 text-xs text-muted-foreground">
              No automated browser runs yet. Website applications will appear here with step-by-step results.
            </Card>
          ) : (
            runs.map((run) => (
              <Card key={run.id} className="p-4">
                <div className="flex items-center justify-between">
                  <Badge variant={run.status === "submitted" ? "success" : run.status === "paused" ? "warning" : run.status === "failed" ? "danger" : "info"}>
                    {run.status}
                  </Badge>
                  <span className="text-[10px] text-muted-foreground">{formatDateTime(run.startedAt)}</span>
                </div>
                <div className="mt-2 text-xs font-medium">{run.application.job.title}</div>
                <div className="text-[11px] text-muted-foreground">
                  {run.application.job.company} · {run.workflow}
                </div>
                {run.error && <div className="mt-1 text-[11px] text-red-300">{run.error}</div>}
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
