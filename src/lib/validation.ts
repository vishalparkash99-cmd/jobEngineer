import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(1).max(200),
});

export const registerSchema = z.object({
  name: z.string().min(2).max(120),
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
});

const experienceSchema = z.object({
  title: z.string().max(160).optional().default(""),
  company: z.string().max(160).optional().default(""),
  startDate: z.string().max(40).optional().default(""),
  endDate: z.string().max(40).optional().default(""),
  location: z.string().max(120).optional().default(""),
  description: z.string().max(6000).optional().default(""),
});

const projectSchema = z.object({
  name: z.string().max(160).optional().default(""),
  description: z.string().max(3000).optional().default(""),
  technologies: z.array(z.string().max(60)).max(30).optional().default([]),
  url: z.string().max(500).optional().default(""),
});

const educationSchema = z.object({
  degree: z.string().max(160).optional().default(""),
  institution: z.string().max(200).optional().default(""),
  field: z.string().max(160).optional().default(""),
  year: z.string().max(40).optional().default(""),
});

export const profileSchema = z.object({
  fullName: z.string().min(1).max(160),
  email: z.string().email().max(200),
  phone: z.string().max(40).optional().nullable(),
  currentLocation: z.string().max(160).optional().nullable(),
  totalExperience: z.coerce.number().min(0).max(60).optional().nullable(),
  currentDesignation: z.string().max(160).optional().nullable(),
  summary: z.string().max(3000).optional().nullable(),
  skills: z.array(z.string().max(80)).max(100).default([]),
  experience: z.array(experienceSchema).max(30).default([]),
  projects: z.array(projectSchema).max(30).default([]),
  education: z.array(educationSchema).max(15).default([]),
  certifications: z.array(z.string().max(200)).max(40).default([]),
  linkedinUrl: z.string().max(500).optional().nullable(),
  githubUrl: z.string().max(500).optional().nullable(),
  portfolioUrl: z.string().max(500).optional().nullable(),
  noticePeriod: z.string().max(80).optional().nullable(),
  expectedSalary: z.string().max(80).optional().nullable(),
  currentSalary: z.string().max(80).optional().nullable(),
  employmentTypes: z.array(z.string().max(60)).max(10).default([]),
  preferredLocations: z.array(z.string().max(120)).max(20).default([]),
  relocationReady: z.boolean().default(false),
  workAuthorization: z.string().max(200).optional().nullable(),
  customAnswers: z.record(z.string(), z.string().max(2000)).default({}),
});

export const settingsSchema = z.object({
  aiProvider: z.enum(["google", "openai", "anthropic", "openrouter"]).optional(),
  aiModel: z.string().max(200).optional().nullable(),
  minTechnicalMatch: z.coerce.number().min(0).max(100).optional(),
  minOverallMatch: z.coerce.number().min(0).max(100).optional(),
  dailyApplicationLimit: z.coerce.number().int().min(0).max(100).optional(),
  applicationMode: z.enum(["AUTOMATIC", "APPROVAL_REQUIRED", "DRAFT_ONLY"]).optional(),
  autoApplyEnabled: z.boolean().optional(),
  autoDiscoveryEnabled: z.boolean().optional(),
  automationPaused: z.boolean().optional(),
  discoveryIntervalHours: z.coerce.number().int().min(1).max(168).optional(),
  discoverySources: z.array(z.string().max(60)).max(20).optional(),
  locationPriority: z.array(z.string().max(80)).max(10).optional(),
  targetJobTitles: z.array(z.string().max(120)).max(20).optional(),
  preferredTechnologies: z.array(z.string().max(80)).max(50).optional(),
  preferredCompanies: z.array(z.string().max(200)).max(50).optional(),
  workMode: z.enum(["ANY", "REMOTE", "HYBRID", "ONSITE"]).optional(),
  minExperience: z.coerce.number().min(0).max(60).optional().nullable(),
  minSalary: z.coerce.number().int().min(0).max(100000000).optional().nullable(),
  maxJobAgeDays: z.coerce.number().int().min(1).max(365).optional(),
  allowedAutomationDomains: z.array(z.string().max(200)).max(100).optional(),
  blacklistedCompanies: z.array(z.string().max(200)).max(200).optional(),
  timezone: z.string().max(80).optional(),
  theme: z.enum(["modern-light", "midnight-teal", "dark-professional", "green-aurora", "blue-gradient"]).optional(),
});

export const aiCredentialSchema = z.object({
  provider: z.enum(["google", "openai", "anthropic", "openrouter"]),
  apiKey: z.string().min(8).max(500),
  model: z.string().max(200).optional(),
  test: z.boolean().optional(),
});

export const aiTestSchema = z.object({
  provider: z.enum(["google", "openai", "anthropic", "openrouter"]),
  model: z.string().max(200).optional(),
  apiKey: z.string().max(500).optional(),
});

export const discoverSchema = z.object({
  sources: z.array(z.string().max(60)).max(20).optional(),
  query: z.string().max(200).optional(),
  limitPerSource: z.coerce.number().int().min(1).max(100).optional(),
  includeDemo: z.boolean().optional(),
  sync: z.boolean().optional(),
});

export const documentRequestSchema = z.object({
  formats: z.array(z.enum(["PDF", "DOCX"])).optional(),
  sync: z.boolean().optional(),
});

export const submitApplicationSchema = z.object({
  approved: z.boolean().optional(),
  sync: z.boolean().optional(),
});

export const applicationUpdateSchema = z.object({
  status: z.enum([
    "DISCOVERED",
    "MATCHED",
    "DOCUMENTS_GENERATED",
    "PENDING_SUBMISSION",
    "SUBMITTED",
    "EMAIL_SENT",
    "INTERVIEW",
    "REJECTED",
    "WITHDRAWN",
    "FAILED",
  ]),
  notes: z.string().max(5000).optional(),
  recruiterEmail: z.string().email().max(200).optional().nullable(),
  followUpAt: z.string().datetime().optional().nullable(),
});
