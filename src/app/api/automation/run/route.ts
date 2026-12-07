import { NextResponse } from "next/server";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { getOrCreateSettings } from "@/lib/services/settings";
import { runDiscovery } from "@/lib/discovery/service";
import { runMatchingForUser } from "@/lib/matching/service";
import { enqueueDiscovery } from "@/lib/queue/queues";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

// Manual "Run autopilot now" for the signed-in user.
// Uses sync discovery+matching so it works even without a worker.
export async function POST() {
  try {
    const user = await requireApiUser();
    const settings = await getOrCreateSettings(user.id);
    if ((settings as { automationPaused?: boolean }).automationPaused) {
      return NextResponse.json({ error: "Autopilot is paused. Resume it first." }, { status: 409 });
    }

    // If Redis/worker queue is available, prefer queueing to avoid long serverless execution.
    const preferQueue = process.env.AUTOPILOT_PREFER_QUEUE === "true";
    if (preferQueue) {
      try {
        const job = await enqueueDiscovery(user.id, { manual: true });
        return NextResponse.json({ ok: true, queued: true, jobId: job?.id ?? null });
      } catch {
        // fall back to sync
      }
    }

    const discovery = await runDiscovery({ userId: user.id });
    const matching = await runMatchingForUser(user.id, { jobIds: discovery.jobIds });
    return NextResponse.json({
      ok: true,
      queued: false,
      discovered: discovery.jobIds.length,
      evaluated: matching.evaluated,
      relevant: matching.relevant,
    });
  } catch (error) {
    return jsonError(error);
  }
}
