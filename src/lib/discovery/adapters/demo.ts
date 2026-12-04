import type { DiscoveryContext, JobSourceAdapter, RawJob } from "@/lib/discovery/types";

type DemoSeed = {
  slug: string;
  title: string;
  company: string;
  location: string;
  remote?: boolean;
  hybrid?: boolean;
  description: string;
  skills: string[];
  preferred?: string[];
  experience: string;
  salaryMin: number;
  salaryMax: number;
};

const SEEDS: DemoSeed[] = [
  {
    slug: "senior-fullstack-mohali",
    title: "Senior Full-Stack Engineer",
    company: "Northstar Labs",
    location: "Mohali, Punjab",
    description:
      "We are hiring a Senior Full-Stack Engineer to build customer-facing SaaS products. You will work with React, Next.js, TypeScript, Node.js, PostgreSQL and Prisma. Experience with Docker and AWS is a plus. This is an on-site role in Mohali with a collaborative product team.",
    skills: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL", "Prisma"],
    preferred: ["Docker", "AWS", "Redis"],
    experience: "4-7 years",
    salaryMin: 1800000,
    salaryMax: 2800000,
  },
  {
    slug: "ai-engineer-remote",
    title: "AI Engineer (LLM Applications)",
    company: "Cortex Works",
    location: "Remote",
    remote: true,
    description:
      "Build production LLM features with Python, FastAPI, TypeScript and the OpenAI/Gemini APIs. You will design RAG pipelines, evaluate prompts, and ship reliable generative AI products. Familiarity with vector databases and LangChain is preferred. Fully remote, async team.",
    skills: ["Python", "TypeScript", "LLM", "RAG", "FastAPI", "Generative AI"],
    preferred: ["LangChain", "Vector Databases", "Docker"],
    experience: "3-6 years",
    salaryMin: 2000000,
    salaryMax: 3200000,
  },
  {
    slug: "frontend-hybrid-mohali",
    title: "Frontend Engineer",
    company: "PixelForge",
    location: "Mohali, Punjab",
    hybrid: true,
    description:
      "Join our product design team to craft polished interfaces with React, Next.js, TypeScript and Tailwind CSS. You will own component libraries, accessibility and performance. Hybrid role, three days per week from our Mohali office.",
    skills: ["React", "Next.js", "TypeScript", "Tailwind CSS", "Accessibility"],
    preferred: ["Figma", "Storybook", "Vitest"],
    experience: "2-4 years",
    salaryMin: 1200000,
    salaryMax: 1800000,
  },
  {
    slug: "backend-mohali",
    title: "Backend Engineer",
    company: "Ledgerline",
    location: "Mohali, Punjab",
    description:
      "Design APIs and background processing for a fintech platform using Node.js, NestJS, PostgreSQL, Redis and BullMQ. You should care about reliability, observability and clean data modelling. On-site in Mohali.",
    skills: ["Node.js", "NestJS", "PostgreSQL", "Redis", "BullMQ", "REST"],
    preferred: ["GraphQL", "Docker", "AWS"],
    experience: "3-5 years",
    salaryMin: 1500000,
    salaryMax: 2400000,
  },
  {
    slug: "devops-remote",
    title: "DevOps Engineer",
    company: "Cloudspan",
    location: "Remote",
    remote: true,
    description:
      "Own our cloud infrastructure on AWS with Terraform, Kubernetes and GitHub Actions. Improve CI/CD, observability and security. Fully remote within India. Experience with Docker and Linux required.",
    skills: ["AWS", "Terraform", "Kubernetes", "Docker", "CI/CD", "Linux"],
    preferred: ["Prometheus", "Grafana", "GCP"],
    experience: "3-6 years",
    salaryMin: 1600000,
    salaryMax: 2600000,
  },
  {
    slug: "data-engineer-remote",
    title: "Data Engineer",
    company: "Signalary",
    location: "Remote",
    remote: true,
    description:
      "Build batch and streaming pipelines with Python, SQL, Airflow and Snowflake. Partner with analytics and ML teams to deliver trusted data. Remote-first team with quarterly meetups.",
    skills: ["Python", "SQL", "Airflow", "Snowflake", "ETL", "Data Warehousing"],
    preferred: ["dbt", "Spark", "AWS"],
    experience: "2-5 years",
    salaryMin: 1400000,
    salaryMax: 2200000,
  },
];

/**
 * Development fixture. Every demo job is explicitly labelled, uses a local test
 * application page, and is never mixed into a production feed unless the user
 * asks for demo data.
 */
export const demoAdapter: JobSourceAdapter = {
  id: "demo",
  name: "Demo fixtures",
  description: "Local sample jobs for development and the Playwright workflow test.",
  kind: "demo",
  async discover(context: DiscoveryContext): Promise<RawJob[]> {
    const now = Date.now();
    return SEEDS.slice(0, context.limit).map((seed, index) => ({
      source: "demo",
      externalId: seed.slug,
      title: seed.title,
      company: seed.company,
      description: seed.description,
      location: seed.location,
      remote: seed.remote ?? false,
      hybrid: seed.hybrid ?? false,
      employmentType: "Full-time",
      requiredExperience: seed.experience,
      requiredSkills: seed.skills,
      preferredSkills: seed.preferred ?? [],
      salaryMin: seed.salaryMin,
      salaryMax: seed.salaryMax,
      salaryCurrency: "INR",
      postedAt: new Date(now - index * 24 * 60 * 60 * 1000),
      applicationDeadline: new Date(now + 30 * 24 * 60 * 60 * 1000),
      applicationUrl: `${context.appUrl}/demo/apply.html?role=${encodeURIComponent(seed.slug)}`,
      isDemo: true,
      raw: { fixture: true, slug: seed.slug },
    }));
  },
};
