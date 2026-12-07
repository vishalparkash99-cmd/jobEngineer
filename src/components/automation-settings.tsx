"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Loader2,
  Mail,
  Save,
  ShieldAlert,
  ShieldCheck,
  Unplug,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

type Mode = "AUTOMATIC" | "APPROVAL_REQUIRED" | "DRAFT_ONLY";

type WorkMode = "ANY" | "REMOTE" | "HYBRID" | "ONSITE";
type Settings = {
  applicationMode: Mode;
  autoApplyEnabled: boolean;
  autoDiscoveryEnabled: boolean;
  automationPaused: boolean;
  dailyApplicationLimit: number;
  discoveryIntervalHours: number;
  discoverySources: string[];
  maxJobAgeDays: number;
  timezone: string;
  locationPriority: string[];
  allowedAutomationDomains: string[];
  blacklistedCompanies: string[];
  targetJobTitles: string[];
  preferredTechnologies: string[];
  preferredCompanies: string[];
  workMode: WorkMode;
  minExperience: number | null;
  minSalary: number | null;
  minOverallMatch: number;
};

type Gmail = { configured: boolean; connected: boolean; email: string | null };

const MODES: { value: Mode; title: string; description: string; icon: React.ReactNode }[] = [
  {
    value: "AUTOMATIC",
    title: "Automatic",
    description: "Queue and submit selected applications automatically when auto-apply is enabled.",
    icon: <Bot className="h-4 w-4" />,
  },
  {
    value: "APPROVAL_REQUIRED",
    title: "Approval required",
    description: "Prepare documents and wait for your explicit approval before every submission.",
    icon: <ShieldCheck className="h-4 w-4" />,
  },
  {
    value: "DRAFT_ONLY",
    title: "Draft only",
    description: "Generate tailored documents but never submit anything.",
    icon: <ShieldAlert className="h-4 w-4" />,
  },
];

