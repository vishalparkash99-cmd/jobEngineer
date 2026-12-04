import { fetchJson } from "@/lib/discovery/http";
import { extractSkills } from "@/lib/discovery/skills";
import type { DiscoveryContext, JobSourceAdapter, RawJob } from "@/lib/discovery/types";

type RemoteOkJob = {
  id: string;
  slug: string;
  company: string;
  position: string;
  tags: string[];
  description: string;
  location: string;
  salary_min?: number;
  salary_max?: number;
  apply_url?: string;
  url: string;
  date: string;
};

export const remoteOkAdapter: JobSourceAdapter = {
  id: "remoteok",
  name: "Remote OK",
  description: "Public remote jobs API. Attribution and a follow link are required.",
  kind: "api",
  async discover(context: DiscoveryContext): Promise<RawJob[]> {
    const data = await fetchJson<Array<RemoteOkJob & { legal?: string }>>(
      "https://remoteok.com/api",
      { userAgent: context.userAgent, timeoutMs: 25000 },
    );
    const query = context.query?.toLowerCase();
    return data
      .filter((job) => job.id && job.position)
      .filter((job) => !query || `${job.position} ${job.company} ${job.description}`.toLowerCase().includes(query))
      .slice(0, context.limit)
      .map((job) => ({
        source: "remoteok",
        externalId: String(job.id),
        title: job.position,
        company: job.company,
        description: job.description,
        location: job.location || "Remote",
        remote: true,
        requiredSkills: extractSkills(`${job.tags?.join(" ") ?? ""} ${job.position}`),
        salaryMin: job.salary_min ? job.salary_min * 1000 : undefined,
        salaryMax: job.salary_max ? job.salary_max * 1000 : undefined,
        salaryCurrency: job.salary_min ? "USD" : undefined,
        postedAt: job.date ? new Date(job.date) : null,
        applicationUrl: job.apply_url || job.url,
        raw: { tags: job.tags, source_url: job.url },
      }));
  },
};
