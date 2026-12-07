"use client";

import { useState } from "react";
import { Check, Monitor, Moon, Palette, Sun, Waves } from "lucide-react";
import { THEMES, type ThemeId } from "@/lib/theme";
import { useTheme } from "@/components/theme-provider";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const ICONS: Record<ThemeId, React.ComponentType<{ className?: string }>> = {
  "modern-light": Sun,
  "midnight-teal": Moon,
  "dark-professional": Monitor,
  "green-aurora": Waves,
  "blue-gradient": Palette,
};

function MiniPreview({ colors }: { colors: { bg: string; surface: string; accent: string; accent2: string; text: string } }) {
  return (
    <div className="overflow-hidden rounded-xl border border-black/10" style={{ background: colors.bg }}>
      <div className="flex items-center gap-1.5 border-b px-2 py-1.5" style={{ borderColor: `${colors.text}18`, background: colors.surface }}>
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: colors.accent }} />
        <span className="h-1.5 w-8 rounded-full" style={{ background: `${colors.text}22` }} />
        <span className="ml-auto h-1.5 w-5 rounded-full" style={{ background: `${colors.text}14` }} />
      </div>
      <div className="flex gap-1.5 p-2">
        <div className="w-5 space-y-1">
          <div className="h-1.5 rounded-full" style={{ background: colors.accent }} />
          <div className="h-1.5 rounded-full" style={{ background: `${colors.text}18` }} />
          <div className="h-1.5 rounded-full" style={{ background: `${colors.text}18` }} />
          <div className="h-1.5 rounded-full" style={{ background: `${colors.text}18` }} />
        </div>
        <div className="flex-1 space-y-1.5">
          <div className="flex gap-1">
            {[colors.accent, colors.accent2, `${colors.text}20`].map((c, i) => (
              <div key={i} className="h-5 flex-1 rounded-md" style={{ background: i < 2 ? `${c}28` : `${colors.text}10` }}>
                <div className="m-1 h-1 w-4 rounded-full" style={{ background: c }} />
              </div>
            ))}
          </div>
          <div className="rounded-md p-1.5" style={{ background: colors.surface, border: `1px solid ${colors.text}14` }}>
            <div className="flex items-center gap-1">
              <div className="h-1.5 w-10 rounded-full" style={{ background: `${colors.text}35` }} />
              <div className="ml-auto h-2.5 w-6 rounded" style={{ background: colors.accent }} />
            </div>
            <div className="mt-1 h-1 w-16 rounded-full" style={{ background: `${colors.text}14` }} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AppearanceSettings({ initialTheme }: { initialTheme: ThemeId }) {
  const { theme, setTheme, saveTheme, saving } = useTheme();
  const [selected, setSelected] = useState<ThemeId>(initialTheme || theme);
  const [message, setMessage] = useState<string | null>(null);

  const current = selected;
  const isDirty = current !== theme || false;

  async function apply() {
    setMessage(null);
    await saveTheme(selected);
    setMessage("Theme saved. It will be restored when you sign in.");
  }

  return (
    <div className="space-y-6">
      <Card className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Theme</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Choose how Job Engineer looks. Your selection applies instantly and is saved to your account.
            </p>
          </div>
          <Badge variant="primary">{THEMES.find((t) => t.id === theme)?.name ?? "Theme"}</Badge>
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {THEMES.map((item) => {
            const Icon = ICONS[item.id];
            const active = selected === item.id;
            const applied = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSelected(item.id);
                  setTheme(item.id); // instant preview
                  setMessage(null);
                }}
                className={cn(
                  "group relative rounded-2xl border p-3 text-left transition-all",
                  active
                    ? "border-primary/50 bg-primary/[0.06] shadow-[0_0_0_1px_color-mix(in_srgb,var(--primary)_35%,transparent)]"
                    : "border-border bg-card hover:border-primary/25 hover:bg-accent/30",
                )}
              >
                <MiniPreview colors={item.preview} />
                <div className="mt-3 flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 text-muted-foreground" />
                      <span className="text-sm font-medium">{item.name}</span>
                      {item.default && (
                        <span className="rounded-full bg-foreground/6 px-2 py-0.5 text-[9px] uppercase tracking-wide text-muted-foreground">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{item.description}</p>
                  </div>
                  <span
                    className={cn(
                      "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                      active ? "border-primary bg-primary text-primary-foreground" : "border-border bg-transparent",
                    )}
                  >
                    {active && <Check className="h-3 w-3" />}
                  </span>
                </div>
                {applied && (
                  <span className="absolute right-3 top-3 rounded-full bg-primary px-2 py-0.5 text-[9px] font-medium text-primary-foreground shadow">
                    Active
                  </span>
                )}
              </button>
            );
          })}
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-border pt-4">
          <Button onClick={apply} disabled={saving}>
            {saving ? "Applying..." : "Apply Theme"}
          </Button>
          <span className="text-[11px] text-muted-foreground">
            Preview updates instantly. Save to persist it to your account.
          </span>
          {message && <span className="text-[11px] text-emerald-500">{message}</span>}
        </div>
      </Card>

      <Card className="p-5">
        <h2 className="text-sm font-semibold">Accessibility & consistency</h2>
        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
          <li>• All themes use the same layout and components for predictable behavior.</li>
          <li>• Theme preference is stored in your account and restored after login.</li>
          <li>• For signed-out sessions, the last selection is kept in this browser.</li>
          <li>• Colors use centralized CSS variables to keep contrast consistent across pages.</li>
        </ul>
      </Card>
    </div>
  );
}
