import { prisma } from "@/lib/db";
import { sendGmailRaw, type EmailAttachment } from "@/lib/email/gmail";
import { logActivity } from "@/lib/activity";

const FINAL_STATUSES = ["EMAIL_SENT", "SUBMITTED", "INTERVIEW", "REJECTED", "WITHDRAWN"] as const;

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function isValidEmail(value: string | null | undefined): value is string {
  return Boolean(value && EMAIL_RE.test(value.trim()));
}

function docFileName(doc: { title: string; metadata: unknown; type: string }, fallback: string) {
  const metadata = doc.metadata as { fileName?: string } | null;
  return metadata?.fileName || fallback;
}

export async function sendApplicationEmail(userId: string, applicationId: string) {
  const application = await prisma.application.findFirst({
    where: { id: applicationId, userId },
    include: {
      job: true,
      resumeDocument: true,
      coverDocument: true,
    },
  });
  if (!application) throw new Error("Application not found");
  if (FINAL_STATUSES.includes(application.status as (typeof FINAL_STATUSES)[number])) {
    throw new Error(`Application is already ${application.status.toLowerCase().replace(/_/g, " ")}.`);
  }

  const recipient =
    application.recruiterEmail || application.job.applyEmail || application.recipient || null;
  if (!isValidEmail(recipient)) {
    throw new Error(
      "No verified recipient email is available for this job. Add a recruiter email on the application before sending.",
    );
  }
  if (!application.resumeDocument || !application.coverDocument) {
    throw new Error("Generate a tailored resume and cover letter before sending an email application.");
  }

  const subject =
    application.subject ||
    (application.coverDocument.metadata as { subject?: string } | null)?.subject ||
    `Application for ${application.job.title} — ${application.resumeDocument.title.split(" — ")[0]}`;
  const message =
    application.message ||
    [
      "Dear Hiring Manager,",
      "",
      `Please find attached my tailored resume and cover letter for the ${application.job.title} role at ${application.job.company}.`,
      "",
      "Thank you for your consideration.",
    ].join("\n");

  const claimed = await prisma.application.updateMany({
    where: {
      id: application.id,
      userId,
      status: { notIn: [...FINAL_STATUSES] },
    },
    data: {
      status: "PENDING_SUBMISSION",
      method: "EMAIL",
      recipient,
      subject,
      message,
      failureReason: null,
    },
  });
  if (claimed.count === 0) {
    throw new Error("Application has already been submitted.");
  }

  const attachments: EmailAttachment[] = [];
  const resumeData = application.resumeDocument.fileData;
  const coverData = application.coverDocument.fileData;
  if (!resumeData) {
    await prisma.application.update({
      where: { id: application.id },
      data: { status: "FAILED", failureReason: "Resume file data is missing." },
    });
    throw new Error("Resume file is missing. Regenerate the documents.");
  }
  attachments.push({
    filename:
      application.resumeDocument.format === "PDF"
        ? docFileName(application.resumeDocument, "resume.pdf").replace(/\.(docx|txt)$/i, ".pdf")
        : docFileName(application.resumeDocument, "resume.docx"),
    mimeType:
      application.resumeDocument.format === "PDF"
        ? "application/pdf"
        : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    data: Buffer.from(resumeData),
  });
  if (coverData) {
    attachments.push({
      filename:
        application.coverDocument.format === "PDF"
          ? docFileName(application.coverDocument, "cover-letter.pdf").replace(/\.(docx|txt)$/i, ".pdf")
          : docFileName(application.coverDocument, "cover-letter.docx"),
      mimeType:
        application.coverDocument.format === "PDF"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      data: Buffer.from(coverData),
    });
  }

  try {
    const result = await sendGmailRaw(userId, {
      to: recipient,
      subject,
      body: message,
      attachments,
    });
    await prisma.application.update({
      where: { id: application.id },
      data: {
        status: "EMAIL_SENT",
        method: "EMAIL",
        recipient,
        subject,
        message,
        appliedAt: new Date(),
        confirmation: result.messageId ? `gmail:${result.messageId}` : "gmail:sent",
        failureReason: null,
      },
    });
    await logActivity({
      userId,
      type: "application.email_sent",
      level: "success",
      message: `Emailed application for ${application.job.title} at ${application.job.company} to ${recipient}`,
      jobId: application.jobId,
      applicationId: application.id,
      meta: { messageId: result.messageId, from: result.from },
    });
    return { status: "EMAIL_SENT" as const, messageId: result.messageId, recipient };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Unknown email error";
    await prisma.application.update({
      where: { id: application.id },
      data: { status: "FAILED", failureReason: reason, method: "EMAIL" },
    });
    await logActivity({
      userId,
      type: "application.email_failed",
      level: "error",
      message: `Failed to email application for ${application.job.title}: ${reason}`,
      jobId: application.jobId,
      applicationId: application.id,
    });
    throw error;
  }
}
