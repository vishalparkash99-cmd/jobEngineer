"use client";

import { useState } from "react";
import { PauseCircle, PlayCircle, Radar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useRouter } from "next/navigation";

export function AutopilotControls({ paused, autoDiscoveryEnabled }: { paused: boolean; autoDiscoveryEnabled: boolean }) {
  const router = useRouter();
  const [loading, setLoading] = useState<"toggle" | "run" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  async function toggle() {
    setLoading("toggle");
    setMsg(null);
    try {
      await fetch("/api/settings", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ automationPaused: !paused, autoDiscoveryEnabled: !paused ? autoDiscoveryEnabled : true }),
      });
      router.refresh();
    } finally {
      setLoading(null);
    }
  }

  async function runNow() {
    setLoading("run");
    setMsg(null);
    try {
      const res = await fetch("/api/automation/run", { method: "POST" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Run failed");
      setMsg(data.queued ? "Queued." : `Found ${data.discovered ?? 0} jobs.`);
      router.refresh();
    } catch (e) {
      setMsg(e instanceof Error ? e.message : "Run failed");
    } finally {
      setLoading(null);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onClick={runNow} disabled={loading !== null || paused}>
        <Radar className="h-4 w-4" />
        {loading === "run" ? "Running..." : "Run now"}
      </Button>
      <Button variant={paused ? "default" : "outline"} size="sm" onClick={toggle} disabled={loading !== null}>
        {paused ? <PlayCircle className="h-4 w-4" /> : <PauseCircle className="h-4 w-4" />}
        {loading === "toggle" ? "Saving..." : paused ? "Resume" : "Pause"}
      </Button>
      {msg && <span className="text-[11px] text-muted-foreground">{msg}</span>}
    </div>
  );
}
