import { fetchJson } from "@/lib/discovery/http";
import { extractSkills } from "@/lib/discovery/skills";
import type { DiscoveryContext, JobSourceAdapter, RawJob } from "@/lib/discovery/types";

type RemotiveJob = {
  id: number;
  url: string;
  title: string;
  company_name: string;
  category: string;
  tags: string[];
  job_type: string;
  publication_date: string;
  candidate_required_location: string;
  salary: string;
  description: string;
};

export const remotiveAdapter: JobSourceAdapter = {
  id: "remotive",
  name: "Remotive",
  description: "Public remote job API. Attribution to Remotive is required.",
  kind: "api",
  async discover(context: DiscoveryContext): Promise<RawJob[]> {
    const data = await fetchJson<{ jobs: RemotiveJob[] }>(
      "https://remotive.com/api/remote-jobs?limit=100",
      { userAgent: context.userAgent, timeoutMs: 25000 },
    );
    const query = context.query?.toLowerCase();
    return (data.jobs ?? [])
      .filter((job) => !query || `${job.title} ${job.company_name} ${job.description}`.toLowerCase().includes(query))
      .slice(0, context.limit)
      .map((job) => ({
        source: "remotive",
        externalId: String(job.id),
        title: job.title,
        company: job.company_name,
        description: job.description,
        location: job.candidate_required_location || "Remote",
        remote: true,
        employmentType: job.job_type,
        requiredSkills: extractSkills(`${job.tags.join(" ")} ${job.title}`),
        salaryCurrency: job.salary?.includes("$") ? "USD" : undefined,
        postedAt: job.publication_date ? new Date(job.publication_date) : null,
        applicationUrl: job.url,
        raw: { category: job.category, tags: job.tags, salary: job.salary },
      }));
  },
};
