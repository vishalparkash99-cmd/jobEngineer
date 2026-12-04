import crypto from "node:crypto";
import { extractSkills, normalizeSkillList } from "@/lib/discovery/skills";
import type { NormalizedJob, RawJob } from "@/lib/discovery/types";

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: "\"",
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  hellip: "…",
  copy: "©",
  reg: "®",
  trade: "™",
  bull: "•",
};

export function decodeEntities(value: string) {
  return value
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => safeFromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_, dec) => safeFromCodePoint(parseInt(dec, 10)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
}

function safeFromCodePoint(code: number) {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return "";
  try {
    return String.fromCodePoint(code);
  } catch {
    return "";
  }
}

/**
 * Converts untrusted job HTML to safe plain text. We intentionally never render
 * external HTML in the app, so this is the only place HTML is handled.
 */
export function htmlToText(html: string): string {
  if (!html) return "";
  let text = html;
  text = text.replace(/<script[\s\S]*?<\/script>/gi, " ");
  text = text.replace(/<style[\s\S]*?<\/style>/gi, " ");
  text = text.replace(/<noscript[\s\S]*?<\/noscript>/gi, " ");
  text = text.replace(/<(br|hr)\s*\/?>/gi, "\n");
  text = text.replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n");
  text = text.replace(/<li[^>]*>/gi, "• ");
  text = text.replace(/<[^>]+>/g, " ");
  text = decodeEntities(text);
  text = text.replace(/\u00a0/g, " ");
  text = text.replace(/[ \t]+\n/g, "\n").replace(/[ \t]{2,}/g, " ");
  text = text.replace(/\n{3,}/g, "\n\n");
  return text.trim();
}

export function parseExperience(text: string | null | undefined): string | null {
  if (!text) return null;
  const range = text.match(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)/i);
  if (range) return `${range[1]}-${range[2]} years`;
  const plus = text.match(/(\d{1,2})\s*\+\s*(?:years?|yrs?)/i);
  if (plus) return `${plus[1]}+ years`;
  const single = text.match(/(\d{1,2})\s*(?:years?|yrs?)/i);
  if (single) return `${single[1]} years`;
  return null;
}

export function parseSalary(
  text: string | null | undefined,
): { min?: number; max?: number; currency?: string } {
  if (!text) return {};
  const lower = text.toLowerCase();
  let currency = "USD";
  if (lower.includes("₹") || lower.includes("inr") || lower.includes("lpa")) currency = "INR";
  else if (lower.includes("€") || lower.includes("eur")) currency = "EUR";
  else if (lower.includes("£") || lower.includes("gbp")) currency = "GBP";

  // Handle ranges where the unit is written once at the end (common in INR
  // postings such as "₹18-28 LPA") before the generic token scan.
  const lpaRange = lower.match(
    /(\d+(?:[.,]\d+)?)\s*(?:-|–|to)\s*(\d+(?:[.,]\d+)?)\s*(?:lpa|lakhs?|lacs?)/,
  );
  if (lpaRange) {
    const min = Number(lpaRange[1].replace(",", ""));
    const max = Number(lpaRange[2].replace(",", ""));
    if (Number.isFinite(min) && Number.isFinite(max)) {
      return { min: min * 100000, max: max * 100000, currency };
    }
  }

  const numbers: number[] = [];
  const matches = lower.match(/(\d+(?:[.,]\d+)?)\s*(k|m|lpa|lakh|lakhs|lacs)?/gi) || [];
  for (const match of matches) {
    const value = Number(match.replace(/[^0-9.]/g, "").replace(",", ""));
    if (!Number.isFinite(value) || value <= 0) continue;
    if (/k/i.test(match)) numbers.push(value * 1000);
    else if (/m/i.test(match) && !/lpa|lakh|lacs/i.test(match)) numbers.push(value * 1000000);
    else if (/lpa|lakh|lacs/i.test(match)) numbers.push(value * 100000);
    else numbers.push(value);
  }
  if (numbers.length === 0) return { currency };
  const sorted = [...numbers].sort((a, b) => a - b);
  return {
    min: sorted[0],
    max: sorted.length > 1 ? sorted[sorted.length - 1] : undefined,
    currency,
  };
}

