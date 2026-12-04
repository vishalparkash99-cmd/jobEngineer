import { Clock3 } from "lucide-react";
import { requireUser } from "@/lib/auth/guard";
import { listAdapterInfo } from "@/lib/discovery";
import { getOrCreateSettings } from "@/lib/services/settings";
import { PageHeader } from "@/components/ui-blocks";
import { Card } from "@/components/ui/card";
import { DiscoverRunner } from "@/components/discover-runner";
import { env } from "@/lib/env";

export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  const user = await requireUser();
  const settings = await getOrCreateSettings(user.id);
  const adapters = listAdapterInfo();

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Discovery"
        title="Find fresh opportunities"
        description="Pull jobs from public feeds, normalize them, deduplicate by fingerprint, and score every new role."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-white/[0.03] px-3 py-1.5 text-[11px] text-muted-foreground">
            <Clock3 className="h-3.5 w-3.5" /> Every {settings.discoveryIntervalHours}h
          </span>
        }
      />

      <DiscoverRunner
        adapters={adapters}
        enabledSources={settings.discoverySources}
        includeDemoByDefault={env.demoMode}
      />

      <Card className="p-5">
        <h2 className="text-sm font-semibold">Adapter notes</h2>
        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
          <li>• No login, scraping of private data, CAPTCHA solving, or bypass of any access control is performed.</li>
          <li>• RSS and careers-page adapters read feed URLs / public JSON-LD pages from environment configuration.</li>
          <li>• Demo fixtures are always labelled and only use the local test application page.</li>
          <li>• Jobs older than {settings.maxJobAgeDays} days and blacklisted companies are skipped.</li>
        </ul>
      </Card>
    </div>
  );
}
