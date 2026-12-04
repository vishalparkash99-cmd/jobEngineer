export type RawJob = {
  source: string;
  externalId: string;
  title: string;
  company: string;
  description: string;
  location?: string | null;
  remote?: boolean;
  hybrid?: boolean;
  employmentType?: string | null;
  requiredExperience?: string | null;
  requiredSkills?: string[];
  preferredSkills?: string[];
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryCurrency?: string | null;
  postedAt?: Date | null;
  applicationDeadline?: Date | null;
  applicationUrl?: string | null;
  applyEmail?: string | null;
  isDemo?: boolean;
  raw?: unknown;
};

export type NormalizedJob = RawJob & {
  title: string;
  company: string;
  description: string;
  fingerprint: string;
  status: "ACTIVE" | "EXPIRED";
};

export type DiscoveryContext = {
  limit: number;
  query?: string;
  userAgent: string;
  appUrl: string;
  demoMode: boolean;
  sources?: string[];
  logger?: (message: string, meta?: Record<string, unknown>) => void;
};

export type JobSourceAdapter = {
  id: string;
  name: string;
  description: string;
  kind: "api" | "rss" | "careers" | "demo";
  requiresConfig?: boolean;
  discover(context: DiscoveryContext): Promise<RawJob[]>;
};

export type DiscoveryResult = {
  source: string;
  fetched: number;
  inserted: number;
  updated: number;
  duplicates: number;
  errors: string[];
};
