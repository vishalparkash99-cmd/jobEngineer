import Parser from "rss-parser";
import { extractEmail, htmlToText, parseExperience, parseSalary } from "@/lib/discovery/normalize";
import { extractSkills } from "@/lib/discovery/skills";
import type { DiscoveryContext, JobSourceAdapter, RawJob } from "@/lib/discovery/types";
import { fetchText } from "@/lib/discovery/http";

const parser = new Parser({
  timeout: 20000,
  headers: { "user-agent": "Job EngineerAI/0.1" },
});

function guessCompany(title: string, fallback: string) {
  const at = title.match(/\s+(?:at|@)\s+(.+)$/i);
  if (at) return at[1].trim();
  const dash = title.split(/\s[-–|]\s/);
  if (dash.length > 1) return dash[dash.length - 1].trim();
  return fallback;
}

export function getRssFeeds(): string[] {
  return (process.env.RSS_FEEDS || "")
    .split(",")
    .map((feed) => feed.trim())
    .filter((feed) => /^https?:\/\//i.test(feed));
}

export const rssAdapter: JobSourceAdapter = {
  id: "rss",
  name: "RSS job feeds",
  description: "Any public RSS/Atom job feed. Configure with RSS_FEEDS (comma separated URLs).",
  kind: "rss",
  requiresConfig: true,
  async discover(context: DiscoveryContext): Promise<RawJob[]> {
    const feeds = getRssFeeds();
    const jobs: RawJob[] = [];
    const query = context.query?.toLowerCase();

    for (const feedUrl of feeds) {
      if (jobs.length >= context.limit) break;
      try {
        const xml = await fetchText(feedUrl, { userAgent: context.userAgent });
        const feed = await parser.parseString(xml);
        const host = new URL(feedUrl).hostname.replace(/^www\./, "");
        for (const item of feed.items) {
          if (jobs.length >= context.limit) break;
          const title = item.title || "Untitled role";
          const description = item.content || item.contentSnippet || item.summary || "";
          if (query && !`${title} ${description}`.toLowerCase().includes(query)) continue;
          const salary = parseSalary(`${title} ${description}`);
          jobs.push({
            source: `rss:${host}`,
            externalId: item.guid || item.link || `${title}-${item.isoDate || item.pubDate || ""}`,
            title,
            company: guessCompany(title, feed.title || host),
            description,
            location: item.categories?.find((c) => /remote|hybrid|onsite|india/i.test(c)) ?? null,
            remote: /remote/i.test(`${title} ${description}`),
            hybrid: /hybrid/i.test(`${title} ${description}`),
            employmentType: null,
            requiredExperience: parseExperience(`${title} ${description}`),
            requiredSkills: extractSkills(`${title} ${description}`),
            salaryMin: salary.min,
            salaryMax: salary.max,
            salaryCurrency: salary.currency,
            postedAt: item.isoDate ? new Date(item.isoDate) : item.pubDate ? new Date(item.pubDate) : null,
            applicationUrl: item.link || null,
            applyEmail: extractEmail(htmlToText(description)),
            raw: { feed: feedUrl, categories: item.categories },
          });
        }
      } catch (error) {
        context.logger?.(`RSS feed failed: ${feedUrl}`, {
          error: error instanceof Error ? error.message : String(error),
        });
      }
    }
    return jobs;
  },
};
