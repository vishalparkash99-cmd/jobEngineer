import Link from "next/link";
import { Prisma } from "@prisma/client";
import { ChevronLeft, ChevronRight, Search, Send } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/guard";
import { getOrCreateSettings } from "@/lib/services/settings";
import { PageHeader, EmptyState } from "@/components/ui-blocks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ApplicationRow } from "@/components/application-row";
import { SUBMITTED_STATUSES } from "@/lib/applications/service";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

const FILTERS = [
  { value: "", label: "All" },
  { value: "PENDING_SUBMISSION", label: "Needs approval" },
  { value: "DOCUMENTS_GENERATED", label: "Drafts" },
  { value: "SUBMITTED", label: "Submitted" },
  { value: "EMAIL_SENT", label: "Emailed" },
  { value: "INTERVIEW", label: "Interviews" },
  { value: "REJECTED", label: "Rejected" },
  { value: "FAILED", label: "Failed" },
];

type SearchParams = Promise<{ status?: string; q?: string; page?: string }>;

export default async function ApplicationsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const settings = await getOrCreateSettings(user.id);
  const params = await searchParams;
  const status = params.status?.toUpperCase() ?? "";
  const q = params.q?.trim() ?? "";
  const page = Math.max(1, Number(params.page ?? 1) || 1);

  const where: Prisma.ApplicationWhereInput = {
    userId: user.id,
    ...(status ? { status: status as never } : {}),
    ...(q
      ? {
          job: {
            OR: [
              { title: { contains: q, mode: "insensitive" } },
              { company: { contains: q, mode: "insensitive" } },
            ],
          },
        }
      : {}),
  };

  const total = await prisma.application.count({ where });
  const applications = await prisma.application.findMany({
    where,
    include: {
      job: true,
      resumeDocument: { select: { id: true, type: true, format: true, version: true } },
      coverDocument: { select: { id: true, type: true, format: true, version: true } },
    },
    orderBy: [{ updatedAt: "desc" }],
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });
  const allCounts = await prisma.application.groupBy({
    by: ["status"],
    where: { userId: user.id },
    _count: { _all: true },
  });

  const jobIds = applications.map((a) => a.jobId);
  const matches = jobIds.length
    ? await prisma.jobMatch.findMany({
        where: { userId: user.id, jobId: { in: jobIds } },
        select: { jobId: true, overallScore: true },
      })
    : [];
  const scoreByJob = new Map(matches.map((match) => [match.jobId, match.overallScore]));
  const counts = Object.fromEntries(allCounts.map((row) => [row.status, row._count._all]));
  const submittedTotal = SUBMITTED_STATUSES.reduce((acc, key) => acc + (counts[key] ?? 0), 0);
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const href = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    for (const [key, value] of Object.entries({ status, q, page: String(page), ...updates })) {
      if (value) next.set(key, value);
    }
    return `/applications?${next.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Applications"
        title="Application tracker"
        description="Approve, submit, and track every application through your private pipeline."
        actions={<Badge variant="success">{submittedTotal} sent</Badge>}
      />

      <div className="grid gap-3 sm:grid-cols-4">
        {[
          { label: "Total", value: allCounts.reduce((acc, row) => acc + row._count._all, 0) },
          { label: "Needs approval", value: counts.PENDING_SUBMISSION ?? 0 },
          { label: "Sent", value: submittedTotal },
          { label: "Interviews", value: counts.INTERVIEW ?? 0 },
        ].map((stat) => (
          <Card key={stat.label} className="p-4">
            <div className="text-[11px] uppercase tracking-wider text-muted-foreground">{stat.label}</div>
            <div className="mt-1 text-xl font-semibold">{stat.value}</div>
          </Card>
        ))}
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((filter) => {
            const active = status === filter.value;
            return (
              <Link
                key={filter.label}
                href={href({ status: filter.value, page: "1" })}
                className={`rounded-full border px-3 py-1.5 text-[11px] transition-colors ${
                  active
                    ? "border-primary/40 bg-primary/15 text-white"
                    : "border-border bg-white/[0.02] text-muted-foreground hover:text-foreground"
                }`}
              >
                {filter.label}
              </Link>
            );
          })}
        </div>
        <form method="get" className="flex gap-2">
          {status && <input type="hidden" name="status" value={status} />}
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input name="q" defaultValue={q} placeholder="Search role or company" className="w-64 pl-9" />
          </div>
          <Button type="submit" variant="outline" size="sm" className="h-10">
            Search
          </Button>
        </form>
      </div>

      {applications.length === 0 ? (
        <EmptyState
          title="No applications here yet"
          description="Match a job and generate tailored documents to create an application record, then approve it for submission."
          action={
            <Link href="/jobs">
              <Button size="sm">
                <Send className="h-4 w-4" /> Browse matches
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {applications.map((application) => {
            const documents = [application.resumeDocument, application.coverDocument].filter(
              (doc): doc is NonNullable<typeof doc> => Boolean(doc),
            );
            const canSubmit =
              settings.applicationMode !== "DRAFT_ONLY" &&
              documents.length >= 2 &&
              ["PENDING_SUBMISSION", "DOCUMENTS_GENERATED", "MATCHED"].includes(application.status);
            return (
              <ApplicationRow
                key={application.id}
                application={{
                  id: application.id,
                  jobId: application.jobId,
                  status: application.status,
                  method: application.method,
                  recipient: application.recipient,
                  recruiterEmail: application.recruiterEmail,
                  appliedAt: application.appliedAt,
                  followUpAt: application.followUpAt,
                  notes: application.notes,
                  failureReason: application.failureReason,
                  confirmation: application.confirmation,
                }}
                job={{
                  title: application.job.title,
                  company: application.job.company,
                  applicationUrl: application.job.applicationUrl,
                  applyEmail: application.job.applyEmail,
                }}
                documents={documents.map((doc) => ({
                  id: doc.id,
                  type: doc.type,
                  format: doc.format,
                  version: doc.version,
                }))}
                score={scoreByJob.get(application.jobId) ?? null}
                applicationMode={settings.applicationMode}
                canSubmit={canSubmit}
              />
            );
          })}
        </div>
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
                  <ChevronLeft className="h-4 w-4" /> Previous
                </Button>
              </Link>
            )}
            {page < totalPages && (
              <Link href={href({ page: String(page + 1) })}>
                <Button variant="outline" size="sm">
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
