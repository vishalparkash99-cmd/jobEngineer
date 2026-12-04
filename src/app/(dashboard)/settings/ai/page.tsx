import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/guard";
import { getOrCreateSettings, listProviderStatus } from "@/lib/services/settings";
import { PageHeader } from "@/components/ui-blocks";
import { AiConfig } from "@/components/ai-config";

export const dynamic = "force-dynamic";

export default async function AiSettingsPage() {
  const user = await requireUser();
  const [providers, settings, usage] = await Promise.all([
    listProviderStatus(user.id),
    getOrCreateSettings(user.id),
    prisma.aiUsage.aggregate({
      where: { userId: user.id },
      _sum: { promptTokens: true, completionTokens: true, totalTokens: true },
      _count: { _all: true },
    }),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="AI configuration"
        description="Choose a provider, store your own key, and verify the connection. No shared keys, no lock-in."
      />
      <AiConfig
        providers={providers}
        selected={{ provider: settings.aiProvider, model: settings.aiModel }}
        usage={{
          requests: usage._count._all,
          promptTokens: usage._sum.promptTokens ?? 0,
          completionTokens: usage._sum.completionTokens ?? 0,
          totalTokens: usage._sum.totalTokens ?? 0,
        }}
      />
    </div>
  );
}
