import type { AppSettings } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getOrCreateSettings } from "@/lib/services/settings";
import { sendApplicationEmail } from "@/lib/email/send";
import { logActivity } from "@/lib/activity";
import { getGmailStatus } from "@/lib/email/gmail";
import { notifyUser } from "@/lib/notifications";

export const SUBMITTED_STATUSES = ["SUBMITTED", "EMAIL_SENT", "INTERVIEW"] as const;

export function startOfDayInTimeZone(timezone: string, now = new Date()) {
  try {
    const formatter = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });
    const parts = Object.fromEntries(
      formatter.formatToParts(now).map((part) => [part.type, part.value]),
    );
    const y = Number(parts.year);
    const m = Number(parts.month);
    const d = Number(parts.day);
    const h = Number(parts.hour) % 24;
    const min = Number(parts.minute);
    const s = Number(parts.second);
    const asUtc = Date.UTC(y, m - 1, d, h, min, s);
    const offset = asUtc - now.getTime();
    return new Date(Date.UTC(y, m - 1, d) - offset);
  } catch {
    const fallback = new Date(now);
    fallback.setHours(0, 0, 0, 0);
    return fallback;
  }
}


async function _getDailyApplicationUsage(
  userId: string,
  settings?: Pick<AppSettings, "timezone" | "dailyApplicationLimit">,
) {
  const resolved = settings ?? await getOrCreateSettings(userId);
  const since = startOfDayInTimeZone(resolved.timezone);
  const used = await prisma.application.count({
    where: {
      userId,
      appliedAt: { gte: since },
      status: { in: [...SUBMITTED_STATUSES] },
    },
  });
  return {
    used,
    limit: resolved.dailyApplicationLimit,
    remaining: Math.max(0, resolved.dailyApplicationLimit - used),
    since,
    timezone: resolved.timezone,
  };
}
export const getDailyApplicationUsage = _getDailyApplicationUsage;

export async function submitApplication(input: {
  userId: string;
  applicationId: string;
  approved?: boolean;
  trigger?: "manual" | "automatic";
}) {
  const settings = await getOrCreateSettings(input.userId);
  const application = await prisma.application.findFirst({
    where: { id: input.applicationId, userId: input.userId },
    include: { job: true },
  });
  if (!application) throw new Error("Application not found");

  if ((settings as { automationPaused?: boolean }).automationPaused && input.trigger === "automatic") {
    throw new Error("Autopilot is paused.");
  }
  if (settings.applicationMode === "DRAFT_ONLY") {
    throw new Error("Automation is in Draft-only mode. Change the mode before submitting.");
  }
  if (input.trigger === "automatic" && settings.applicationMode !== "AUTOMATIC") {
    throw new Error("Automatic submission is not enabled.");
  }
  if (input.trigger === "automatic" && !settings.autoApplyEnabled) {
    throw new Error("Automatic apply is turned off.");
  }
  if (settings.applicationMode === "APPROVAL_REQUIRED" && !input.approved) {
    throw new Error("This application requires explicit approval before submission.");
  }
  if (["SUBMITTED", "EMAIL_SENT", "INTERVIEW", "REJECTED", "WITHDRAWN"].includes(application.status)) {
    throw new Error(`Application is already ${application.status.toLowerCase().replace(/_/g, " ")}.`);
  }
  if (!application.resumeDocumentId || !application.coverDocumentId) {
    throw new Error("Generate the tailored resume and cover letter first.");
  }

  const usage = await getDailyApplicationUsage(input.userId, settings);
  if (usage.remaining <= 0) {
    throw new Error(
      `Daily application limit reached (${usage.used}/${usage.limit}). Try again tomorrow or raise the limit.`,
    );
  }

  const gmail = await getGmailStatus(input.userId);
  const recipient = application.recruiterEmail || application.job.applyEmail;
  const prefersEmail = Boolean(recipient && gmail.connected);

  if (prefersEmail && recipient) {
    await prisma.application.update({
      where: { id: application.id },
      data: { recipient },
    });
    try {
      const result = await sendApplicationEmail(input.userId, application.id);
      await notifyUser({
        userId: input.userId,
        type: "notify.application_submitted",
        subject: `Job Engineer: Application sent to ${application.job.company}`,
        body: `Your application for ${application.job.title} at ${application.job.company} was sent by email.${result.messageId ? ` Message ID: ${result.messageId}` : ""}`,
      }).catch(() => undefined);
      return { channel: "EMAIL" as const, ...result };
    } catch (e) {
      await notifyUser({
        userId: input.userId,
        type: "notify.application_failed",
        subject: `Job Engineer: Application failed for ${application.job.company}`,
        body: `The application for ${application.job.title} at ${application.job.company} failed: ${e instanceof Error ? e.message : "Unknown error"}`,
      }).catch(() => undefined);
      throw e;
    }
  }

  if (!application.job.applicationUrl) {
    throw new Error(
      "No submission channel available. Add a verified recruiter email (and connect Gmail) or an application URL.",
    );
  }

  const { runWebsiteApplication } = await import("@/lib/automation/runner");
  const result = await runWebsiteApplication({
    userId: input.userId,
    applicationId: application.id,
  });
  if (result.status === "SUBMITTED") {
    await notifyUser({
      userId: input.userId,
      type: "notify.application_submitted",
      subject: `Job Engineer: Application submitted to ${application.job.company}`,
      body: `Your application for ${application.job.title} at ${application.job.company} was submitted via website automation.${result.confirmation ? ` Confirmation: ${result.confirmation}` : ""}`,
    }).catch(() => undefined);
  } else if (result.status === "FAILED") {
    await notifyUser({
      userId: input.userId,
      type: "notify.application_failed",
      subject: `Job Engineer: Application needs attention (${application.job.company})`,
      body: `Website application for ${application.job.title} at ${application.job.company} did not complete: ${result.reason ?? result.status}.`,
    }).catch(() => undefined);
  } else {
    await notifyUser({
      userId: input.userId,
      type: "notify.approval_required",
      subject: `Job Engineer: Action required for ${application.job.company}`,
      body: `Application for ${application.job.title} at ${application.job.company} is paused (${result.status}). ${result.reason ?? "Review and continue manually."}`,
    }).catch(() => undefined);
  }
  return { channel: "WEBSITE" as const, ...result };
}

export async function updateApplicationStatus(input: {
  userId: string;
  applicationId: string;
  status: string;
  notes?: string;
  followUpAt?: Date | null;
}) {
  const allowed = [
    "DISCOVERED",
    "MATCHED",
    "DOCUMENTS_GENERATED",
    "PENDING_SUBMISSION",
    "SUBMITTED",
    "EMAIL_SENT",
    "INTERVIEW",
    "REJECTED",
    "WITHDRAWN",
    "FAILED",
  ];
  if (!allowed.includes(input.status)) throw new Error("Invalid application status.");
  const application = await prisma.application.findFirst({
    where: { id: input.applicationId, userId: input.userId },
  });
  if (!application) throw new Error("Application not found");

  const updated = await prisma.application.update({
    where: { id: application.id },
    data: {
      status: input.status as never,
      notes: input.notes ?? application.notes,
      followUpAt: input.followUpAt === undefined ? application.followUpAt : input.followUpAt,
    },
  });
  await logActivity({
    userId: input.userId,
    type: "application.status",
    level: "info",
    message: `Application moved to ${input.status.replace(/_/g, " ").toLowerCase()}`,
    applicationId: application.id,
    jobId: application.jobId,
  });
  return updated;
}
