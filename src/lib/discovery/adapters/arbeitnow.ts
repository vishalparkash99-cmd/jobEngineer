import { fetchJson } from "@/lib/discovery/http";
import { extractSkills } from "@/lib/discovery/skills";
import type { DiscoveryContext, JobSourceAdapter, RawJob } from "@/lib/discovery/types";

type ArbeitnowJob = {
  slug: string;
  company_name: string;
  title: string;
  description: string;
  remote: boolean;
  url: string;
  tags: string[];
  job_types: string[];
  location: string;
  created_at: number;
};

export const arbeitnowAdapter: JobSourceAdapter = {
  id: "arbeitnow",
  name: "Arbeitnow",
  description: "Free public job board API with European and remote roles.",
  kind: "api",
  async discover(context: DiscoveryContext): Promise<RawJob[]> {
    const data = await fetchJson<{ data: ArbeitnowJob[] }>(
      "https://www.arbeitnow.com/api/job-board-api",
      { userAgent: context.userAgent, timeoutMs: 25000 },
    );
    const query = context.query?.toLowerCase();
    return (data.data ?? [])
      .filter((job) => !query || `${job.title} ${job.company_name} ${job.description}`.toLowerCase().includes(query))
      .slice(0, context.limit)
      .map((job) => ({
        source: "arbeitnow",
        externalId: job.slug,
        title: job.title,
        company: job.company_name,
        description: job.description,
        location: job.location || (job.remote ? "Remote" : null),
        remote: job.remote,
        employmentType: job.job_types?.[0] ?? null,
        requiredSkills: extractSkills(`${job.tags?.join(" ") ?? ""} ${job.title}`),
        postedAt: job.created_at ? new Date(job.created_at * 1000) : null,
        applicationUrl: job.url,
        raw: { tags: job.tags, job_types: job.job_types },
      }));
  },
};
