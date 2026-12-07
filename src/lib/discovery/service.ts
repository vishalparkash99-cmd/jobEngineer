import { prisma } from "@/lib/db";
import { getAdapter, getAdapters } from "@/lib/discovery";
import { normalizeJob } from "@/lib/discovery/normalize";
import type { DiscoveryResult, JobSourceAdapter, RawJob } from "@/lib/discovery/types";
import { env } from "@/lib/env";
import { getOrCreateSettings } from "@/lib/services/settings";
import { logActivity } from "@/lib/activity";
import { getRssFeeds } from "@/lib/discovery/adapters/rss";

function isUniqueConstraintError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "P2002"
  );
}

export type DiscoveryOptions = {
  userId: string;
  sources?: string[];
  query?: string;
  limitPerSource?: number;
  includeDemo?: boolean;
};

export async function runDiscovery(options: DiscoveryOptions): Promise<{
  results: DiscoveryResult[];
  jobIds: string[];
}> {
  const settings = await getOrCreateSettings(options.userId);
  const configured = options.sources?.length ? options.sources : settings.discoverySources;
  const includeDemo = options.includeDemo ?? env.demoMode;
  const sourceIds = Array.from(new Set([...configured, ...(includeDemo ? ["demo"] : [])]));

  const adapters: JobSourceAdapter[] = sourceIds
    .map((id) => getAdapter(id))
    .filter((adapter): adapter is JobSourceAdapter => Boolean(adapter));

  const limitPerSource = Math.min(Math.max(options.limitPerSource ?? 30, 1), 100);
  const results: DiscoveryResult[] = [];
  const jobIds: string[] = [];

  for (const adapter of adapters) {
    const result: DiscoveryResult = {
      source: adapter.id,
      fetched: 0,
      inserted: 0,
      updated: 0,
      duplicates: 0,
      errors: [],
    };

    try {
      if (adapter.id === "rss" && getRssFeeds().length === 0) {
        result.errors.push("No RSS feeds configured (RSS_FEEDS).");
        results.push(result);
        continue;
      }
      if (adapter.id === "careers" && !process.env.CAREERS_URLS) {
        result.errors.push("No careers pages configured (CAREERS_URLS).");
        results.push(result);
        continue;
      }

      const rawJobs = await adapter.discover({
        limit: limitPerSource,
        query: options.query,
        userAgent: env.discoveryUserAgent,
        appUrl: env.appUrl,
        demoMode: includeDemo,
        logger: (message, meta) => {
          console.warn(`[discovery:${adapter.id}] ${message}`, meta ?? {});
        },
      });
      result.fetched = rawJobs.length;

      for (const raw of rawJobs) {
        try {
          const normalized = normalizeJob(raw);
          if (settings.blacklistedCompanies.some(
            (company) => company.trim().toLowerCase() === normalized.company.trim().toLowerCase(),
          )) {
            result.duplicates += 1;
            continue;
          }
          const preferredCompanies = ((settings as { preferredCompanies?: string[] }).preferredCompanies ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean);
          // preferredCompanies is a soft preference (not a hard filter) to avoid hiding opportunities.

          const targetTitles = ((settings as { targetJobTitles?: string[] }).targetJobTitles ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);
          if (targetTitles.length > 0) {
            const title = normalized.title.toLowerCase();
            const matchesTitle = targetTitles.some((t) => title.includes(t) || t.includes(title));
            if (!matchesTitle) {
              result.duplicates += 1;
              continue;
            }
          }

          const workMode = ((settings as { workMode?: string }).workMode ?? "ANY").toUpperCase();
          if (workMode === "REMOTE" && !normalized.remote) { result.duplicates += 1; continue; }
          if (workMode === "HYBRID" && !normalized.hybrid) { result.duplicates += 1; continue; }
          if (workMode === "ONSITE" && (normalized.remote || normalized.hybrid)) { result.duplicates += 1; continue; }

          const minSalary = (settings as { minSalary?: number | null }).minSalary;
          if (typeof minSalary === "number" && minSalary > 0) {
            const jobMax = normalized.salaryMax ?? normalized.salaryMin ?? null;
            if (jobMax !== null && jobMax < minSalary) {
              result.duplicates += 1;
              continue;
            }
          }

          if (settings.maxJobAgeDays > 0 && normalized.postedAt) {
            const ageDays = (Date.now() - normalized.postedAt.getTime()) / 86_400_000;
            if (ageDays > settings.maxJobAgeDays) {
              result.duplicates += 1;
              continue;
            }
          }

          const saved = await persistJob(normalized);
          if (saved.outcome === "inserted") {
            result.inserted += 1;
            jobIds.push(saved.id);
          } else if (saved.outcome === "updated") {
            result.updated += 1;
            jobIds.push(saved.id);
          } else {
            result.duplicates += 1;
          }
        } catch (error) {
          result.errors.push(
            `Failed to persist "${raw.title}": ${error instanceof Error ? error.message : String(error)}`,
          );
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      result.errors.push(message);
      console.error(`[discovery:${adapter.id}]`, message);
    }

    results.push(result);
    await logActivity({
      userId: options.userId,
      type: "discovery.source",
      level: result.errors.length ? "warn" : "success",
      message: `${adapter.name}: ${result.inserted} new, ${result.updated} updated, ${result.duplicates} skipped`,
      meta: result as unknown as Record<string, unknown>,
    });
  }

  await prisma.$transaction([
    prisma.job.updateMany({
      where: {
        status: "ACTIVE",
        applicationDeadline: { lt: new Date() },
      },
      data: { status: "EXPIRED" },
    }),
  ]);

  const totalNew = results.reduce((acc, r) => acc + r.inserted, 0);
  await logActivity({
    userId: options.userId,
    type: "discovery.run",
    level: "success",
    message: `Discovery run finished with ${totalNew} new job${totalNew === 1 ? "" : "s"}`,
    meta: { results },
  });

  return { results, jobIds: Array.from(new Set(jobIds)) };
}

async function persistJob(
  normalized: ReturnType<typeof normalizeJob>,
): Promise<{ id: string; outcome: "inserted" | "updated" | "duplicate" }> {
  const data = {
    source: normalized.source,
    externalId: normalized.externalId,
    fingerprint: normalized.fingerprint,
    title: normalized.title,
    company: normalized.company,
    description: normalized.description,
    location: normalized.location,
    remote: normalized.remote,
    hybrid: normalized.hybrid,
    employmentType: normalized.employmentType,
    requiredExperience: normalized.requiredExperience,
    requiredSkills: normalized.requiredSkills,
    preferredSkills: normalized.preferredSkills,
    salaryMin: normalized.salaryMin ?? undefined,
    salaryMax: normalized.salaryMax ?? undefined,
    salaryCurrency: normalized.salaryCurrency,
    postedAt: normalized.postedAt,
    applicationDeadline: normalized.applicationDeadline,
    applicationUrl: normalized.applicationUrl,
    applyEmail: normalized.applyEmail,
    status: normalized.status,
    isDemo: normalized.isDemo ?? false,
    raw: normalized.raw ? (normalized.raw as object) : undefined,
  };

  const existingByExternal = await prisma.job.findUnique({
    where: { source_externalId: { source: normalized.source, externalId: normalized.externalId } },
    select: { id: true, description: true },
  });
  if (existingByExternal) {
    await prisma.job.update({
      where: { id: existingByExternal.id },
      data: {
        ...data,
        description:
          normalized.description.length > existingByExternal.description.length
            ? normalized.description
            : existingByExternal.description,
      },
    });
    return { id: existingByExternal.id, outcome: "updated" };
  }

  const existingByFingerprint = await prisma.job.findUnique({
    where: { fingerprint: normalized.fingerprint },
    select: { id: true },
  });
  if (existingByFingerprint) {
    return { id: existingByFingerprint.id, outcome: "duplicate" };
  }

  try {
    const created = await prisma.job.create({ data });
    return { id: created.id, outcome: "inserted" };
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      const existing = await prisma.job.findFirst({
        where: {
          OR: [{ fingerprint: normalized.fingerprint }, { source: normalized.source, externalId: normalized.externalId }],
        },
        select: { id: true },
      });
      if (existing) return { id: existing.id, outcome: "duplicate" };
    }
    throw error;
  }
}

export function availableAdapters() {
  return getAdapters();
}