export function parseEmploymentType(text: string | null | undefined): string | null {
  if (!text) return null;
  const lower = text.toLowerCase();
  if (lower.includes("part")) return "Part-time";
  if (lower.includes("contract")) return "Contract";
  if (lower.includes("intern")) return "Internship";
  if (lower.includes("temporary")) return "Temporary";
  if (lower.includes("freelance")) return "Freelance";
  if (lower.includes("full")) return "Full-time";
  return null;
}

export function detectRemote(description: string, location: string | null | undefined, flags?: { remote?: boolean; hybrid?: boolean }) {
  const blob = `${location ?? ""} ${description}`.toLowerCase();
  const remote = flags?.remote ?? /remote|work from home|anywhere|distributed/.test(blob);
  const hybrid = flags?.hybrid ?? /hybrid|partially remote|days? (?:a|per) week in (?:the )?office/.test(blob);
  return { remote: remote && !hybrid, hybrid };
}

function cleanPart(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function jobFingerprint(title: string, company: string, location?: string | null) {
  const city = (location || "").split(/[,;(/|]/)[0] || "";
  const material = `${cleanPart(title)}|${cleanPart(company)}|${cleanPart(city)}`;
  return crypto.createHash("sha256").update(material).digest("hex");
}

function extId(raw: RawJob) {
  const base = raw.externalId || raw.applicationUrl || `${raw.title}-${raw.company}`;
  return base.replace(/[^a-zA-Z0-9._:-]/g, "-").slice(0, 180);
}

export function normalizeJob(raw: RawJob): NormalizedJob {
  const title = htmlToText(raw.title || "Untitled role").slice(0, 250);
  const company = htmlToText(raw.company || "Unknown company").slice(0, 200);
  const description = htmlToText(raw.description || "").slice(0, 60000);
  const location = raw.location ? htmlToText(raw.location).slice(0, 200) : null;
  const remoteFlags = detectRemote(description, location, { remote: raw.remote, hybrid: raw.hybrid });

  const descriptionSkills = extractSkills(`${title} ${description}`);
  const requiredSkills = normalizeSkillList([...(raw.requiredSkills ?? []), ...descriptionSkills]).slice(0, 40);
  const preferredSkills = normalizeSkillList(raw.preferredSkills ?? []).filter(
    (skill) => !requiredSkills.some((r) => r.toLowerCase() === skill.toLowerCase()),
  );

  const salaryFromText = !raw.salaryMin ? parseSalary(`${title} ${description}`) : {};
  const requiredExperience =
    raw.requiredExperience || parseExperience(`${title} ${description}`) || null;

  const deadline = raw.applicationDeadline ? new Date(raw.applicationDeadline) : null;
  const expired = Boolean(deadline && !Number.isNaN(deadline.getTime()) && deadline.getTime() < Date.now());

  return {
    source: raw.source,
    externalId: extId(raw),
    title,
    company,
    description,
    location,
    remote: remoteFlags.remote,
    hybrid: remoteFlags.hybrid,
    employmentType: raw.employmentType || parseEmploymentType(description),
    requiredExperience,
    requiredSkills,
    preferredSkills,
    salaryMin: raw.salaryMin ?? salaryFromText.min ?? null,
    salaryMax: raw.salaryMax ?? salaryFromText.max ?? null,
    salaryCurrency: raw.salaryCurrency || salaryFromText.currency || null,
    postedAt: raw.postedAt && !Number.isNaN(new Date(raw.postedAt).getTime()) ? new Date(raw.postedAt) : null,
    applicationDeadline: deadline && !Number.isNaN(deadline.getTime()) ? deadline : null,
    applicationUrl: raw.applicationUrl || null,
    applyEmail: raw.applyEmail || extractEmail(description),
    isDemo: raw.isDemo ?? false,
    raw: raw.raw,
    fingerprint: jobFingerprint(title, company, location),
    status: expired ? "EXPIRED" : "ACTIVE",
  };
}

export function extractEmail(text: string): string | null {
  const matches = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g);
  if (!matches) return null;
  const filtered = matches.filter(
    (email) => !/example\.com|domain\.com|email\.com|yourcompany/i.test(email),
  );
  return filtered[0]?.toLowerCase() ?? null;
}
