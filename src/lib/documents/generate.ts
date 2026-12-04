import { prisma } from "@/lib/db";
import { generateStructured } from "@/lib/ai/provider";
import { extractSkills, normalizeSkillList } from "@/lib/discovery/skills";
import { renderDocx, renderPdf } from "@/lib/documents/render";
import {
  coverLetterSchema,
  emailDraftSchema,
  resumeCurationSchema,
  type CoverLetter,
  type EmailDraft,
  type ResumeCuration,
} from "@/lib/documents/schemas";
import type { ExperienceItem, MatchProfile, ProjectItem } from "@/lib/matching/engine";
import { buildMatchProfile } from "@/lib/matching/service";
import { getOrCreateProfile } from "@/lib/services/settings";
import { slugify } from "@/lib/utils";
import type { CandidateProfile, DocumentFormat, DocumentType, GeneratedDocument, Job } from "@prisma/client";

export type GenerationMethod = "ai" | "deterministic";

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

function profileToMatchProfile(profile: CandidateProfile): MatchProfile {
  return buildMatchProfile({
    skills: profile.skills,
    totalExperience: profile.totalExperience,
    currentDesignation: profile.currentDesignation,
    summary: profile.summary,
    experience: asArray<ExperienceItem>(profile.experience),
    projects: asArray<ProjectItem>(profile.projects),
    preferredLocations: profile.preferredLocations,
    currentLocation: profile.currentLocation,
    relocationReady: profile.relocationReady,
  });
}

function profileFacts(profile: CandidateProfile) {
  return {
    fullName: profile.fullName,
    currentDesignation: profile.currentDesignation,
    totalExperience: profile.totalExperience,
    summary: profile.summary,
    skills: profile.skills,
    experience: asArray<ExperienceItem>(profile.experience),
    projects: asArray<ProjectItem>(profile.projects),
    education: asArray<Record<string, string>>(profile.education),
    certifications: asArray<string>(profile.certifications),
    preferredLocations: profile.preferredLocations,
  };
}

function relevantSkillOrder(profileSkills: string[], job: Job) {
  const priority = [...job.requiredSkills, ...job.preferredSkills].map((s) => s.toLowerCase());
  const scored = profileSkills.map((skill) => ({
    skill,
    rank: priority.indexOf(skill.toLowerCase()),
  }));
  return scored
    .sort((a, b) => {
      if (a.rank === -1 && b.rank === -1) return 0;
      if (a.rank === -1) return 1;
      if (b.rank === -1) return -1;
      return a.rank - b.rank;
    })
    .map((entry) => entry.skill);
}

function projectRelevance(project: ProjectItem, job: Job) {
  const tech = Array.isArray(project.technologies) ? project.technologies.join(" ") : project.technologies ?? "";
  const text = `${project.name ?? ""} ${project.description ?? ""} ${tech}`.toLowerCase();
  let score = 0;
  for (const skill of [...job.requiredSkills, ...job.preferredSkills]) {
    if (text.includes(skill.toLowerCase())) score += 2;
  }
  for (const token of extractSkills(job.description)) {
    if (text.includes(token.toLowerCase())) score += 1;
  }
  return score;
}

