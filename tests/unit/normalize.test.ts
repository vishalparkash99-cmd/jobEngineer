import { describe, expect, it } from "vitest";
import {
  detectRemote,
  extractEmail,
  htmlToText,
  jobFingerprint,
  normalizeJob,
  parseEmploymentType,
  parseExperience,
  parseSalary,
} from "@/lib/discovery/normalize";
import type { RawJob } from "@/lib/discovery/types";

describe("job normalization", () => {
  it("converts untrusted HTML to plain text and strips scripts", () => {
    const text = htmlToText(
      "<p>Build <strong>React</strong> apps&nbsp;with TypeScript.</p><script>alert('x')</script><ul><li>Ship</li></ul>",
    );
    expect(text).toContain("Build React apps with TypeScript.");
    expect(text).toContain("• Ship");
    expect(text).not.toContain("alert");
    expect(text).not.toContain("<");
  });

  it("decodes numeric and named entities", () => {
    expect(htmlToText("R&amp;D &#8212; &#x1F680;")).toBe("R&D — 🚀");
  });

  it("parses experience formats", () => {
    expect(parseExperience("4-7 years")).toBe("4-7 years");
    expect(parseExperience("5+ yrs")).toBe("5+ years");
    expect(parseExperience("3 years of experience")).toBe("3 years");
    expect(parseExperience("no numbers here")).toBeNull();
  });

  it("parses Indian and USD salary formats", () => {
    expect(parseSalary("₹18-28 LPA")).toMatchObject({ min: 1800000, max: 2800000, currency: "INR" });
    expect(parseSalary("$120k - $160k")).toMatchObject({ min: 120000, max: 160000, currency: "USD" });
  });

  it("detects employment type and remote/hybrid", () => {
    expect(parseEmploymentType("Full-time role")).toBe("Full-time");
    expect(parseEmploymentType("6 month contract")).toBe("Contract");
    expect(detectRemote("Fully remote team", null).remote).toBe(true);
    expect(detectRemote("Hybrid role, 3 days in office", "Mohali").hybrid).toBe(true);
  });

  it("creates a stable fingerprint independent of casing and punctuation", () => {
    const a = jobFingerprint("Senior Full-Stack Engineer", "Northstar Labs", "Mohali, Punjab");
    const b = jobFingerprint("senior full stack engineer", "northstar labs", "Mohali");
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it("normalizes a raw job and extracts skills, salary, location and email", () => {
    const raw: RawJob = {
      source: "test",
      externalId: "job-1",
      title: "Full-Stack Engineer",
      company: "Acme",
      description:
        "<p>Remote role. Build with React, TypeScript, Node.js and PostgreSQL. Salary ₹18-28 LPA. Contact jobs@acme.test</p>",
      location: "Remote",
      requiredSkills: ["React"],
    };
    const normalized = normalizeJob(raw);
    expect(normalized.title).toBe("Full-Stack Engineer");
    expect(normalized.remote).toBe(true);
    expect(normalized.hybrid).toBe(false);
    expect(normalized.requiredSkills).toContain("React");
    expect(normalized.requiredSkills).toContain("TypeScript");
    expect(normalized.salaryMin).toBe(1800000);
    expect(normalized.salaryCurrency).toBe("INR");
    expect(normalized.applyEmail).toBe("jobs@acme.test");
    expect(normalized.status).toBe("ACTIVE");
    expect(normalized.fingerprint).toHaveLength(64);
  });

  it("ignores placeholder email addresses", () => {
    expect(extractEmail("Contact yourcompany@example.com or hr@real.co")).toBe("hr@real.co");
    expect(extractEmail("no email here")).toBeNull();
  });
});
