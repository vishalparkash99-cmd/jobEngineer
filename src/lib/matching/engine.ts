import { canonicalSkill } from "@/lib/discovery/skills";
import { uniqueStrings } from "@/lib/utils";

export const MATCH_WEIGHTS = {
  technical: 0.3,
  experience: 0.2,
  responsibilities: 0.2,
  designation: 0.15,
  location: 0.15,
} as const;

export const ENGINE_VERSION = "1.0.0";

export type ExperienceItem = {
  title?: string;
  company?: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  location?: string;
};

export type ProjectItem = {
  name?: string;
  description?: string;
  technologies?: string[] | string;
};

export type MatchProfile = {
  fullName?: string | null;
  skills: string[];
  totalExperience?: number | null;
  currentDesignation?: string | null;
  summary?: string | null;
  experience?: ExperienceItem[];
  projects?: ProjectItem[];
  preferredLocations?: string[];
  currentLocation?: string | null;
  relocationReady?: boolean;
};

export type MatchJob = {
  title: string;
  company: string;
  description: string;
  location?: string | null;
  remote: boolean;
  hybrid: boolean;
  employmentType?: string | null;
  requiredExperience?: string | null;
  requiredSkills: string[];
  preferredSkills: string[];
};

export type MatchResult = {
  technicalScore: number;
  experienceScore: number;
  roleScore: number;
  locationScore: number;
  overallScore: number;
  isRelevant: boolean;
  matchedSkills: string[];
  missingSkills: string[];
  preferredMatched: string[];
  explanation: {
    summary: string;
    whySuitable: string[];
    matchedSkills: string[];
    missingSkills: string[];
    preferredMatched: string[];
    experience: { required: string | null; candidate: string | null; matches: boolean; note: string };
    location: { suitable: boolean; note: string; priority: number };
    responsibilities: { score: number; note: string };
    designation: { score: number; note: string };
    concerns: string[];
    scoreBreakdown: Record<string, { score: number; weight: number; contribution: number }>;
  };
};

const STOPWORDS = new Set(
  (
    "a an and are as at be by for from has have in into is it its of on or our that the their " +
    "this to with we will you your role team work working experience years year strong good " +
    "using build building develop developing design designing new using across within who what " +
    "ability able etc plus preferred required requirements responsibilities about company job " +
    "candidate candidates apply please ideal must should would can may more than also other"
  ).split(" "),
);

