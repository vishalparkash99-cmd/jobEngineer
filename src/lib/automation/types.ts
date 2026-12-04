import type { Page } from "playwright";

export type AutomationStatus = "SUBMITTED" | "PAUSED" | "FAILED" | "UNSUPPORTED";

export type AutomationStep = {
  name: string;
  status: "ok" | "skipped" | "error" | "paused";
  detail?: string;
};

export type AutomationProfile = {
  fullName: string;
  email: string;
  phone?: string | null;
  currentLocation?: string | null;
  linkedinUrl?: string | null;
  githubUrl?: string | null;
  expectedSalary?: string | null;
  noticePeriod?: string | null;
  customAnswers?: Record<string, string>;
};

export type AutomationJob = {
  id: string;
  title: string;
  company: string;
  applicationUrl: string;
  isDemo: boolean;
};

export type AutomationInput = {
  job: AutomationJob;
  profile: AutomationProfile;
  coverLetter: string;
  resumePath: string;
  coverLetterPath?: string;
  timeoutMs: number;
  headless: boolean;
  allowDemoLocalhost: boolean;
  allowedDomains: string[];
  logger: (message: string, meta?: Record<string, unknown>) => void;
};

export type WorkflowResult = {
  status: AutomationStatus;
  reason?: string;
  confirmation?: string;
  steps: AutomationStep[];
};

export type AutomationWorkflow = {
  id: string;
  name: string;
  supports(url: URL, job: AutomationJob): boolean;
  run(page: Page, input: AutomationInput): Promise<WorkflowResult>;
};
