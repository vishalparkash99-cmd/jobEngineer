import type { Job } from "bullmq";
import { prisma } from "@/lib/db";
import { QUEUE_NAMES, enqueue, enqueueApplication, enqueueDocumentGeneration, enqueueFollowUp, enqueueMatching } from "@/lib/queue/queues";
import { runDiscovery } from "@/lib/discovery/service";
import { runMatchingForUser } from "@/lib/matching/service";
import { generateDocumentsForJob } from "@/lib/documents/generate";
import { finalizeDocumentsForJob } from "@/lib/applications/finalize";
import { submitApplication } from "@/lib/applications/service";
import { logActivity, recordTaskFinish, recordTaskStart } from "@/lib/activity";
import { extractSkills } from "@/lib/discovery/skills";
import { getRssFeeds } from "@/lib/discovery/adapters/rss";
import { notifyUser } from "@/lib/notifications";
import { getOrCreateSettings } from "@/lib/services/settings";

type TaskContext = { queue: string; job: Job; userId?: string | null };

async function withTask<T>(ctx: TaskContext, fn: () => Promise<T>): Promise<T> {
  const task = await recordTaskStart({
    userId: ctx.userId,
    queue: ctx.queue,
    taskId: ctx.job.id,
    meta: { name: ctx.job.name },
  });
  try {
    const result = await fn();
    await recordTaskFinish(task?.id ?? null, "completed");
    return result;
  } catch (error) {
    await recordTaskFinish(task?.id ?? null, "failed", error instanceof Error ? error.message : String(error));
    throw error;
  }
}

export async function handleDiscovery(job: Job) {
  const data = job.data as {
    userId: string;
    includeDemo?: boolean;
    query?: string;
    sources?: string[];
    manual?: boolean;
  };
  return withTask({ queue: QUEUE_NAMES.discovery, job, userId: data.userId }, async () => {
    const result = await runDiscovery({
      userId: data.userId,
      includeDemo: data.includeDemo,
      query: data.query,
      sources: data.sources,
    });
    if (result.jobIds.length > 0) {
      await enqueue(
        QUEUE_NAMES.normalization,
        "normalize",
        { userId: data.userId, jobIds: result.jobIds },
        { jobId: `normalize:${data.userId}:${Date.now()}` },
      );
    }
    return result;
  });
}

export async function handleNormalization(job: Job) {
  const data = job.data as { userId: string; jobIds: string[] };
  return withTask({ queue: QUEUE_NAMES.normalization, job, userId: data.userId }, async () => {
    let expired = 0;
    let enriched = 0;
    for (const jobId of data.jobIds) {
      const record = await prisma.job.findUnique({ where: { id: jobId } });
      if (!record) continue;
      const isExpired =
        record.applicationDeadline !== null && record.applicationDeadline.getTime() < Date.now();
      const skills = record.requiredSkills.length
        ? record.requiredSkills
        : extractSkills(`${record.title} ${record.description}`).slice(0, 30);
      if (skills.length !== record.requiredSkills.length) enriched += 1;
      await prisma.job.update({
        where: { id: record.id },
        data: {
          status: isExpired ? "EXPIRED" : record.status,
          requiredSkills: skills,
        },
      });
      if (isExpired) expired += 1;
    }
    await logActivity({
      userId: data.userId,
      type: "normalization.run",
      message: `Normalized ${data.jobIds.length} jobs (${expired} expired, ${enriched} enriched)`,
      meta: { expired, enriched },
    });
    await enqueueMatching(data.userId, data.jobIds);
    return { normalized: data.jobIds.length, expired, enriched };
  });
}

export async function handleMatching(job: Job) {
  const data = job.data as { userId: string; jobIds: string[] };
  return withTask({ queue: QUEUE_NAMES.matching, job, userId: data.userId }, async () => {
    const result = await runMatchingForUser(data.userId, { jobIds: data.jobIds });
    const applications = await prisma.application.findMany({
      where: { userId: data.userId, jobId: { in: result.relevantJobIds } },
      select: { jobId: true, status: true, resumeDocumentId: true },
    });
    let queued = 0;
    for (const jobId of result.relevantJobIds) {
      const existing = applications.find((app) => app.jobId === jobId);
      if (existing && (existing.resumeDocumentId || existing.status !== "MATCHED")) continue;
      await enqueueDocumentGeneration(data.userId, jobId);
      queued += 1;
      if (queued >= 25) break;
    }
    const settings = await getOrCreateSettings(data.userId) as any;
    if (result.relevant > 0 && settings.notifyOnMatch !== false) {
      await notifyUser({
        userId: data.userId,
        type: "notify.matches",
        subject: `Job Engineer: ${result.relevant} new matching job${result.relevant === 1 ? "" : "s"}`,
        body: `We found ${result.relevant} relevant job${result.relevant === 1 ? "" : "s"} for your profile. Open your dashboard to review and apply.`,
      }).catch(() => undefined);
    }
    return { ...result, documentsQueued: queued };
  });
}

