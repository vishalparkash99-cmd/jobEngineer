"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, Radar, RefreshCw, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";

type AdapterInfo = {
  id: string;
  name: string;
  description: string;
  kind: string;
  requiresConfig: boolean;
};

type SourceResult = {
  source: string;
  fetched: number;
  inserted: number;
  updated: number;
  duplicates: number;
  errors: string[];
};

type DiscoveryResponse = {
  results: SourceResult[];
  discovered: number;
  evaluated: number;
  relevant: number;
  error?: string;
};

export function DiscoverRunner({
  adapters,
  enabledSources,
  includeDemoByDefault,
}: {
  adapters: AdapterInfo[];
  enabledSources: string[];
  includeDemoByDefault: boolean;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(enabledSources);
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(30);
  const [includeDemo, setIncludeDemo] = useState(includeDemoByDefault);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DiscoveryResponse | null>(null);

  function toggle(id: string) {
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  }

  async function run() {
    if (!selected.length && !includeDemo) {
      setError("Select at least one source (or enable demo fixtures).");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/jobs/discover", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sources: selected,
          query: query.trim() || undefined,
          limitPerSource: limit,
          includeDemo,
          sync: true,
        }),
      });
      const data = (await response.json()) as DiscoveryResponse;
      if (!response.ok) throw new Error(data.error || "Discovery failed.");
      setResult(data);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Discovery failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1.4fr_1fr]">
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold">Sources</h2>
            <p className="text-xs text-muted-foreground">Choose which adapters to run. Existing jobs are deduplicated.</p>
          </div>
          <Badge variant="outline">{selected.length} selected</Badge>
        </div>
        <div className="space-y-2">
          {adapters.map((adapter) => {
            const active = selected.includes(adapter.id);
            return (
              <button
                key={adapter.id}
                type="button"
                onClick={() => toggle(adapter.id)}
                className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors ${
                  active ? "border-primary/40 bg-primary/10" : "border-border bg-white/[0.02] hover:bg-white/[0.04]"
                }`}
              >
                <span
                  className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                    active ? "border-primary bg-primary text-white" : "border-border"
                  }`}
                >
                  {active && <CheckCircle2 className="h-3 w-3" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium">{adapter.name}</span>
                    <Badge variant={adapter.kind === "demo" ? "warning" : "muted"}>{adapter.kind}</Badge>
                    {adapter.requiresConfig && <Badge variant="outline">env config</Badge>}
                  </span>
                  <span className="mt-1 block text-xs text-muted-foreground">{adapter.description}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      <div className="space-y-6">
        <Card className="space-y-4 p-5">
          <div className="space-y-2">
            <Label htmlFor="query">Search query (optional)</Label>
            <Input
              id="query"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="e.g. full stack typescript"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="limit">Jobs per source</Label>
            <Input
              id="limit"
              type="number"
              min={1}
              max={100}
              value={limit}
              onChange={(event) => setLimit(Number(event.target.value))}
            />
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border bg-white/[0.02] p-3">
            <div>
              <div className="text-sm font-medium">Include demo fixtures</div>
              <div className="text-[11px] text-muted-foreground">Local jobs with a safe demo apply page.</div>
            </div>
            <Switch checked={includeDemo} onCheckedChange={setIncludeDemo} label="Include demo fixtures" />
          </div>
          <Button className="w-full" onClick={run} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Radar className="h-4 w-4" />}
            {loading ? "Discovering and matching…" : "Run discovery"}
          </Button>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Discovery runs synchronously, then every new job is scored against your profile. In autonomous mode,
            selected matches can be queued for document generation.
          </p>
          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">
              <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
            </div>
          )}
          {result && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Badge variant="success">{result.discovered} jobs saved</Badge>
                <Badge variant="info">{result.evaluated} scored</Badge>
                <Badge variant="primary">{result.relevant} relevant</Badge>
              </div>
              <div className="space-y-2">
                {result.results.map((source) => (
                  <div key={source.source} className="rounded-lg border border-border bg-black/20 p-2.5 text-[11px]">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{source.source}</span>
                      <span className="text-muted-foreground">
                        {source.inserted} new · {source.updated} updated · {source.duplicates} skipped
                      </span>
                    </div>
                    {source.errors.length > 0 && (
                      <div className="mt-1 space-y-0.5 text-amber-300">
                        {source.errors.map((message, index) => (
                          <div key={index} className="flex items-start gap-1">
                            <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {message}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <RefreshCw className="h-4 w-4 text-[#a99fff]" /> Autonomous discovery
          </div>
          <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
            When the worker is running, discovery repeats on the interval set in Automation Settings. Manual runs
            always work without Redis.
          </p>
        </Card>
      </div>
    </div>
  );
}
