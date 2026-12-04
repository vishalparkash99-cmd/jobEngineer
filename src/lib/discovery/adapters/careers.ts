import { fetchText } from "@/lib/discovery/http";
import { extractSkills } from "@/lib/discovery/skills";
import type { DiscoveryContext, JobSourceAdapter, RawJob } from "@/lib/discovery/types";

type JsonLdJob = {
  "@type"?: string | string[];
  title?: string;
  description?: string;
  datePosted?: string;
  validThrough?: string;
  employmentType?: string | string[];
  hiringOrganization?: { name?: string } | string;
  jobLocation?: unknown;
  url?: string;
};

function getCareersUrls(): string[] {
  return (process.env.CAREERS_URLS || "")
    .split(",")
    .map((url) => url.trim())
    .filter((url) => /^https?:\/\//i.test(url));
}

function flattenLocation(value: unknown): string | null {
  if (!value) return null;
  const first = Array.isArray(value) ? value[0] : value;
  if (typeof first === "string") return first;
  if (typeof first === "object" && first !== null) {
    const obj = first as Record<string, unknown>;
    const address = obj.address as Record<string, unknown> | undefined;
    if (address) {
      return [address.addressLocality, address.addressRegion, address.addressCountry]
        .filter(Boolean)
        .join(", ");
    }
    if (typeof obj.name === "string") return obj.name;
  }
  return null;
}

function extractJsonLd(html: string): JsonLdJob[] {
  const out: JsonLdJob[] = [];
  const regex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim()) as unknown;
      const items = Array.isArray(parsed)
        ? parsed
        : typeof parsed === "object" && parsed && "@graph" in parsed
          ? ((parsed as { "@graph": unknown[] })["@graph"] ?? [])
          : [parsed];
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        const type = (item as JsonLdJob)["@type"];
        const types = Array.isArray(type) ? type : [type];
        if (types.includes("JobPosting")) out.push(item as JsonLdJob);
      }
    } catch {
      // ignore malformed blocks
    }
  }
  return out;
}

/**
 * Reads schema.org JobPosting JSON-LD from company career pages. No login,
 * scraping of protected pages, or anti-bot bypass is attempted.
 */
export const careersAdapter: JobSourceAdapter = {
  id: "careers",
  name: "Company career pages",
  description: "Reads public schema.org JobPosting JSON-LD. Configure CAREERS_URLS.",
  kind: "careers",
  requiresConfig: true,
  async discover(context: DiscoveryContext): Promise<RawJob[]> {
    const urls = getCareersUrls();
    const jobs: RawJob[] = [];
    const query = context.query?.toLowerCase();

    for (const pageUrl of urls) {
      if (jobs.length >= context.limit) break;
      try {
        const html = await fetchText(pageUrl, { userAgent: context.userAgent });
        const host = new URL(pageUrl).hostname.replace(/^www\./, "");
        for (const item of extractJsonLd(html)) {
          if (jobs.length >= context.limit) break;
          if (!item.title) continue;
          const description = item.description || "";
          if (query && !`${item.title} ${description}`.toLowerCase().includes(query)) continue;
          const company =
            typeof item.hiringOrganization === "string"
              ? item.hiringOrganization
              : item.hiringOrganization?.name || host;
          jobs.push({
            source: `careers:${host}`,
            externalId: item.url || `${item.title}-${item.datePosted || ""}`,
            title: item.title,
            company,
            description,
            location: flattenLocation(item.jobLocation),
            remote: /remote/i.test(JSON.stringify(item.jobLocation) + description),
            employmentType: Array.isArray(item.employmentType)
              ? item.employmentType[0]
              : item.employmentType || null,
            requiredExperience: null,
            requiredSkills: extractSkills(`${item.title} ${description}`),
            postedAt: item.datePosted ? new Date(item.datePosted) : null,
            applicationDeadline: item.validThrough ? new Date(item.validThrough) : null,
            applicationUrl: item.url || pageUrl,
            raw: { careersPage: pageUrl },
          });
        }
      } catch (error) {
        context.logger?.(`Careers page failed: ${pageUrl}`, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return jobs;
  },
};
