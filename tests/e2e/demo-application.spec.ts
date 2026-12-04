import "dotenv/config";
import { promises as fs } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const password = "E2ePassword123!";
const email = `e2e-demo-${Date.now()}@example.com`;
const forwardedFor = `198.51.100.${Math.floor(Math.random() * 200) + 1}`;
const headers = { "x-forwarded-for": forwardedFor };

let userId: string | undefined;
let createdDemoJobIds: string[] = [];
let screenshotPath: string | undefined;

test.afterAll(async () => {
  if (userId) {
    await prisma.user.delete({ where: { id: userId } }).catch(() => undefined);
  }
  if (createdDemoJobIds.length > 0) {
    await prisma.job.deleteMany({ where: { id: { in: createdDemoJobIds } } }).catch(() => undefined);
  }
  if (screenshotPath) {
    await fs.rm(screenshotPath, { force: true }).catch(() => undefined);
  }
  await prisma.$disconnect();
});

test("runs the full demo application workflow", async ({ request }) => {
  const register = await request.post("/api/auth/register", {
    headers,
    data: { name: "E2E Demo Candidate", email, password },
  });
  expect(register.status(), await register.text()).toBe(200);
  const registered = (await register.json()) as { user: { id: string } };
  userId = registered.user.id;

  const profile = await request.put("/api/profile", {
    headers,
    data: {
      fullName: "E2E Demo Candidate",
      email,
      phone: "+91 90000 00000",
      currentLocation: "Mohali, Punjab",
      totalExperience: 5,
      currentDesignation: "Senior Full-Stack Engineer",
      summary:
        "Senior full-stack engineer building React and Next.js products with TypeScript, Node.js, PostgreSQL and Prisma.",
      skills: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL", "Prisma", "Docker", "AWS", "Redis"],
      experience: [
        {
          title: "Senior Full-Stack Engineer",
          company: "Example Labs",
          startDate: "2021-01",
          endDate: "Present",
          location: "Mohali, Punjab",
          description:
            "Built customer-facing SaaS products with React, Next.js, TypeScript, Node.js, PostgreSQL and Prisma. Deployed services with Docker and AWS.",
        },
      ],
      projects: [
        {
          name: "Hiring workflow platform",
          description:
            "A React, Next.js and PostgreSQL application with Prisma data modelling and Redis-backed background jobs.",
          technologies: ["React", "Next.js", "TypeScript", "PostgreSQL", "Prisma", "Redis"],
          url: "",
        },
      ],
      education: [],
      certifications: [],
      employmentTypes: ["Full-time"],
      preferredLocations: ["Mohali", "Remote"],
      relocationReady: true,
      customAnswers: {},
    },
  });
  expect(profile.status(), await profile.text()).toBe(200);

  const existingDemoJobs = await prisma.job.findMany({
    where: { source: "demo" },
    select: { id: true },
  });
  const existingDemoJobIds = new Set(existingDemoJobs.map((job) => job.id));

  const discovery = await request.post("/api/jobs/discover", {
    headers,
    data: { sources: ["demo"], includeDemo: true, limitPerSource: 10, sync: true },
  });
  expect(discovery.status(), await discovery.text()).toBe(200);

  const demoJobs = await prisma.job.findMany({
    where: { source: "demo" },
    select: { id: true },
  });
  createdDemoJobIds = demoJobs.map((job) => job.id).filter((id) => !existingDemoJobIds.has(id));

  const job = await prisma.job.findUniqueOrThrow({
    where: { source_externalId: { source: "demo", externalId: "senior-fullstack-mohali" } },
  });
  expect(job.isDemo).toBe(true);
  expect(job.applicationUrl).toContain("/demo/apply.html");

  const match = await prisma.jobMatch.findUniqueOrThrow({
    where: { userId_jobId: { userId: userId!, jobId: job.id } },
  });
  expect(match.isRelevant, match.explanation as never).toBe(true);

  const documents = await request.post(`/api/jobs/${job.id}/documents`, {
    headers,
    data: { formats: ["PDF"], sync: true },
  });
  expect(documents.status(), await documents.text()).toBe(200);
  const bundle = (await documents.json()) as {
    resume: Array<{ id: string; format: string }>;
    coverLetter: Array<{ id: string; format: string }>;
  };
  expect(bundle.resume.length).toBeGreaterThan(0);
  expect(bundle.coverLetter.length).toBeGreaterThan(0);

  const application = await prisma.application.findUniqueOrThrow({
    where: { userId_jobId: { userId: userId!, jobId: job.id } },
  });
  expect(application.resumeDocumentId).toBeTruthy();
  expect(application.coverDocumentId).toBeTruthy();
  expect(application.status).toBe("PENDING_SUBMISSION");

  const submit = await request.post(`/api/applications/${application.id}/submit`, {
    headers,
    data: { approved: true, sync: true },
  });
  expect(submit.status(), await submit.text()).toBe(200);
  const result = (await submit.json()) as {
    channel: string;
    status: string;
    confirmation?: string;
  };
  expect(result.channel).toBe("WEBSITE");
  expect(result.status, JSON.stringify(result)).toBe("SUBMITTED");
  expect(result.confirmation).toContain("DEMO-");

  const submitted = await prisma.application.findUniqueOrThrow({
    where: { id: application.id },
  });
  expect(submitted.status).toBe("SUBMITTED");
  expect(submitted.method).toBe("WEBSITE");

  const run = await prisma.automationRun.findFirst({
    where: { applicationId: application.id },
    orderBy: { startedAt: "desc" },
  });
  expect(run?.status).toBe("SUBMITTED");
  const resultMeta = run?.result as { screenshot?: string | null } | null;
  if (resultMeta?.screenshot) {
    screenshotPath = path.join(process.cwd(), resultMeta.screenshot);
  }
});
