import { describe, expect, it } from "vitest";
import {
  MATCH_WEIGHTS,
  matchJob,
  parseExperienceRequirement,
  scoreDesignation,
  scoreExperience,
  scoreLocation,
  scoreTechnical,
  type MatchJob,
  type MatchProfile,
} from "@/lib/matching/engine";

const profile: MatchProfile = {
  fullName: "Test Candidate",
  skills: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL", "Prisma", "Docker"],
  totalExperience: 6,
  currentDesignation: "Senior Full-Stack Engineer",
  summary:
    "Senior full-stack engineer building React and Next.js products with TypeScript, Node.js and PostgreSQL.",
  experience: [
    {
      title: "Senior Full-Stack Engineer",
      company: "Example",
      description: "Built SaaS products with React, Next.js, TypeScript, Node.js and PostgreSQL.",
    },
  ],
  projects: [],
  preferredLocations: ["Mohali", "Remote"],
  currentLocation: "Mohali, Punjab",
  relocationReady: false,
};

const job: MatchJob = {
  title: "Senior Full-Stack Engineer",
  company: "Northstar Labs",
  description:
    "Build customer-facing SaaS with React, Next.js, TypeScript, Node.js and PostgreSQL. Docker is a plus.",
  location: "Mohali, Punjab",
  remote: false,
  hybrid: false,
  requiredExperience: "4-7 years",
  requiredSkills: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL"],
  preferredSkills: ["Docker", "AWS"],
};

describe("matching engine", () => {
  it("keeps the documented weight distribution", () => {
    const total = Object.values(MATCH_WEIGHTS).reduce((sum, value) => sum + value, 0);
    expect(total).toBeCloseTo(1, 5);
    expect(MATCH_WEIGHTS.technical).toBe(0.3);
    expect(MATCH_WEIGHTS.location).toBe(0.15);
  });

  it("scores technical fit using required-skill coverage", () => {
    const result = scoreTechnical(profile, job);
    expect(result.score).toBe(100);
    expect(result.matchedRequired).toHaveLength(5);
    expect(result.missingRequired).toHaveLength(0);
    expect(result.preferredMatched).toContain("Docker");
  });

  it("does not reward preferred skills when required skills are missing", () => {
    const result = scoreTechnical(
      { ...profile, skills: ["Docker"] },
      job,
    );
    expect(result.score).toBe(2.5);
    expect(result.missingRequired.length).toBe(5);
    expect(result.preferredMatched).toContain("Docker");
  });

  it("parses experience ranges and plus notation", () => {
    expect(parseExperienceRequirement("4-7 years")).toEqual({ min: 4, max: 7 });
    expect(parseExperienceRequirement("5+ years")).toEqual({ min: 5 });
    expect(parseExperienceRequirement("3 years")).toEqual({ min: 3 });
    expect(parseExperienceRequirement("no explicit requirement")).toEqual({});
  });

  it("scores experience inside, below and above a range", () => {
    expect(scoreExperience({ ...profile, totalExperience: 5 }, job).score).toBe(100);
    expect(scoreExperience({ ...profile, totalExperience: 2 }, job).score).toBe(60);
    expect(scoreExperience({ ...profile, totalExperience: 12 }, job).score).toBeGreaterThanOrEqual(75);
  });

  it("prioritises Mohali, then remote, hybrid and relocation", () => {
    expect(scoreLocation(profile, job).score).toBe(100);
    expect(scoreLocation(profile, { ...job, location: "Remote", remote: true }).score).toBe(90);
    expect(scoreLocation(profile, { ...job, location: "Bengaluru", hybrid: true }).score).toBe(80);
    expect(scoreLocation({ ...profile, currentLocation: null }, { ...job, location: "Bengaluru" }).score).toBe(25);
    expect(
      scoreLocation({ ...profile, currentLocation: null, relocationReady: true }, { ...job, location: "Bengaluru" }).score,
    ).toBe(55);
  });

  it("produces an explainable relevant match for a strong profile", () => {
    const result = matchJob(profile, job);
    expect(result.isRelevant).toBe(true);
    expect(result.technicalScore).toBe(100);
    expect(result.overallScore).toBeGreaterThanOrEqual(75);
    expect(result.matchedSkills).toContain("React");
    expect(result.explanation.scoreBreakdown.technical.contribution).toBeCloseTo(30, 1);
    expect(result.explanation.whySuitable.length).toBeGreaterThan(0);
    expect(result.explanation.summary).toContain("Strong fit");
  });

  it("marks a weak technical match as not relevant even with good location", () => {
    const result = matchJob({ ...profile, skills: ["Photoshop"], currentDesignation: "Designer" }, job);
    expect(result.locationScore).toBe(100);
    expect(result.isRelevant).toBe(false);
    expect(result.explanation.concerns.join(" ")).toContain("Required skills not found");
  });

  it("rounds scores to one decimal and clamps them", () => {
    const result = scoreTechnical(profile, {
      ...job,
      requiredSkills: ["React", "Rust", "Go"],
    });
    expect(result.score).toBe(35.8);
  });

  it("scores designation overlap from titles", () => {
    expect(scoreDesignation(profile, job).score).toBeGreaterThan(50);
    expect(scoreDesignation({ ...profile, currentDesignation: "Accountant", experience: [] }, job).score).toBeLessThan(50);
  });
});
