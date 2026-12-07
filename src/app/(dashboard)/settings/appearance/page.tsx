import { requireUser } from "@/lib/auth/guard";
import { getOrCreateSettings } from "@/lib/services/settings";
import { PageHeader } from "@/components/ui-blocks";
import { AppearanceSettings } from "@/components/appearance-settings";
import { normalizeTheme, type ThemeId } from "@/lib/theme";

export const dynamic = "force-dynamic";

export default async function AppearancePage() {
  const user = await requireUser();
  const settings = await getOrCreateSettings(user.id);
  const theme = normalizeTheme((settings as { theme?: string }).theme) as ThemeId;
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Appearance"
        description="Pick a theme that matches how you work. Modern Light is the default."
      />
      <AppearanceSettings initialTheme={theme} />
    </div>
  );
}