export async function handleResumeGeneration(job: Job) {
  const data = job.data as { userId: string; jobId: string };
  return withTask({ queue: QUEUE_NAMES.resume, job, userId: data.userId }, async () => {
    const bundle = await generateDocumentsForJob({
      userId: data.userId,
      jobId: data.jobId,
      includeEmailDraft: true,
    });
    await enqueue(
      QUEUE_NAMES.coverLetter,
      "finalize",
      { userId: data.userId, jobId: data.jobId },
      { jobId: `finalize:${data.userId}:${data.jobId}:${Date.now()}` },
    );
    return {
      resumeDocs: bundle.resume.length,
      coverDocs: bundle.coverLetter.length,
      warnings: bundle.warnings,
    };
  });
}

export async function handleCoverLetter(job: Job) {
  const data = job.data as { userId: string; jobId: string };
  return withTask({ queue: QUEUE_NAMES.coverLetter, job, userId: data.userId }, async () => {
    return finalizeDocumentsForJob(data.userId, data.jobId);
  });
}

export async function handleApplication(job: Job) {
  const data = job.data as {
    userId: string;
    applicationId: string;
    approved?: boolean;
    trigger?: "manual" | "automatic";
  };
  return withTask({ queue: QUEUE_NAMES.application, job, userId: data.userId }, async () => {
    return submitApplication({
      userId: data.userId,
      applicationId: data.applicationId,
      approved: data.approved,
      trigger: data.trigger ?? "manual",
    });
  });
}

export async function handleFollowUp(job: Job) {
  const data = job.data as { userId: string };
  return withTask({ queue: QUEUE_NAMES.followUp, job, userId: data.userId }, async () => {
    const now = new Date();
    const due = await prisma.application.findMany({
      where: {
        userId: data.userId,
        status: { in: ["SUBMITTED", "EMAIL_SENT", "INTERVIEW"] },
        OR: [{ followUpAt: { lte: now } }, { followUpAt: null, appliedAt: { lte: new Date(now.getTime() - 7 * 86400000) } }],
      },
      include: { job: { select: { title: true, company: true } } },
      take: 50,
    });

    for (const application of due) {
      await prisma.application.update({
        where: { id: application.id },
        data: { followUpAt: new Date(now.getTime() + 7 * 86400000) },
      });
      await logActivity({
        userId: data.userId,
        type: "followup.due",
        level: "info",
        message: `Follow up on ${application.job.title} at ${application.job.company}`,
        jobId: application.jobId,
        applicationId: application.id,
      });
    }
    return { due: due.length };
  });
}

export async function handleScheduler(job: Job) {
  return withTask({ queue: QUEUE_NAMES.scheduler, job }, async () => {
    const users = await prisma.user.findMany({
      where: {
        settings: {
          is: {
            autoDiscoveryEnabled: true,
            automationPaused: false,
          },
        },
      },
      select: {
        id: true,
        settings: {
          select: {
            discoveryIntervalHours: true,
            autoDiscoveryEnabled: true,
            automationPaused: true,
          },
        },
      },
    });
    const queued: string[] = [];
    let scheduled = 0;
    for (const user of users) {
      const intervalHours = user.settings?.discoveryIntervalHours ?? 6;
      const last = await prisma.activityLog.findFirst({
        where: { userId: user.id, type: "discovery.run" },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      });
      const due = !last || Date.now() - last.createdAt.getTime() >= intervalHours * 3600_000;
      if (due) {
        await enqueue(
          QUEUE_NAMES.discovery,
          "discover",
          { userId: user.id, manual: false },
          { jobId: `scheduled-discovery:${user.id}:${Math.floor(Date.now() / (intervalHours * 3600_000))}` },
        );
        queued.push(user.id);
      }
      await enqueueFollowUp(user.id);
      scheduled += 1;
    }
    return { users: users.length, discoveryQueued: queued.length, followupQueued: scheduled };
  });
}
