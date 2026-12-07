import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { handleScheduler } from "@/lib/queue/handlers";
import { runDiscovery } from "@/lib/discovery/service";
import { runMatchingForUser } from "@/lib/matching/service";
import { enqueue, QUEUE_NAMES } from "@/lib/queue/queues";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return process.env.NODE_ENV !== "production";
  const auth = request.headers.get("authorization");
  const header = request.headers.get("x-cron-secret");
  return auth === `Bearer ${secret}` || header === secret;
}

/**
 * Scheduled autopilot tick.
 * - Default: enqueues scheduler work (requires Redis + worker).
 * - Inline mode (`?mode=inline` or AUTOPILOT_INLINE=true): runs discovery+matching
 *   for due users directly (works on serverless without a worker; does NOT run Playwright).
 */
export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const url = new URL(request.url);
  const inline = url.searchParams.get("mode") === "inline" || process.env.AUTOPILOT_INLINE === "true";

  if (!inline) {
    const result = await handleScheduler({ id: `cron-${Date.now()}`, name: "tick", data: {} } as never);
    return NextResponse.json({ ok: true, mode: "queue", ...result });
  }

  const users = await prisma.user.findMany({
    where: { settings: { is: { autoDiscoveryEnabled: true, automationPaused: false } } },
    select: { id: true, settings: { select: { discoveryIntervalHours: true } } },
  });

  const results: Array<{ userId: string; discovered: number; relevant: number }> = [];
  for (const user of users) {
    const intervalHours = user.settings?.discoveryIntervalHours ?? 6;
    const last = await prisma.activityLog.findFirst({
      where: { userId: user.id, type: "discovery.run" },
      orderBy: { createdAt: "desc" },
      select: { createdAt: true },
    });
    const due = !last || Date.now() - last.createdAt.getTime() >= intervalHours * 3600_000;
    if (!due) continue;
    try {
      const discovery = await runDiscovery({ userId: user.id });
      const matching = await runMatchingForUser(user.id, { jobIds: discovery.jobIds });
      // Queue downstream document/application work if a worker exists; ignore if not.
      for (const jobId of matching.relevantJobIds.slice(0, 10)) {
        await enqueue(QUEUE_NAMES.resume, "generate", { userId: user.id, jobId }, { jobId: `inline-doc:${user.id}:${jobId}:${Math.floor(Date.now()/3600_000)}` }).catch(() => undefined);
      }
      results.push({ userId: user.id, discovered: discovery.jobIds.length, relevant: matching.relevant });
    } catch (error) {
      console.error("[cron.autopilot.inline]", user.id, error);
    }
  }

  return NextResponse.json({ ok: true, mode: "inline", users: users.length, processed: results.length, results });
}
