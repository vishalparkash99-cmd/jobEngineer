"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CheckCircle2, Cpu, KeyRound, Loader2, PlugZap, ShieldCheck, Trash2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Provider = "google" | "openai" | "anthropic" | "openrouter";

type ProviderStatus = {
  provider: Provider;
  label: string;
  configured: boolean;
  source: string | null;
  hint: string | null;
  defaultModel: string;
  selected: boolean;
};

type Usage = { requests: number; promptTokens: number; completionTokens: number; totalTokens: number };

export function AiConfig({
  providers,
  selected,
  usage,
}: {
  providers: ProviderStatus[];
  selected: { provider: Provider; model: string | null };
  usage: Usage;
}) {
  const router = useRouter();
  const [provider, setProvider] = useState<Provider>(selected.provider);
  const [model, setModel] = useState(selected.model || providers.find((p) => p.provider === selected.provider)?.defaultModel || "");
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [latency, setLatency] = useState<number | null>(null);

  const active = providers.find((item) => item.provider === provider);

  function changeProvider(next: Provider) {
    setProvider(next);
    setModel(providers.find((item) => item.provider === next)?.defaultModel || "");
    setApiKey("");
    setError(null);
    setMessage(null);
    setLatency(null);
  }

  async function save(withTest: boolean) {
    if (!apiKey.trim()) {
      setError("Enter an API key to save.");
      return;
    }
    setBusy(withTest ? "save-test" : "save");
    setError(null);
    setMessage(null);
    setLatency(null);
    try {
      const response = await fetch("/api/ai/credentials", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider, apiKey: apiKey.trim(), model: model.trim() || undefined, test: withTest }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save the key.");
      setMessage(`Saved ${active?.label ?? provider} key and selected ${data.model}.`);
      setApiKey("");
      if (data.test?.latencyMs) setLatency(data.test.latencyMs);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the key.");
    } finally {
      setBusy(null);
    }
  }

  async function testSaved() {
    setBusy("test");
    setError(null);
    setMessage(null);
    setLatency(null);
    try {
      const response = await fetch("/api/ai/test", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ provider, model: model.trim() || undefined }),
      });
      const data = await response.json();
      if (!response.ok || !data.ok) throw new Error(data.message || "Connection test failed.");
      setMessage(`Connection successful${data.model ? ` with ${data.model}` : ""}.`);
      if (data.latencyMs) setLatency(data.latencyMs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connection test failed.");
    } finally {
      setBusy(null);
    }
  }

  async function removeKey() {
    if (!window.confirm(`Delete the stored ${active?.label ?? provider} key?`)) return;
    setBusy("remove");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/ai/credentials?provider=${provider}`, { method: "DELETE" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not delete the key.");
      setMessage("Stored key deleted.");
      setApiKey("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the key.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1.2fr_1fr]">
      <Card className="space-y-5 p-5">
        <div>
          <h2 className="text-sm font-semibold">Bring your own key</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            Keys are encrypted with AES-256-GCM before storage and are never returned to the browser.
          </p>
        </div>

        <div className="space-y-2">
          <Label>Provider</Label>
          <div className="grid gap-2 sm:grid-cols-2">
            {providers.map((item) => (
              <button
                key={item.provider}
                type="button"
                onClick={() => changeProvider(item.provider)}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  provider === item.provider
                    ? "border-primary/50 bg-primary/10"
                    : "border-border bg-white/[0.02] hover:bg-white/[0.04]"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">{item.label}</span>
                  {item.selected && <Badge variant="success">active</Badge>}
                </div>
                <div className="mt-1 text-[10px] text-muted-foreground">
                  {item.configured ? `Configured${item.source === "env" ? " via env" : ""}` : "Not configured"}
                  {item.hint ? ` · ${item.hint}` : ""}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="model">Model id</Label>
            <Input
              id="model"
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder={active?.defaultModel}
            />
            <p className="text-[10px] text-muted-foreground">
              Default suggestion: <code>{active?.defaultModel}</code>. Verify current ids with your provider.
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="apiKey">API key</Label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="apiKey"
                type="password"
                autoComplete="off"
                value={apiKey}
                onChange={(event) => setApiKey(event.target.value)}
                placeholder={active?.configured ? "Enter a new key to replace" : "Paste your key"}
                className="pl-9"
              />
            </div>
            <p className="text-[10px] text-muted-foreground">
              Environment keys are used as a fallback when no personal key is stored.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => save(true)} disabled={Boolean(busy)}>
            {busy === "save-test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <PlugZap className="h-4 w-4" />}
            Save & test
          </Button>
          <Button variant="outline" onClick={() => save(false)} disabled={Boolean(busy)}>
            {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Save without test
          </Button>
          <Button variant="ghost" onClick={testSaved} disabled={Boolean(busy)}>
            {busy === "test" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Cpu className="h-4 w-4" />}
            Test saved config
          </Button>
          {active?.source === "user" && (
            <Button variant="ghost" className="text-red-300 hover:text-red-200" onClick={removeKey} disabled={Boolean(busy)}>
              {busy === "remove" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Remove key
            </Button>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </div>
        )}
        {message && (
          <div className="flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              {message}
              {latency ? ` ${latency}ms` : ""}
            </div>
          </div>
        )}
      </Card>

      <div className="space-y-6">
        <Card className="p-5">
          <h2 className="text-sm font-semibold">Token usage</h2>
          <div className="mt-3 grid grid-cols-2 gap-3">
            {[
              { label: "Requests", value: usage.requests.toLocaleString() },
              { label: "Total tokens", value: usage.totalTokens.toLocaleString() },
              { label: "Prompt", value: usage.promptTokens.toLocaleString() },
              { label: "Completion", value: usage.completionTokens.toLocaleString() },
            ].map((stat) => (
              <div key={stat.label} className="rounded-xl border border-border bg-white/[0.02] p-3">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{stat.label}</div>
                <div className="mt-1 text-lg font-semibold">{stat.value}</div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-muted-foreground">
            Usage is tracked locally per request; it is not billing data from your provider.
          </p>
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="h-4 w-4 text-emerald-400" /> Key handling
          </div>
          <ul className="mt-2 space-y-1.5 text-[11px] leading-relaxed text-muted-foreground">
            <li>• Stored ciphertext only; decrypted in server memory at call time.</li>
            <li>• Never included in logs, API responses, or client props.</li>
            <li>• Deleting a key removes it immediately; env fallback may still apply.</li>
            <li>• AI failures fall back to deterministic document builders instead of inventing facts.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}
