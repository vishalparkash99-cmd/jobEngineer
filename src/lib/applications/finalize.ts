import { prisma } from "@/lib/db";
import { getOrCreateSettings } from "@/lib/services/settings";
import { enqueueApplication } from "@/lib/queue/queues";
import { getDailyApplicationUsage } from "@/lib/applications/service";
import { logActivity } from "@/lib/activity";

/**
 * Decides what happens after documents are generated for a matched job.
 * Automatic mode is only used when the user explicitly enabled it AND the mode
 * is AUTOMATIC. Approval-required simply parks the application for a human.
 */
export async function finalizeDocumentsForJob(userId: string, jobId: string) {
  const [application, settings] = await Promise.all([
    prisma.application.findUnique({
      where: { userId_jobId: { userId, jobId } },
      include: { job: true },
    }),
    getOrCreateSettings(userId),
  ]);
  if (!application) return { action: "none" as const };
  if (!application.resumeDocumentId || !application.coverDocumentId) {
    return { action: "none" as const };
  }
  if (["SUBMITTED", "EMAIL_SENT", "INTERVIEW", "REJECTED", "WITHDRAWN"].includes(application.status)) {
    return { action: "already_submitted" as const };
  }

  if ((settings as { automationPaused?: boolean }).automationPaused) {
    await prisma.application.update({ where: { id: application.id }, data: { status: "DOCUMENTS_GENERATED" } });
    await logActivity({ userId, type: "application.paused", level: "info", message: `Autopilot paused; documents ready for ${application.job.title} at ${application.job.company}`, jobId, applicationId: application.id });
    return { action: "paused" as const };
  }

  if (settings.applicationMode === "DRAFT_ONLY") {
    await prisma.application.update({
      where: { id: application.id },
      data: { status: "DOCUMENTS_GENERATED" },
    });
    await logActivity({
      userId,
      type: "application.draft_ready",
      level: "info",
      message: `Draft documents ready for ${application.job.title} at ${application.job.company}`,
      jobId,
      applicationId: application.id,
    });
    return { action: "draft" as const };
  }

  if (settings.applicationMode === "APPROVAL_REQUIRED") {
    await prisma.application.update({
      where: { id: application.id },
      data: { status: "PENDING_SUBMISSION" },
    });
    await logActivity({
      userId,
      type: "application.awaiting_approval",
      level: "info",
      message: `Application for ${application.job.title} at ${application.job.company} is ready for your approval`,
      jobId,
      applicationId: application.id,
    });
    return { action: "approval_required" as const };
  }

  if (!settings.autoApplyEnabled) {
    await prisma.application.update({
      where: { id: application.id },
      data: { status: "PENDING_SUBMISSION" },
    });
    return { action: "approval_required" as const };
  }

  const usage = await getDailyApplicationUsage(userId);
  if (usage.remaining <= 0) {
    await prisma.application.update({
      where: { id: application.id },
      data: { status: "PENDING_SUBMISSION" },
    });
    await logActivity({
      userId,
      type: "application.limit_reached",
      level: "warn",
      message: `Daily limit reached (${usage.used}/${usage.limit}); ${application.job.title} is waiting`,
      jobId,
      applicationId: application.id,
    });
    return { action: "limit_reached" as const };
  }

  await prisma.application.update({
    where: { id: application.id },
    data: { status: "PENDING_SUBMISSION" },
  });
  await enqueueApplication(userId, application.id, { trigger: "automatic", approved: false });
  await logActivity({
    userId,
    type: "application.queued",
    level: "info",
    message: `Queued automatic application for ${application.job.title} at ${application.job.company}`,
    jobId,
    applicationId: application.id,
  });
  return { action: "queued" as const };
}
