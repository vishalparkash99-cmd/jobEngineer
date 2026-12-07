import { requireUser } from "@/lib/auth/guard";
import { getOrCreateSettings } from "@/lib/services/settings";
import { getGmailStatus } from "@/lib/email/gmail";
import { listAdapterInfo } from "@/lib/discovery";
import { PageHeader } from "@/components/ui-blocks";
import { AutomationSettings } from "@/components/automation-settings";

export const dynamic = "force-dynamic";

export default async function AutomationSettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ gmail?: string }>;
}) {
  const user = await requireUser();
  const [settings, gmail, params] = await Promise.all([
    getOrCreateSettings(user.id),
    getGmailStatus(user.id),
    searchParams,
  ]);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Automation & safety"
        description="Control autopilot, discovery cadence, matching thresholds, submission limits, and connected channels."
      />
      <AutomationSettings
        initial={{
          applicationMode: settings.applicationMode,
          autoApplyEnabled: settings.autoApplyEnabled,
          autoDiscoveryEnabled: settings.autoDiscoveryEnabled,
          automationPaused: (settings as { automationPaused?: boolean }).automationPaused ?? false,
          dailyApplicationLimit: settings.dailyApplicationLimit,
          discoveryIntervalHours: settings.discoveryIntervalHours,
          discoverySources: settings.discoverySources,
          maxJobAgeDays: settings.maxJobAgeDays,
          timezone: settings.timezone,
          locationPriority: settings.locationPriority,
          allowedAutomationDomains: settings.allowedAutomationDomains,
          blacklistedCompanies: settings.blacklistedCompanies,
          targetJobTitles: (settings as { targetJobTitles?: string[] }).targetJobTitles ?? [],
          preferredTechnologies: (settings as { preferredTechnologies?: string[] }).preferredTechnologies ?? [],
          preferredCompanies: (settings as { preferredCompanies?: string[] }).preferredCompanies ?? [],
          workMode: ((settings as { workMode?: string }).workMode as "ANY"|"REMOTE"|"HYBRID"|"ONSITE") ?? "ANY",
          minExperience: (settings as { minExperience?: number | null }).minExperience ?? null,
          minSalary: (settings as { minSalary?: number | null }).minSalary ?? null,
          minOverallMatch: settings.minOverallMatch,
        }}
        adapters={listAdapterInfo().map((adapter) => ({ id: adapter.id, name: adapter.name, kind: adapter.kind }))}
        gmail={{ configured: gmail.configured, connected: gmail.connected, email: gmail.email }}
        gmailNotice={params.gmail ?? null}
      />
    </div>
  );
}
