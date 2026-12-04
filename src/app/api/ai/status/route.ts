import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { getOrCreateSettings, listProviderStatus, DEFAULT_MODELS, PROVIDER_LABELS } from "@/lib/services/settings";

export async function GET() {
  try {
    const user = await requireApiUser();
    const [providers, settings, usage] = await Promise.all([
      listProviderStatus(user.id),
      getOrCreateSettings(user.id),
      prisma.aiUsage.aggregate({
        where: { userId: user.id },
        _sum: { promptTokens: true, completionTokens: true, totalTokens: true },
        _count: { _all: true },
      }),
    ]);
    return Response.json({
      providers,
      labels: PROVIDER_LABELS,
      defaults: DEFAULT_MODELS,
      selected: { provider: settings.aiProvider, model: settings.aiModel },
      usage: {
        requests: usage._count._all,
        promptTokens: usage._sum.promptTokens ?? 0,
        completionTokens: usage._sum.completionTokens ?? 0,
        totalTokens: usage._sum.totalTokens ?? 0,
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
