import { arbeitnowAdapter } from "@/lib/discovery/adapters/arbeitnow";
import { careersAdapter } from "@/lib/discovery/adapters/careers";
import { demoAdapter } from "@/lib/discovery/adapters/demo";
import { remoteOkAdapter } from "@/lib/discovery/adapters/remoteok";
import { remotiveAdapter } from "@/lib/discovery/adapters/remotive";
import { rssAdapter } from "@/lib/discovery/adapters/rss";
import type { JobSourceAdapter } from "@/lib/discovery/types";

const ADAPTERS: JobSourceAdapter[] = [
  remotiveAdapter,
  arbeitnowAdapter,
  remoteOkAdapter,
  rssAdapter,
  careersAdapter,
  demoAdapter,
];

export function getAdapters(): JobSourceAdapter[] {
  return ADAPTERS;
}

export function getAdapter(id: string): JobSourceAdapter | undefined {
  return ADAPTERS.find((adapter) => adapter.id === id);
}

export function listAdapterInfo() {
  return ADAPTERS.map((adapter) => ({
    id: adapter.id,
    name: adapter.name,
    description: adapter.description,
    kind: adapter.kind,
    requiresConfig: Boolean(adapter.requiresConfig),
  }));
}

export type { JobSourceAdapter, RawJob, DiscoveryContext, DiscoveryResult } from "@/lib/discovery/types";
