import { prisma } from "@/lib/db";
import { matchJob, type ExperienceItem, type MatchProfile, type ProjectItem } from "@/lib/matching/engine";
import { getOrCreateProfile, getOrCreateSettings } from "@/lib/services/settings";
import { logActivity } from "@/lib/activity";

export function buildMatchProfile(input: {
  skills: string[];
  totalExperience: number | null;
  currentDesignation: string | null;
  summary: string | null;
  experience: unknown;
  projects: unknown;
  preferredLocations: string[];
  currentLocation: string | null;
  relocationReady: boolean;
}): MatchProfile {
  return {
    skills: input.skills,
    totalExperience: input.totalExperience,
    currentDesignation: input.currentDesignation,
    summary: input.summary,
    experience: Array.isArray(input.experience) ? (input.experience as ExperienceItem[]) : [],
    projects: Array.isArray(input.projects) ? (input.projects as ProjectItem[]) : [],
    preferredLocations: input.preferredLocations,
    currentLocation: input.currentLocation,
    relocationReady: input.relocationReady,
  };
}

function asExperience(value: unknown): ExperienceItem[] {
  return Array.isArray(value) ? (value as ExperienceItem[]) : [];
}

function asProjects(value: unknown): ProjectItem[] {
  return Array.isArray(value) ? (value as ProjectItem[]) : [];
}

export async function runMatchingForUser(
  userId: string,
  opts: { jobIds?: string[]; limit?: number } = {},
) {
  const [profileRecord, settings] = await Promise.all([
    getOrCreateProfile(userId),
    getOrCreateSettings(userId),
  ]);

  const settingsAny = settings as typeof settings & {
    preferredTechnologies?: string[];
    preferredCompanies?: string[];
    targetJobTitles?: string[];
    minExperience?: number | null;
  };

  const mergedSkills = Array.from(new Set([
    ...profileRecord.skills,
    ...(settingsAny.preferredTechnologies ?? []),
  ].map((s) => s.trim()).filter(Boolean)));

  const profile = buildMatchProfile({
    skills: mergedSkills,
    totalExperience: profileRecord.totalExperience,
    currentDesignation: profileRecord.currentDesignation,
    summary: profileRecord.summary,
    experience: asExperience(profileRecord.experience),
    projects: asProjects(profileRecord.projects),
    preferredLocations: profileRecord.preferredLocations,
    currentLocation: profileRecord.currentLocation,
    relocationReady: profileRecord.relocationReady,
  });

  const jobs = await prisma.job.findMany({
    where: {
      status: "ACTIVE",
      ...(opts.jobIds?.length ? { id: { in: opts.jobIds } } : {}),
    },
    orderBy: { discoveredAt: "desc" },
    take: opts.jobIds?.length ? undefined : Math.min(opts.limit ?? 500, 1000),
  });

  let relevant = 0;
  let exact = 0;
  const relevantJobIds: string[] = [];

  const preferredCompanies = new Set((settingsAny.preferredCompanies ?? []).map((c) => c.trim().toLowerCase()).filter(Boolean));
  const targetTitles = (settingsAny.targetJobTitles ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);

  for (const job of jobs) {
    // If user configured target titles, only score jobs that match them.
    if (targetTitles.length > 0) {
      const title = job.title.toLowerCase();
      if (!targetTitles.some((t) => title.includes(t) || t.includes(title))) continue;
    }

    const result = matchJob(profile, job, {
      minTechnicalMatch: settings.minTechnicalMatch,
      minOverallMatch: settings.minOverallMatch,
    });
    // Soft boost: preferred company nudges score slightly (never bypasses relevance gates).
    if (preferredCompanies.has(job.company.trim().toLowerCase()) && result.isRelevant) {
      result.overallScore = Math.min(100, result.overallScore + 3);
      result.explanation.scoreBreakdown.preferenceBoost = { score: 3, weight: 0, contribution: 3 };
      result.explanation.whySuitable = [...result.explanation.whySuitable, "Preferred company."].slice(0, 6);
    }

    await prisma.jobMatch.upsert({
      where: { userId_jobId: { userId, jobId: job.id } },
      create: {
        userId,
        jobId: job.id,
        technicalScore: result.technicalScore,
        experienceScore: result.experienceScore,
        roleScore: result.roleScore,
        locationScore: result.locationScore,
        overallScore: result.overallScore,
        isRelevant: result.isRelevant,
        matchedSkills: result.matchedSkills,
        missingSkills: result.missingSkills,
        explanation: result.explanation,
        engineVersion: "1.0.0",
      },
      update: {
        technicalScore: result.technicalScore,
        experienceScore: result.experienceScore,
        roleScore: result.roleScore,
        locationScore: result.locationScore,
        overallScore: result.overallScore,
        isRelevant: result.isRelevant,
        matchedSkills: result.matchedSkills,
        missingSkills: result.missingSkills,
        explanation: result.explanation,
      },
    });

    if (result.isRelevant) {
      relevant += 1;
      relevantJobIds.push(job.id);
      await prisma.application.upsert({
        where: { userId_jobId: { userId, jobId: job.id } },
        create: {
          userId,
          jobId: job.id,
          status: "MATCHED",
          idempotencyKey: `match:${userId}:${job.id}`,
        },
        update: {},
      });
      exact += 1;
    }
  }

  await logActivity({
    userId,
    type: "matching.run",
    level: "success",
    message: `Matched ${jobs.length} jobs, ${relevant} above threshold`,
    meta: { total: jobs.length, relevant, profileSkills: profile.skills.length },
  });

  return { evaluated: jobs.length, relevant, relevantJobIds };
}

export async function getMatchForUser(userId: string, jobId: string) {
  return prisma.jobMatch.findUnique({ where: { userId_jobId: { userId, jobId } } });
}