export function AutomationSettings({
  initial,
  adapters,
  gmail,
  gmailNotice,
}: {
  initial: Settings;
  adapters: { id: string; name: string; kind: string }[];
  gmail: Gmail;
  gmailNotice: string | null;
}) {
  const router = useRouter();
  const [form, setForm] = useState<Settings>(initial);
  const [domains, setDomains] = useState(initial.allowedAutomationDomains.join("\n"));
  const [companies, setCompanies] = useState(initial.blacklistedCompanies.join("\n"));
  const [locations, setLocations] = useState(initial.locationPriority.join(", "));
  const [titles, setTitles] = useState(initial.targetJobTitles.join(", "));
  const [technologies, setTechnologies] = useState(initial.preferredTechnologies.join(", "));
  const [preferredCompanies, setPreferredCompanies] = useState(initial.preferredCompanies.join(", "));
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function save() {
    if (form.applicationMode === "AUTOMATIC" && form.autoApplyEnabled) {
      if (
        !window.confirm(
          "Automatic submissions will be sent without per-application approval. Continue?\n\nDaily limits, domain allowlists, and safety pauses still apply.",
        )
      ) {
        return;
      }
    }
    setBusy("save");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...form,
          locationPriority: locations.split(",").map((item) => item.trim()).filter(Boolean),
          targetJobTitles: titles.split(",").map((item) => item.trim()).filter(Boolean),
          preferredTechnologies: technologies.split(",").map((item) => item.trim()).filter(Boolean),
          preferredCompanies: preferredCompanies.split(",").map((item) => item.trim()).filter(Boolean),
          allowedAutomationDomains: domains.split(/[\n,]/).map((item) => item.trim()).filter(Boolean),
          blacklistedCompanies: companies.split("\n").map((item) => item.trim()).filter(Boolean),
          minExperience: form.minExperience === null || Number.isNaN(form.minExperience) ? null : Number(form.minExperience),
          minSalary: form.minSalary === null || Number.isNaN(form.minSalary) ? null : Number(form.minSalary),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save automation settings.");
      setForm((current) => ({ ...current, ...data.settings }));
      setMessage("Automation settings saved.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save automation settings.");
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    if (!window.confirm("Disconnect Gmail and delete stored OAuth tokens?")) return;
    setBusy("gmail");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/gmail/disconnect", { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not disconnect Gmail.");
      setMessage("Gmail disconnected. Stored tokens were deleted.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not disconnect Gmail.");
    } finally {
      setBusy(null);
    }
  }

  const notice =
    gmailNotice === "connected"
      ? "Gmail connected successfully."
      : gmailNotice === "not_configured"
        ? "Gmail OAuth is not configured on this server. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET."
        : gmailNotice
          ? "Gmail connection failed. Check the OAuth configuration and try again."
          : null;

  return (
    <div className="space-y-6">
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Autopilot & application policy</h2>
            <p className="text-[11px] text-muted-foreground">Pause automation anytime. When paused, scheduled discovery and auto-apply are skipped.</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={form.automationPaused ? "warning" : "success"}>{form.automationPaused ? "Paused" : "Active"}</Badge>
            <Badge variant="outline" className="capitalize">{form.applicationMode.replace(/_/g, " ").toLowerCase()}</Badge>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-foreground/[0.02] p-3">
          <div>
            <div className="text-sm font-medium">Pause autopilot</div>
            <div className="text-[11px] text-muted-foreground">Temporarily stops scheduled discovery and automatic submissions.</div>
          </div>
          <Switch checked={form.automationPaused} onCheckedChange={(value) => set("automationPaused", value)} label="Pause autopilot" />
        </div>
        <div className="grid gap-2 md:grid-cols-3">
          {MODES.map((mode) => (
            <button
              key={mode.value}
              type="button"
              onClick={() => {
                set("applicationMode", mode.value);
                if (mode.value !== "AUTOMATIC") set("autoApplyEnabled", false);
              }}
              className={`rounded-xl border p-3 text-left transition-colors ${
                form.applicationMode === mode.value
                  ? "border-primary/50 bg-primary/10"
                  : "border-border bg-white/[0.02] hover:bg-white/[0.04]"
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-medium">
                <span className="text-[#a99fff]">{mode.icon}</span> {mode.title}
              </div>
              <div className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">{mode.description}</div>
            </button>
          ))}
        </div>

        <div className="flex items-center justify-between rounded-xl border border-border bg-white/[0.02] p-3">
          <div>
            <div className="text-sm font-medium">Automatic apply</div>
            <div className="text-[11px] text-muted-foreground">
              Requires Automatic mode. Files are generated, then submission is queued.
            </div>
          </div>
          <Switch
            checked={form.autoApplyEnabled}
            onCheckedChange={(value) => set("autoApplyEnabled", value)}
            disabled={form.applicationMode !== "AUTOMATIC"}
            label="Automatic apply"
          />
        </div>

        {form.applicationMode === "AUTOMATIC" && form.autoApplyEnabled && (
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-[11px] text-amber-300">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            Automatic mode can submit applications without review. Keep the daily limit low and only allow domains you
            trust.
          </div>
        )}
      </Card>

      <div className="grid gap-6 xl:grid-cols-2">
        <Card className="space-y-4 p-5">
          <h2 className="text-sm font-semibold">Job preferences</h2>
          <p className="text-[11px] text-muted-foreground">Used by discovery and matching to prioritize relevant roles.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="titles">Target job titles (comma separated)</Label>
              <Input id="titles" value={titles} onChange={(e) => setTitles(e.target.value)} placeholder="Frontend Engineer, Full Stack Developer" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="tech">Preferred technologies (comma separated)</Label>
              <Input id="tech" value={technologies} onChange={(e) => setTechnologies(e.target.value)} placeholder="TypeScript, React, Next.js, Node.js" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="workMode">Work mode</Label>
              <select id="workMode" value={form.workMode} onChange={(e) => set("workMode", e.target.value as WorkMode)} className="h-10 w-full rounded-xl border border-border bg-input px-3 text-sm">
                <option value="ANY">Any</option>
                <option value="REMOTE">Remote</option>
                <option value="HYBRID">Hybrid</option>
                <option value="ONSITE">On-site</option>
              </select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="minOverall">Minimum match score (%)</Label>
              <Input id="minOverall" type="number" min={0} max={100} value={form.minOverallMatch} onChange={(e) => set("minOverallMatch", Number(e.target.value))} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="minExp">Minimum experience (years)</Label>
              <Input id="minExp" type="number" min={0} max={60} value={form.minExperience ?? ""} onChange={(e) => set("minExperience", e.target.value === "" ? null : Number(e.target.value))} placeholder="Optional" />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="minSalary">Minimum salary (optional)</Label>
              <Input id="minSalary" type="number" min={0} value={form.minSalary ?? ""} onChange={(e) => set("minSalary", e.target.value === "" ? null : Number(e.target.value))} placeholder="e.g. 120000" />
            </div>
            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="prefCompanies">Preferred companies (comma separated)</Label>
              <Input id="prefCompanies" value={preferredCompanies} onChange={(e) => setPreferredCompanies(e.target.value)} placeholder="Optional" />
            </div>
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="text-sm font-semibold">Limits & discovery</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="daily">Daily application limit</Label>
              <Input
                id="daily"
                type="number"
                min={0}
                max={100}
                value={form.dailyApplicationLimit}
                onChange={(event) => set("dailyApplicationLimit", Number(event.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="interval">Discovery interval (hours)</Label>
              <Input
                id="interval"
                type="number"
                min={1}
                max={168}
                value={form.discoveryIntervalHours}
                onChange={(event) => set("discoveryIntervalHours", Number(event.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="age">Max job age (days)</Label>
              <Input
                id="age"
                type="number"
                min={1}
                max={365}
                value={form.maxJobAgeDays}
                onChange={(event) => set("maxJobAgeDays", Number(event.target.value))}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="timezone">Timezone</Label>
              <Input id="timezone" value={form.timezone} onChange={(event) => set("timezone", event.target.value)} />
              <p className="text-[10px] text-muted-foreground">Daily limits reset at midnight in this zone.</p>
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border bg-white/[0.02] p-3">
            <div>
              <div className="text-sm font-medium">Autonomous discovery</div>
              <div className="text-[11px] text-muted-foreground">The worker runs discovery on the interval above.</div>
            </div>
            <Switch
              checked={form.autoDiscoveryEnabled}
              onCheckedChange={(value) => set("autoDiscoveryEnabled", value)}
              label="Autonomous discovery"
            />
          </div>
          <div className="space-y-2">
            <Label>Discovery sources</Label>
            <div className="flex flex-wrap gap-1.5">
              {adapters.map((adapter) => {
                const active = form.discoverySources.includes(adapter.id);
                return (
                  <button
                    key={adapter.id}
                    type="button"
                    onClick={() =>
                      set(
                        "discoverySources",
                        active
                          ? form.discoverySources.filter((id) => id !== adapter.id)
                          : [...form.discoverySources, adapter.id],
                      )
                    }
                    className={`rounded-full border px-3 py-1.5 text-[11px] transition-colors ${
                      active ? "border-primary/40 bg-primary/15 text-white" : "border-border bg-white/[0.02] text-muted-foreground"
                    }`}
                  >
                    {adapter.name}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="priority">Location priority (comma separated)</Label>
            <Input id="priority" value={locations} onChange={(event) => setLocations(event.target.value)} />
          </div>
        </Card>

        <Card className="space-y-4 p-5">
          <h2 className="text-sm font-semibold">Safety boundaries</h2>
          <div className="space-y-1.5">
            <Label htmlFor="domains">Allowed automation domains</Label>
            <Textarea
              id="domains"
              value={domains}
              onChange={(event) => setDomains(event.target.value)}
              placeholder={"jobs.example.com\napply.example.com"}
              className="min-h-[96px] font-mono text-[11px]"
            />
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              Browser workflows only run on these domains. The local demo page is always allowed. Leave empty to allow
              no external domains.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="companies">Blacklisted companies (one per line)</Label>
            <Textarea
              id="companies"
              value={companies}
              onChange={(event) => setCompanies(event.target.value)}
              placeholder={"Current employer\nCompany you never want to apply to"}
              className="min-h-[96px]"
            />
          </div>
          <div className="rounded-xl border border-border bg-white/[0.02] p-3 text-[11px] leading-relaxed text-muted-foreground">
            <div className="mb-1 flex items-center gap-1.5 font-medium text-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> Non-negotiable
            </div>
            CAPTCHA, OTP, login walls and unfamiliar required fields pause the workflow for a human. The agent never
            bypasses access controls or submits false information.
          </div>
        </Card>
      </div>

      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Gmail delivery</h2>
            <p className="text-[11px] text-muted-foreground">
              Send application emails from your own account. Requires Google OAuth server configuration.
            </p>
          </div>
          {gmail.connected ? <Badge variant="success">Connected</Badge> : <Badge variant="warning">Not connected</Badge>}
        </div>
        {notice && (
          <div className="rounded-xl border border-border bg-white/[0.02] p-3 text-xs text-muted-foreground">{notice}</div>
        )}
        <div className="flex flex-wrap items-center gap-3">
          {gmail.connected ? (
            <>
              <div className="inline-flex items-center gap-2 rounded-xl border border-border bg-white/[0.02] px-3 py-2 text-xs">
                <Mail className="h-4 w-4 text-[#a99fff]" /> {gmail.email}
              </div>
              <Button variant="outline" size="sm" onClick={disconnect} disabled={Boolean(busy)}>
                {busy === "gmail" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Unplug className="h-4 w-4" />}
                Disconnect
              </Button>
            </>
          ) : (
            <a href="/api/gmail/connect">
              <Button size="sm" variant="outline" disabled={!gmail.configured}>
                <Mail className="h-4 w-4" /> Connect Gmail
              </Button>
            </a>
          )}
          {!gmail.configured && (
            <span className="text-[11px] text-muted-foreground">
              Set <code>GOOGLE_CLIENT_ID</code>, <code>GOOGLE_CLIENT_SECRET</code> and <code>GOOGLE_REDIRECT_URI</code>.
            </span>
          )}
        </div>
      </Card>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-[#0c0e17]/95 p-3 shadow-2xl backdrop-blur">
        <Button onClick={save} disabled={Boolean(busy)}>
          {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save automation settings
        </Button>
        {error && (
          <span className="inline-flex items-center gap-1.5 text-xs text-red-300">
            <XCircle className="h-3.5 w-3.5" /> {error}
          </span>
        )}
        {message && (
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> {message}
          </span>
        )}
      </div>
    </div>
  );
}