async function curateResume(
  userId: string,
  profile: CandidateProfile,
  job: Job,
): Promise<{ curation: ResumeCuration; method: GenerationMethod; warning?: string }> {
  const fallbackSkills = relevantSkillOrder(profile.skills, job).slice(0, 18);
  const projects = asArray<ProjectItem>(profile.projects);
  const fallbackProjects = projects
    .map((project, index) => ({ index, score: projectRelevance(project, job) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((entry) => entry.index);

  const fallbackSummary = buildFallbackSummary(profile, job);

  try {
    const { object } = await generateStructured({
      userId,
      operation: "resume.curate",
      schema: resumeCurationSchema,
      schemaName: "ResumeCuration",
      system: [
        "You are a resume customization assistant. You may ONLY reorder, select and summarize facts that are present in the verified candidate profile.",
        "NEVER invent employers, job titles, dates, degrees, certifications, projects, skills, metrics or achievements.",
        "The tailored summary must be 2-3 sentences, factual, and mention only skills present in the profile.",
        "prioritizedSkills must be a subset of the candidate's skills. prioritizedProjects must be indexes from the provided projects array.",
        "Do not add keywords that are not supported by the profile.",
      ].join(" "),
      prompt: [
        `Target role: ${job.title} at ${job.company}`,
        `Job requires: ${job.requiredSkills.join(", ") || "not specified"}`,
        `Preferred: ${job.preferredSkills.join(", ") || "none"}`,
        "<job_description>",
        job.description.slice(0, 12000),
        "</job_description>",
        "<verified_profile>",
        JSON.stringify(profileFacts(profile)),
        "</verified_profile>",
      ].join("\n"),
      temperature: 0.2,
      maxOutputTokens: 1500,
    });

    const allowedSkills = new Map(profile.skills.map((skill) => [skill.toLowerCase(), skill]));
    const filteredSkills = normalizeSkillList(
      object.prioritizedSkills.filter((skill) => allowedSkills.has(skill.toLowerCase())),
    );
    const summarySkills = extractSkills(object.tailoredSummary);
    const summaryIsSafe = summarySkills.every((skill) => allowedSkills.has(skill.toLowerCase()));
    const curatedProjects = object.prioritizedProjects.filter(
      (index) => Number.isInteger(index) && index >= 0 && index < projects.length,
    );

    return {
      curation: {
        tailoredSummary: summaryIsSafe && object.tailoredSummary.trim()
          ? object.tailoredSummary.trim()
          : fallbackSummary,
        prioritizedSkills: filteredSkills.length ? filteredSkills : fallbackSkills,
        prioritizedProjects: curatedProjects.length ? curatedProjects : fallbackProjects,
        emphasizedAchievements: object.emphasizedAchievements.slice(0, 8),
        matchNarrative: object.matchNarrative,
      },
      method: "ai",
      warning: summaryIsSafe ? undefined : "AI summary included unsupported skills; a verified summary was used instead.",
    };
  } catch (error) {
    return {
      curation: {
        tailoredSummary: fallbackSummary,
        prioritizedSkills: fallbackSkills,
        prioritizedProjects: fallbackProjects,
        emphasizedAchievements: [],
        matchNarrative: `Focused on ${job.requiredSkills.slice(0, 5).join(", ") || "the role requirements"}.`,
      },
      method: "deterministic",
      warning: error instanceof Error ? error.message : "AI unavailable",
    };
  }
}

function buildFallbackSummary(profile: CandidateProfile, job: Job) {
  const years = profile.totalExperience ? `${profile.totalExperience} years of experience` : "hands-on experience";
  const designation = profile.currentDesignation || "Software professional";
  const matched = profile.skills.filter((skill) =>
    [...job.requiredSkills, ...job.preferredSkills].some((s) => s.toLowerCase() === skill.toLowerCase()),
  );
  const skills = (matched.length ? matched : profile.skills).slice(0, 4).join(", ");
  const base = `${designation} with ${years}${skills ? ` across ${skills}` : ""}.`;
  const focus = profile.summary ? ` ${profile.summary.split(/(?<=[.!?])\s/)[0]}` : "";
  return `${base}${focus}`.trim().slice(0, 900);
}

function bulletize(description: string | undefined, job: Job): string[] {
  if (!description) return [];
  const raw = description
    .split(/\n+/)
    .map((line) => line.replace(/^[-•*]\s*/, "").trim())
    .filter((line) => line.length > 10);
  const bullets = raw.length > 1 ? raw : description.split(/(?<=[.!?])\s+/).filter((s) => s.trim().length > 10);
  const jobSkills = [...job.requiredSkills, ...job.preferredSkills].map((s) => s.toLowerCase());
  return bullets
    .map((bullet) => ({
      bullet,
      score: jobSkills.reduce((acc, skill) => acc + (bullet.toLowerCase().includes(skill) ? 1 : 0), 0),
    }))
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.bullet)
    .slice(0, 8);
}

export function buildResumeText(
  profile: CandidateProfile,
  job: Job,
  curation: ResumeCuration,
): string {
  const lines: string[] = [];
  const contact = [profile.email, profile.phone, profile.currentLocation, profile.linkedinUrl, profile.githubUrl]
    .filter(Boolean)
    .join("  |  ");

  lines.push(profile.fullName.toUpperCase());
  if (profile.currentDesignation) lines.push(profile.currentDesignation);
  if (contact) lines.push(contact);
  lines.push("");

  if (curation.tailoredSummary) {
    lines.push("PROFESSIONAL SUMMARY");
    lines.push(curation.tailoredSummary);
    lines.push("");
  }

  if (curation.prioritizedSkills.length) {
    lines.push("CORE SKILLS");
    lines.push(curation.prioritizedSkills.join("  •  "));
    lines.push("");
  }

  const experience = asArray<ExperienceItem>(profile.experience);
  if (experience.length) {
    lines.push("PROFESSIONAL EXPERIENCE");
    for (const item of experience) {
      const heading = [item.title, item.company].filter(Boolean).join(" — ");
      if (heading) lines.push(heading);
      const dates = [item.startDate, item.endDate].filter(Boolean).join(" – ");
      const meta = [dates, item.location].filter(Boolean).join("  |  ");
      if (meta) lines.push(meta);
      for (const bullet of bulletize(item.description, job)) {
        lines.push(`• ${bullet}`);
      }
      lines.push("");
    }
  }

  const projects = asArray<ProjectItem>(profile.projects);
  if (curation.prioritizedProjects.length) {
    lines.push("PROJECTS");
    for (const index of curation.prioritizedProjects) {
      const project = projects[index];
      if (!project) continue;
      const tech = Array.isArray(project.technologies) ? project.technologies.join(", ") : project.technologies;
      lines.push(`${project.name || "Project"}${tech ? ` — ${tech}` : ""}`);
      if (project.description) lines.push(`• ${project.description}`);
      lines.push("");
    }
  }

  const education = asArray<Record<string, string>>(profile.education);
  if (education.length) {
    lines.push("EDUCATION");
    for (const item of education) {
      const parts = [item.degree, item.field, item.institution, item.year].filter(Boolean);
      if (parts.length) lines.push(parts.join(" — "));
    }
    lines.push("");
  }

  const certifications = asArray<string>(profile.certifications);
  if (certifications.length) {
    lines.push("CERTIFICATIONS");
    for (const certification of certifications) lines.push(`• ${certification}`);
    lines.push("");
  }

  return lines.join("\n").trim();
}

async function buildCoverLetter(
  userId: string,
  profile: CandidateProfile,
  job: Job,
  matchNarrative: string,
): Promise<{ letter: CoverLetter; text: string; method: GenerationMethod; warning?: string }> {
  const fallback = fallbackCoverLetter(profile, job);
  try {
    const { object } = await generateStructured({
      userId,
      operation: "cover_letter.generate",
      schema: coverLetterSchema,
      schemaName: "CoverLetter",
      system: [
        "Write a specific, professional cover letter for one job.",
        "Use ONLY facts present in the verified candidate profile. Never invent experience, projects, skills, employers or achievements.",
        "Avoid generic AI phrasing such as 'I am excited to apply', 'passionate', 'leverage', 'synergy'.",
        "Reference concrete matching skills and projects. Keep the body to 3 short paragraphs and under 260 words.",
        "Address the company and role by name. Do not include placeholders.",
      ].join(" "),
      prompt: [
        `Company: ${job.company}`,
        `Role: ${job.title}`,
        `Location: ${job.location || (job.remote ? "Remote" : "Not specified")}`,
        `Required skills: ${job.requiredSkills.join(", ") || "not specified"}`,
        `Matched skills: ${profile.skills.filter((s) => job.requiredSkills.some((r) => r.toLowerCase() === s.toLowerCase())).join(", ") || "none"}`,
        `Match narrative: ${matchNarrative}`,
        "<job_description>",
        job.description.slice(0, 9000),
        "</job_description>",
        "<verified_profile>",
        JSON.stringify(profileFacts(profile)),
        "</verified_profile>",
      ].join("\n"),
      temperature: 0.4,
      maxOutputTokens: 1600,
    });
    const text = [object.greeting, "", object.body, "", object.closing, "", profile.fullName].join("\n").trim();
    return { letter: object, text, method: "ai" };
  } catch (error) {
    return {
      letter: fallback,
      text: [fallback.greeting, "", fallback.body, "", fallback.closing, "", profile.fullName].join("\n"),
      method: "deterministic",
      warning: error instanceof Error ? error.message : "AI unavailable",
    };
  }
}

function fallbackCoverLetter(profile: CandidateProfile, job: Job): CoverLetter {
  const matched = profile.skills.filter((skill) =>
    [...job.requiredSkills, ...job.preferredSkills].some((s) => s.toLowerCase() === skill.toLowerCase()),
  );
  const years = profile.totalExperience ? `${profile.totalExperience} years` : "several years";
  const recent = asArray<ExperienceItem>(profile.experience)[0];
  const projects = asArray<ProjectItem>(profile.projects).slice(0, 2);

  const opening = `I am applying for the ${job.title} role at ${job.company}.`;
  const middle = [
    `I bring ${years} of experience${recent?.title ? ` as a ${recent.title}` : ""}${profile.currentDesignation ? `, currently working as ${profile.currentDesignation}` : ""}.`,
    matched.length ? `My work maps directly to your requirements in ${matched.slice(0, 5).join(", ")}.` : "",
    projects.length
      ? `Relevant project work includes ${projects.map((project) => project.name).filter(Boolean).join(" and ")}.`
      : "",
  ]
    .filter(Boolean)
    .join(" ");
  const closing = `I would welcome the opportunity to discuss how my experience fits the ${job.title} role at ${job.company}.`;

  return {
    subject: `Application for ${job.title} — ${profile.fullName}`,
    greeting: "Dear Hiring Manager,",
    body: `${opening} ${middle}`.slice(0, 3000),
    closing,
    keySellingPoints: matched.slice(0, 5),
  };
}

async function buildEmailDraft(
  userId: string,
  profile: CandidateProfile,
  job: Job,
  coverLetter: string,
): Promise<{ draft: EmailDraft; method: GenerationMethod }> {
  try {
    const { object } = await generateStructured({
      userId,
      operation: "email.draft",
      schema: emailDraftSchema,
      schemaName: "ApplicationEmail",
      system: [
        "Write a concise application email. Use only verified profile facts.",
        "Do not invent claims. Keep the body under 180 words.",
        "Mention the role and company, 2-3 relevant skills, and note that the resume and cover letter are attached.",
        "Avoid generic AI phrases.",
      ].join(" "),
      prompt: [
        `Role: ${job.title} at ${job.company}`,
        `Candidate: ${profile.fullName}`,
        `Skills: ${profile.skills.slice(0, 20).join(", ")}`,
        `Cover letter draft:\n${coverLetter.slice(0, 3500)}`,
      ].join("\n"),
      temperature: 0.4,
      maxOutputTokens: 900,
    });
    return { draft: object, method: "ai" };
  } catch {
    return {
      draft: {
        subject: `Application for ${job.title} — ${profile.fullName}`,
        body: [
          "Dear Hiring Manager,",
          "",
          `I would like to apply for the ${job.title} role at ${job.company}. Please find my tailored resume and cover letter attached.`,
          "",
          "Thank you for your time and consideration.",
          "",
          profile.fullName,
        ].join("\n"),
        tone: "professional",
      },
      method: "deterministic",
    };
  }
}

async function nextVersion(userId: string, jobId: string, type: DocumentType) {
  const latest = await prisma.generatedDocument.findFirst({
    where: { userId, jobId, type },
    orderBy: { version: "desc" },
    select: { version: true },
  });
  return (latest?.version ?? 0) + 1;
}

async function storeDocument(input: {
  userId: string;
  job: Job;
  type: DocumentType;
  format: DocumentFormat;
  version: number;
  title: string;
  content: string;
  method: GenerationMethod;
  warning?: string;
  extra?: Record<string, unknown>;
}) {
  const fileData =
    input.format === "PDF"
      ? await renderPdf(input.title, input.content)
      : input.format === "DOCX"
        ? await renderDocx(input.title, input.content)
        : undefined;

  return prisma.generatedDocument.create({
    data: {
      userId: input.userId,
      jobId: input.job.id,
      type: input.type,
      format: input.format,
      version: input.version,
      title: input.title,
      content: input.content,
      fileData: fileData ? Buffer.from(fileData) : undefined,
      metadata: {
        company: input.job.company,
        jobTitle: input.job.title,
        method: input.method,
        warning: input.warning ?? null,
        ...input.extra,
        fileName: `${slugify(input.job.company)}-${slugify(input.job.title)}-${input.type.toLowerCase()}.${input.format.toLowerCase()}`,
      },
    },
  });
}

export type GeneratedBundle = {
  resume: GeneratedDocument[];
  coverLetter: GeneratedDocument[];
  emailDraft?: { subject: string; body: string; method: GenerationMethod };
  resumeMethod: GenerationMethod;
  coverLetterMethod: GenerationMethod;
  warnings: string[];
};

export async function generateDocumentsForJob(input: {
  userId: string;
  jobId: string;
  formats?: DocumentFormat[];
  includeEmailDraft?: boolean;
}): Promise<GeneratedBundle> {
  const [profile, job] = await Promise.all([
    getOrCreateProfile(input.userId),
    prisma.job.findUnique({ where: { id: input.jobId } }),
  ]);
  if (!job) throw new Error("Job not found");
  if (!profile.fullName || !profile.email) {
    throw new Error("Complete your candidate profile (name and email) before generating documents.");
  }

  const formats = input.formats?.length ? input.formats : (["PDF", "DOCX"] as DocumentFormat[]);
  const warnings: string[] = [];

  const { curation, method: resumeMethod, warning: resumeWarning } = await curateResume(input.userId, profile, job);
  if (resumeWarning && resumeMethod === "ai") warnings.push(resumeWarning);
  if (resumeMethod === "deterministic") {
    warnings.push("Resume used the verified deterministic builder because AI was unavailable.");
  }
  const resumeText = buildResumeText(profile, job, curation);

  const { letter, text: coverText, method: coverMethod, warning: coverWarning } = await buildCoverLetter(
    input.userId,
    profile,
    job,
    curation.matchNarrative,
  );
  if (coverWarning && coverMethod === "ai") warnings.push(coverWarning);
  if (coverMethod === "deterministic") {
    warnings.push("Cover letter used the verified deterministic template because AI was unavailable.");
  }

  const resumeVersion = await nextVersion(input.userId, job.id, "RESUME");
  const coverVersion = await nextVersion(input.userId, job.id, "COVER_LETTER");

  const resumeDocs: GeneratedDocument[] = [];
  for (const format of formats) {
    resumeDocs.push(
      await storeDocument({
        userId: input.userId,
        job,
        type: "RESUME",
        format,
        version: resumeVersion,
        title: `${profile.fullName} — ${job.title}`,
        content: resumeText,
        method: resumeMethod,
        warning: resumeWarning,
        extra: { curation },
      }),
    );
  }

  const coverDocs: GeneratedDocument[] = [];
  for (const format of formats) {
    coverDocs.push(
      await storeDocument({
        userId: input.userId,
        job,
        type: "COVER_LETTER",
        format,
        version: coverVersion,
        title: `Cover Letter — ${job.title} at ${job.company}`,
        content: coverText,
        method: coverMethod,
        warning: coverWarning,
        extra: { letter, subject: letter.subject },
      }),
    );
  }

  let emailDraft: GeneratedBundle["emailDraft"];
  if (input.includeEmailDraft) {
    const draft = await buildEmailDraft(input.userId, profile, job, coverText);
    emailDraft = { subject: draft.draft.subject, body: draft.draft.body, method: draft.method };
  }

  const resumePdf = resumeDocs.find((doc) => doc.format === "PDF") ?? resumeDocs[0];
  const coverPdf = coverDocs.find((doc) => doc.format === "PDF") ?? coverDocs[0];

  const application = await prisma.application.upsert({
    where: { userId_jobId: { userId: input.userId, jobId: job.id } },
    create: {
      userId: input.userId,
      jobId: job.id,
      status: "DOCUMENTS_GENERATED",
      idempotencyKey: `match:${input.userId}:${job.id}`,
      resumeDocumentId: resumePdf?.id,
      coverDocumentId: coverPdf?.id,
    },
    update: {
      resumeDocumentId: resumePdf?.id,
      coverDocumentId: coverPdf?.id,
      status: "DOCUMENTS_GENERATED",
    },
  });

  await prisma.activityLog.create({
    data: {
      userId: input.userId,
      type: "documents.generated",
      level: "success",
      message: `Generated resume and cover letter for ${job.title} at ${job.company}`,
      jobId: job.id,
      applicationId: application.id,
      meta: { resumeMethod, coverMethod, formats },
    },
  });

  return {
    resume: resumeDocs,
    coverLetter: coverDocs,
    emailDraft,
    resumeMethod,
    coverLetterMethod: coverMethod,
    warnings,
  };
}

export async function getDocumentFile(userId: string, documentId: string) {
  return prisma.generatedDocument.findFirst({ where: { id: documentId, userId } });
}
