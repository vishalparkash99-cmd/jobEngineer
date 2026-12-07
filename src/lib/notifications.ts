import { prisma } from "@/lib/db";
import { getGmailStatus, sendGmailRaw } from "@/lib/email/gmail";
import { logActivity } from "@/lib/activity";

type NotifyInput = {
  userId: string;
  subject: string;
  body: string;
  type: string;
  jobId?: string;
  applicationId?: string;
};

export async function notifyUser(input: NotifyInput) {
  try {
    const gmail = await getGmailStatus(input.userId);
    if (!gmail.connected || !gmail.email) return { sent: false, reason: "gmail_not_connected" as const };

    const user = await prisma.user.findUnique({ where: { id: input.userId }, select: { email: true, name: true } });
    const to = user?.email;
    if (!to) return { sent: false, reason: "no_user_email" as const };

    await sendGmailRaw(input.userId, {
      to,
      subject: input.subject,
      body: `${input.body}\n\n— Job Engineer`,
    });

    await logActivity({
      userId: input.userId,
      type: input.type,
      level: "info",
      message: `Notification sent: ${input.subject}`,
      jobId: input.jobId,
      applicationId: input.applicationId,
    });
    return { sent: true as const };
  } catch (error) {
    // Notifications are best-effort and must never break core workflows.
    console.warn("[notify] failed", error);
    return { sent: false, reason: "error" as const };
  }
}
