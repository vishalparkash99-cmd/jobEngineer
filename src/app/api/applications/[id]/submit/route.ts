import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { submitApplicationSchema } from "@/lib/validation";
import { submitApplication } from "@/lib/applications/service";
import { enqueueApplication } from "@/lib/queue/queues";
import { getOrCreateSettings } from "@/lib/services/settings";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const limit = rateLimit(`apply:${user.id}:${clientKey(request)}`, 20, 10 * 60_000);
    if (!limit.ok) return Response.json({ error: "Too many submission attempts. Try again later." }, { status: 429 });

    const body = await request.json().catch(() => ({}));
    const parsed = submitApplicationSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Invalid submission request." }, { status: 400 });

    const application = await prisma.application.findFirst({ where: { id, userId: user.id } });
    if (!application) return Response.json({ error: "Application not found." }, { status: 404 });

    const settings = await getOrCreateSettings(user.id);
    if (settings.applicationMode === "DRAFT_ONLY") {
      return Response.json({ error: "Draft-only mode is enabled. Switch modes before submitting." }, { status: 409 });
    }
    if (settings.applicationMode === "APPROVAL_REQUIRED" && !parsed.data.approved) {
      return Response.json({ error: "Explicit approval is required for this application." }, { status: 409 });
    }

    const shouldQueue = parsed.data.sync === false || Boolean(process.env.VERCEL);
    if (shouldQueue) {
      const job = await enqueueApplication(user.id, id, {
        approved: parsed.data.approved,
        trigger: "manual",
      });
      return Response.json({ queued: true, jobId: job?.id });
    }

    const result = await submitApplication({
      userId: user.id,
      applicationId: id,
      approved: parsed.data.approved,
      trigger: "manual",
    });
    return Response.json({ ok: true, ...result });
  } catch (error) {
    return jsonError(error);
  }
}
