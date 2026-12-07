import Link from "next/link";
import { Prisma } from "@prisma/client";
import { ChevronLeft, ChevronRight, Filter, Search, Sparkles } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/guard";
import { getOrCreateSettings } from "@/lib/services/settings";
import { PageHeader, EmptyState } from "@/components/ui-blocks";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { JobCard } from "@/components/job-card";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;

type SearchParams = Promise<{
  q?: string;
  min?: string;
  location?: string;
  remote?: string;
  all?: string;
  page?: string;
}>;

export default async function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const settings = await getOrCreateSettings(user.id);
  const params = await searchParams;

  const q = params.q?.trim() ?? "";
  const min = Math.max(0, Math.min(100, Number(params.min ?? settings.minOverallMatch) || 0));
  const location = params.location?.trim() ?? "";
  const remoteOnly = params.remote === "1";
  const showAll = params.all === "1";
  const page = Math.max(1, Number(params.page ?? 1) || 1);

  const jobFilter: Prisma.JobWhereInput = {
    status: "ACTIVE",
    ...(remoteOnly ? { remote: true } : {}),
    ...(location
      ? { OR: [{ location: { contains: location, mode: "insensitive" } }, { company: { contains: location, mode: "insensitive" } }] }
      : {}),
    ...(q
      ? {
          AND: [
            {
              OR: [
                { title: { contains: q, mode: "insensitive" } },
                { company: { contains: q, mode: "insensitive" } },
                { description: { contains: q, mode: "insensitive" } },
              ],
            },
          ],
        }
      : {}),
  };

  const where: Prisma.JobMatchWhereInput = {
    userId: user.id,
    ...(showAll ? {} : { isRelevant: true }),
    overallScore: { gte: min },
    job: jobFilter,
  };

  const total = await prisma.jobMatch.count({ where });
  const matches = await prisma.jobMatch.findMany({
    where,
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
    skip: (page - 1) * PAGE_SIZE,
    take: PAGE_SIZE,
  });

  const jobIds = matches.map((match) => match.jobId);
  const applications = jobIds.length
    ? await prisma.application.findMany({
        where: { userId: user.id, jobId: { in: jobIds } },
        select: { jobId: true, status: true },
      })
    : [];
  const applicationByJob = new Map(applications.map((application) => [application.jobId, application.status]));
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (updates: Record<string, string | undefined>) => {
    const next = new URLSearchParams();
    const base: Record<string, string | undefined> = {
      q,
      min: String(min),
      location,
      remote: remoteOnly ? "1" : "",
      all: showAll ? "1" : "",
      page: String(page),
    };
    for (const [key, value] of Object.entries({ ...base, ...updates })) {
      if (value) next.set(key, value);
    }
    return `/jobs?${next.toString()}`;
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Matching engine"
        title="Matched jobs"
        description="Deterministic scores across technical fit, experience, responsibilities, designation and location — every point is explainable."
        actions={
          <Badge variant="primary">
            <Sparkles className="h-3.5 w-3.5" /> {total} results
          </Badge>
        }
      />

      <Card className="p-4">
        <form method="get" className="grid gap-3 md:grid-cols-[1.4fr_1fr_0.7fr_auto_auto]">
          <div className="space-y-1.5">
            <Label htmlFor="q">Search</Label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input id="q" name="q" defaultValue={q} placeholder="Title, company, keyword" className="pl-9" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="location">Location / company</Label>
            <Input id="location" name="location" defaultValue={location} placeholder="Mohali, Remote…" />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="min">Min score</Label>
            <Input id="min" name="min" type="number" min={0} max={100} defaultValue={min} />
          </div>
          <div className="flex items-end gap-2 pb-0.5">
            <label className="flex h-10 items-center gap-2 rounded-xl border border-border bg-input px-3 text-xs">
              <input type="checkbox" name="remote" value="1" defaultChecked={remoteOnly} className="accent-[#7c6cff]" />
              Remote
            </label>
            <label className="flex h-10 items-center gap-2 rounded-xl border border-border bg-input px-3 text-xs">
              <input type="checkbox" name="all" value="1" defaultChecked={showAll} className="accent-[#7c6cff]" />
              All
            </label>
          </div>
          <div className="flex items-end gap-2 pb-0.5">
            <Button type="submit" size="sm" className="h-10">
              <Filter className="h-4 w-4" /> Apply
            </Button>
            <Link href="/jobs">
              <Button type="button" variant="ghost" size="sm" className="h-10">
                Reset
              </Button>
            </Link>
          </div>
        </form>
      </Card>

      {matches.length === 0 ? (
        <EmptyState
          title="No jobs match these filters"
          description="Lower the minimum score, include non-relevant matches, or run discovery to pull more roles."
          action={
            <Link href="/discover">
              <Button size="sm">Run discovery</Button>
            </Link>
          }
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {matches.map((match) => (
            <JobCard
              key={match.id}
              job={match.job}
              match={match}
              applicationStatus={applicationByJob.get(match.jobId) ?? null}
            />
          ))}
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
