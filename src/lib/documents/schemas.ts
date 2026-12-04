import { z } from "zod";

export const experienceItemSchema = z.object({
  title: z.string().optional(),
  company: z.string().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  location: z.string().optional(),
  description: z.string().optional(),
});

export const projectItemSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  technologies: z.array(z.string()).optional(),
  url: z.string().optional(),
});

export const educationItemSchema = z.object({
  degree: z.string().optional(),
  institution: z.string().optional(),
  year: z.string().optional(),
  field: z.string().optional(),
});

export const parsedResumeSchema = z.object({
  fullName: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  currentLocation: z.string().nullable(),
  totalExperience: z.number().nullable(),
  currentDesignation: z.string().nullable(),
  summary: z.string().nullable(),
  skills: z.array(z.string()),
  experience: z.array(experienceItemSchema),
  projects: z.array(projectItemSchema),
  education: z.array(educationItemSchema),
  certifications: z.array(z.string()),
  linkedinUrl: z.string().nullable(),
  githubUrl: z.string().nullable(),
});

export type ParsedResume = z.infer<typeof parsedResumeSchema>;

export const resumeCurationSchema = z.object({
  tailoredSummary: z.string().max(900),
  prioritizedSkills: z.array(z.string()).max(30),
  prioritizedProjects: z.array(z.number().int().min(0)).max(10),
  emphasizedAchievements: z.array(z.string()).max(10),
  matchNarrative: z.string().max(600),
});

export type ResumeCuration = z.infer<typeof resumeCurationSchema>;

export const coverLetterSchema = z.object({
  subject: z.string().max(160),
  greeting: z.string().max(120),
  body: z.string().max(4000),
  closing: z.string().max(200),
  keySellingPoints: z.array(z.string()).max(6),
});

export type CoverLetter = z.infer<typeof coverLetterSchema>;

export const emailDraftSchema = z.object({
  subject: z.string().max(180),
  body: z.string().max(3000),
  tone: z.string().max(40),
});

export type EmailDraft = z.infer<typeof emailDraftSchema>;
