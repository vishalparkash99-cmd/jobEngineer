import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { discoverSchema } from "@/lib/validation";
import { runDiscovery } from "@/lib/discovery/service";
import { runMatchingForUser } from "@/lib/matching/service";
import { enqueueDiscovery, enqueueDocumentGeneration } from "@/lib/queue/queues";
import { getOrCreateSettings } from "@/lib/services/settings";
import { logActivity } from "@/lib/activity";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const limit = rateLimit(`discover:${user.id}:${clientKey(request)}`, 10, 10 * 60_000);
    if (!limit.ok) return Response.json({ error: "Discovery is rate limited. Try again shortly." }, { status: 429 });

    const body = await request.json().catch(() => ({}));
    const parsed = discoverSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Invalid discovery options." }, { status: 400 });

    const sync = parsed.data.sync !== false;
    if (!sync) {
      const job = await enqueueDiscovery(user.id, {
        includeDemo: parsed.data.includeDemo,
        query: parsed.data.query,
        sources: parsed.data.sources,
        manual: true,
      });
      return Response.json({ queued: true, jobId: job?.id });
    }

    const discovery = await runDiscovery({
      userId: user.id,
      sources: parsed.data.sources,
      query: parsed.data.query,
      limitPerSource: parsed.data.limitPerSource,
      includeDemo: parsed.data.includeDemo,
    });
    const matching = await runMatchingForUser(user.id, { jobIds: discovery.jobIds });

    const settings = await getOrCreateSettings(user.id);
    if (settings.applicationMode === "AUTOMATIC" && settings.autoApplyEnabled) {
      for (const jobId of matching.relevantJobIds.slice(0, 10)) {
        try {
          await enqueueDocumentGeneration(user.id, jobId);
        } catch {
          break;
        }
      }
    }

    await logActivity({
      userId: user.id,
      type: "discovery.manual",
      level: "success",
      message: `Manual discovery found ${discovery.jobIds.length} jobs, ${matching.relevant} relevant`,
      meta: { results: discovery.results, relevant: matching.relevant },
    });

    return Response.json({
      queued: false,
      results: discovery.results,
      discovered: discovery.jobIds.length,
      evaluated: matching.evaluated,
      relevant: matching.relevant,
    });
  } catch (error) {
    return jsonError(error);
  }
}