export function tokenize(text: string | null | undefined): string[] {
  if (!text) return [];
  return text
    .toLowerCase()
    .replace(/[^a-z0-9+#.\s]/g, " ")
    .split(/\s+/)
    .map((token) => token.replace(/^\.+|\.+$/g, ""))
    .filter((token) => token.length > 2 && !STOPWORDS.has(token));
}

function skillKey(value: string) {
  return canonicalSkill(value).toLowerCase().replace(/[^a-z0-9+#.]/g, "");
}

function intersection(a: string[], b: string[]): string[] {
  const bKeys = new Set(b.map(skillKey));
  return uniqueStrings(a.filter((skill) => bKeys.has(skillKey(skill))));
}

export function parseExperienceRequirement(text: string | null | undefined): { min?: number; max?: number } {
  if (!text) return {};
  const range = text.match(/(\d{1,2})\s*(?:-|–|to)\s*(\d{1,2})/i);
  if (range) return { min: Number(range[1]), max: Number(range[2]) };
  const plus = text.match(/(\d{1,2})\s*\+/);
  if (plus) return { min: Number(plus[1]) };
  const single = text.match(/(\d{1,2})/);
  if (single) return { min: Number(single[1]) };
  return {};
}

export function scoreTechnical(profile: MatchProfile, job: MatchJob) {
  const profileSkills = profile.skills ?? [];
  const required = job.requiredSkills ?? [];
  const preferred = job.preferredSkills ?? [];
  const matchedRequired = intersection(profileSkills, required);
  const preferredMatched = intersection(profileSkills, preferred);
  const missingRequired = required.filter((skill) => !matchedRequired.some((m) => skillKey(m) === skillKey(skill)));

  let score: number;
  if (required.length > 0) {
    score = (matchedRequired.length / required.length) * 100;
    // Optional skills provide a small bonus, never a penalty.
    if (preferred.length > 0 && preferredMatched.length > 0) {
      score = Math.min(100, score + (preferredMatched.length / preferred.length) * 5);
    }
  } else if (preferred.length > 0) {
    score = (preferredMatched.length / preferred.length) * 100;
  } else {
    score = 50;
  }

  return {
    score: round(score),
    matchedSkills: uniqueStrings([...matchedRequired, ...preferredMatched]),
    matchedRequired,
    missingRequired,
    preferredMatched,
  };
}

export function scoreExperience(profile: MatchProfile, job: MatchJob) {
  const requirement = parseExperienceRequirement(job.requiredExperience);
  const candidate = profile.totalExperience ?? null;
  if (requirement.min === undefined && requirement.max === undefined) {
    return {
      score: candidate === null ? 60 : 80,
      matches: true,
      note: "No explicit experience requirement found in the job description.",
      required: null as string | null,
      candidate,
    };
  }
  if (candidate === null) {
    return {
      score: 50,
      matches: true,
      note: "Your total experience is not set, so experience could not be verified.",
      required: job.requiredExperience ?? null,
      candidate,
    };
  }
  const min = requirement.min ?? 0;
  const max = requirement.max ?? Infinity;
  let score: number;
  if (candidate >= min && candidate <= max) score = 100;
  else if (candidate > max) score = Math.max(70, 100 - (candidate - max) * 5);
  else score = Math.max(0, 100 - (min - candidate) * 20);

  const matches = candidate >= min;
  const note = matches
    ? candidate > max
      ? `You have ${candidate} years of experience, above the stated ${job.requiredExperience} range — often acceptable for senior candidates.`
      : `Your ${candidate} years of experience fits the ${job.requiredExperience} requirement.`
    : `The role asks for ${job.requiredExperience}; your profile lists ${candidate} years.`;

  return { score: round(score), matches, note, required: job.requiredExperience ?? null, candidate };
}

export function scoreDesignation(profile: MatchProfile, job: MatchJob) {
  const titles = [
    profile.currentDesignation ?? "",
    ...(profile.experience ?? []).slice(0, 3).map((item) => item.title ?? ""),
  ].filter(Boolean);
  const jobTokens = new Set(tokenize(job.title));
  if (jobTokens.size === 0) return { score: 50, note: "Could not compare role titles." };

  let best = 0;
  for (const title of titles) {
    const tokens = new Set(tokenize(title));
    if (tokens.size === 0) continue;
    let overlap = 0;
    for (const token of jobTokens) if (tokens.has(token)) overlap += 1;
    best = Math.max(best, overlap / jobTokens.size);
  }
  const score = round(best * 100);
  const note =
    score >= 70
      ? "Your current and recent titles align closely with this role."
      : score >= 40
        ? "There is partial overlap between your titles and this role."
        : "The role title is a stretch from your current designation.";
  return { score, note };
}

export function scoreResponsibilities(profile: MatchProfile, job: MatchJob) {
  const jobTokens = tokenize(`${job.title} ${job.description}`);
  // Use the most frequent, longest job terms as a proxy for key responsibilities.
  const frequency = new Map<string, number>();
  for (const token of jobTokens) frequency.set(token, (frequency.get(token) ?? 0) + 1);
  const keyTerms = Array.from(frequency.entries())
    .sort((a, b) => b[1] - a[1] || b[0].length - a[0].length)
    .slice(0, 40)
    .map(([token]) => token);

  const profileText = [
    profile.summary ?? "",
    ...(profile.experience ?? []).map((item) => `${item.title ?? ""} ${item.description ?? ""}`),
    ...(profile.projects ?? []).map(
      (project) =>
        `${project.name ?? ""} ${project.description ?? ""} ${
          Array.isArray(project.technologies) ? project.technologies.join(" ") : project.technologies ?? ""
        }`,
    ),
    ...(profile.skills ?? []),
  ].join(" ");
  const profileTokens = new Set(tokenize(profileText));

  if (keyTerms.length === 0) return { score: 50, note: "Job description was too short to compare responsibilities." };
  const covered = keyTerms.filter((token) => profileTokens.has(token)).length;
  const ratio = covered / keyTerms.length;
  // Coverage of 35% of key terms is already a strong signal for prose text.
  const score = round(Math.min(100, ratio * 220));
  const note =
    score >= 70
      ? "Your summary, projects and experience cover most of the core responsibilities."
      : score >= 40
        ? "Several core responsibilities are reflected in your profile."
        : "Your profile covers only part of the described responsibilities.";
  return { score, note };
}

export function scoreLocation(profile: MatchProfile, job: MatchJob) {
  const location = (job.location ?? "").toLowerCase();
  const preferred = (profile.preferredLocations ?? []).map((l) => l.toLowerCase());
  const current = (profile.currentLocation ?? "").toLowerCase();

  const isMohali = /mohali|mohāli|sas nagar|ajitgarh/.test(location);
  if (isMohali) {
    return { score: 100, suitable: true, note: "Located in Mohali — your highest priority location.", priority: 1 };
  }
  if (job.remote && !job.hybrid) {
    return { score: 90, suitable: true, note: "Remote role — your second priority.", priority: 2 };
  }
  if (job.hybrid) {
    return { score: 80, suitable: true, note: "Hybrid role — your third priority.", priority: 3 };
  }
  const matchesPreferred = preferred.some((place) => place && location.includes(place));
  const matchesCurrent = current.length > 0 && location.includes(current);
  if (matchesPreferred || matchesCurrent) {
    return { score: 85, suitable: true, note: "Matches one of your preferred or current locations.", priority: 4 };
  }
  if (profile.relocationReady) {
    return { score: 55, suitable: true, note: "Different location, but you are open to relocation.", priority: 5 };
  }
  return { score: 25, suitable: false, note: "Location does not match your preferences and relocation is not enabled.", priority: 6 };
}

function round(value: number) {
  return Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;
}

export function matchJob(
  profile: MatchProfile,
  job: MatchJob,
  thresholds: { minTechnicalMatch?: number; minOverallMatch?: number } = {},
): MatchResult {
  const minTechnical = thresholds.minTechnicalMatch ?? 75;
  const minOverall = thresholds.minOverallMatch ?? 50;

  const technical = scoreTechnical(profile, job);
  const experience = scoreExperience(profile, job);
  const designation = scoreDesignation(profile, job);
  const responsibilities = scoreResponsibilities(profile, job);
  const location = scoreLocation(profile, job);

  const overall = round(
    technical.score * MATCH_WEIGHTS.technical +
      experience.score * MATCH_WEIGHTS.experience +
      responsibilities.score * MATCH_WEIGHTS.responsibilities +
      designation.score * MATCH_WEIGHTS.designation +
      location.score * MATCH_WEIGHTS.location,
  );

  const isRelevant = technical.score >= minTechnical && overall >= minOverall;

  const whySuitable: string[] = [];
  if (technical.matchedRequired.length > 0) {
    whySuitable.push(
      `Matches ${technical.matchedRequired.length}/${job.requiredSkills.length} required skills: ${technical.matchedRequired.join(", ")}.`,
    );
  }
  if (experience.matches) whySuitable.push(experience.note);
  if (location.suitable) whySuitable.push(location.note);
  if (designation.score >= 60) whySuitable.push(designation.note);
  if (responsibilities.score >= 60) whySuitable.push(responsibilities.note);
  if (whySuitable.length === 0) whySuitable.push("Limited direct overlap was found with the current profile.");

  const concerns: string[] = [];
  if (technical.missingRequired.length > 0) {
    concerns.push(`Required skills not found in your profile: ${technical.missingRequired.join(", ")}.`);
  }
  if (!experience.matches) concerns.push(experience.note);
  if (!location.suitable) concerns.push(location.note);
  if (designation.score < 40) concerns.push("The role may be a significant change in responsibility level.");
  if (profile.skills.length === 0) concerns.push("Add skills to your profile to improve matching accuracy.");

  const breakdown = {
    technical: { score: technical.score, weight: MATCH_WEIGHTS.technical, contribution: round(technical.score * MATCH_WEIGHTS.technical) },
    experience: { score: experience.score, weight: MATCH_WEIGHTS.experience, contribution: round(experience.score * MATCH_WEIGHTS.experience) },
    responsibilities: { score: responsibilities.score, weight: MATCH_WEIGHTS.responsibilities, contribution: round(responsibilities.score * MATCH_WEIGHTS.responsibilities) },
    designation: { score: designation.score, weight: MATCH_WEIGHTS.designation, contribution: round(designation.score * MATCH_WEIGHTS.designation) },
    location: { score: location.score, weight: MATCH_WEIGHTS.location, contribution: round(location.score * MATCH_WEIGHTS.location) },
  };

  return {
    technicalScore: technical.score,
    experienceScore: experience.score,
    roleScore: designation.score,
    locationScore: location.score,
    overallScore: overall,
    isRelevant,
    matchedSkills: technical.matchedSkills,
    missingSkills: technical.missingRequired,
    preferredMatched: technical.preferredMatched,
    explanation: {
      summary: relevantSummary(isRelevant, overall, technical.score),
      whySuitable,
      matchedSkills: technical.matchedSkills,
      missingSkills: technical.missingRequired,
      preferredMatched: technical.preferredMatched,
      experience: {
        required: experience.required,
        candidate: experience.candidate === null ? null : `${experience.candidate} years`,
        matches: experience.matches,
        note: experience.note,
      },
      location: { suitable: location.suitable, note: location.note, priority: location.priority },
      responsibilities: { score: responsibilities.score, note: responsibilities.note },
      designation: { score: designation.score, note: designation.note },
      concerns,
      scoreBreakdown: breakdown,
    },
  };
}

function relevantSummary(isRelevant: boolean, overall: number, technical: number) {
  if (isRelevant) {
    return `Strong fit: ${overall}% overall and ${technical}% technical alignment.`;
  }
  if (technical < 75 && overall >= 50) {
    return `Partial fit: ${overall}% overall, but technical alignment (${technical}%) is below the threshold.`;
  }
  return `Below threshold: ${overall}% overall and ${technical}% technical alignment.`;
}
