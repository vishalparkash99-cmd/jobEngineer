import { chromium } from "playwright";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { isPrivateHost, parseSafeHttpUrl } from "@/lib/security/url";
import { pickWorkflow, getWorkflow } from "@/lib/automation/workflows";
import type { AutomationStatus, WorkflowResult } from "@/lib/automation/types";
import { logActivity } from "@/lib/activity";

function safeFileBase(value: string) {
  return value.replace(/[^a-zA-Z0-9_-]/g, "-").slice(0, 80);
}

async function saveScreenshot(runId: string, data: Buffer) {
  const dir = path.join(process.cwd(), "storage", "automation");
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `${safeFileBase(runId)}.png`);
  await fs.writeFile(file, data);
  return path.relative(process.cwd(), file);
}

export async function runWebsiteApplication(input: {
  userId: string;
  applicationId: string;
  workflowId?: string;
}): Promise<{ status: AutomationStatus; reason?: string; confirmation?: string }> {
  const application = await prisma.application.findFirst({
    where: { id: input.applicationId, userId: input.userId },
    include: {
      job: true,
      resumeDocument: true,
      coverDocument: true,
      user: { include: { profile: true, settings: true } },
    },
  });
  if (!application) throw new Error("Application not found");
  if (["SUBMITTED", "EMAIL_SENT", "INTERVIEW"].includes(application.status)) {
    throw new Error(`Application is already ${application.status.toLowerCase()}.`);
  }
  if (!application.job.applicationUrl) {
    throw new Error("This job has no application URL. Use the email channel or apply manually.");
  }
  if (!application.resumeDocument?.fileData) {
    throw new Error("A tailored resume PDF is required. Generate documents first.");
  }
  const profile = application.user.profile;
  if (!profile || !profile.fullName || !profile.email) {
    throw new Error("Complete your candidate profile before automating an application.");
  }

  const appOrigin = new URL(env.appUrl).origin;
  let rawJobUrl: URL | null = null;
  try {
    rawJobUrl = new URL(application.job.applicationUrl);
  } catch {
    rawJobUrl = null;
  }
  const isDemoLocal = Boolean(application.job.isDemo && rawJobUrl?.origin === appOrigin);
  const jobUrl = parseSafeHttpUrl(
    application.job.applicationUrl,
    isDemoLocal ? appOrigin : undefined,
  );
  if (!jobUrl) throw new Error("Blocked unsafe application URL (private network or non-HTTP).");
  const allowedDomains = [
    ...env.automation.allowedDomains,
    ...(application.user.settings?.allowedAutomationDomains ?? []),
  ];
  if (!isDemoLocal && allowedDomains.length > 0) {
    const host = jobUrl.hostname.toLowerCase();
    const allowed = allowedDomains.some((domain) => host === domain || host.endsWith(`.${domain}`));
    if (!allowed) {
      throw new Error(
        `Domain ${jobUrl.hostname} is not allowed. Add it in Automation Settings → allowed domains.`,
      );
    }
  }

  const workflow = input.workflowId
    ? getWorkflow(input.workflowId)
    : pickWorkflow(jobUrl, {
        id: application.job.id,
        title: application.job.title,
        company: application.job.company,
        applicationUrl: application.job.applicationUrl,
        isDemo: application.job.isDemo,
      });
  if (!workflow) {
    return { status: "UNSUPPORTED", reason: "No application workflow is registered for this site." };
  }

  const run = await prisma.automationRun.create({
    data: {
      userId: input.userId,
      applicationId: application.id,
      workflow: workflow.id,
      status: "running",
    },
  });

  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "job-engineer-"));
  const resumePath = path.join(tempDir, "resume.pdf");
  const coverPath = path.join(tempDir, "cover-letter.pdf");
  await fs.writeFile(resumePath, Buffer.from(application.resumeDocument.fileData));
  if (application.coverDocument?.fileData) {
    await fs.writeFile(coverPath, Buffer.from(application.coverDocument.fileData));
  }
  const coverText = application.coverDocument?.content ?? "";

  let browser;
  let result: WorkflowResult | null = null;
  let screenshot: string | null = null;
  try {
    browser = await chromium.launch({
      headless: env.automation.headless,
      args: ["--no-sandbox", "--disable-dev-shm-usage"],
    });
    const context = await browser.newContext({
      viewport: { width: 1366, height: 900 },
      acceptDownloads: false,
      userAgent:
        "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 Job EngineerAI/0.1",
    });

    await context.route("**/*", async (route) => {
      try {
        const raw = route.request().url();
        if (raw.startsWith("data:") || raw.startsWith("blob:") || raw.startsWith("about:")) {
          return route.continue();
        }
        const url = new URL(raw);
        if (url.protocol !== "http:" && url.protocol !== "https:") return route.abort();
        if (isPrivateHost(url.hostname) && !(isDemoLocal && url.origin === appOrigin)) {
          return route.abort();
        }
        return route.continue();
      } catch {
        return route.abort();
      }
    });

    const page = await context.newPage();
    page.setDefaultTimeout(env.automation.timeoutMs);

    const profileAnswers =
      profile.customAnswers && typeof profile.customAnswers === "object" && !Array.isArray(profile.customAnswers)
        ? (profile.customAnswers as Record<string, string>)
        : {};

    result = await workflow.run(page, {
      job: {
        id: application.job.id,
        title: application.job.title,
        company: application.job.company,
        applicationUrl: application.job.applicationUrl,
        isDemo: application.job.isDemo,
      },
      profile: {
        fullName: profile.fullName,
        email: profile.email,
        phone: profile.phone,
        currentLocation: profile.currentLocation,
        linkedinUrl: profile.linkedinUrl,
        githubUrl: profile.githubUrl,
        expectedSalary: profile.expectedSalary,
        noticePeriod: profile.noticePeriod,
        customAnswers: profileAnswers,
      },
      coverLetter: coverText,
      resumePath,
      coverLetterPath: application.coverDocument?.fileData ? coverPath : undefined,
      timeoutMs: env.automation.timeoutMs,
      headless: env.automation.headless,
      allowDemoLocalhost: isDemoLocal,
      allowedDomains,
      logger: (message, meta) => console.log(`[automation:${workflow.id}] ${message}`, meta ?? {}),
    });

    try {
      const shot = await page.screenshot({ fullPage: false });
      screenshot = await saveScreenshot(run.id, shot);
    } catch {
      screenshot = null;
    }
  } catch (error) {
    const reason = error instanceof Error ? error.message : "Automation failed";
    result = { status: "FAILED", reason, steps: [] };
  } finally {
    await browser?.close().catch(() => undefined);
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }

  const outcome = result ?? { status: "FAILED" as const, reason: "Automation produced no result", steps: [] };

  await prisma.automationRun.update({
    where: { id: run.id },
    data: {
      status: outcome.status,
      steps: outcome.steps as unknown as object,
      result: {
        reason: outcome.reason ?? null,
        confirmation: outcome.confirmation ?? null,
        screenshot,
      },
      error: outcome.status === "SUBMITTED" ? null : outcome.reason ?? null,
      finishedAt: new Date(),
    },
  });

  if (outcome.status === "SUBMITTED") {
    await prisma.application.update({
      where: { id: application.id },
      data: {
        status: "SUBMITTED",
        method: "WEBSITE",
        appliedAt: new Date(),
        confirmation: outcome.confirmation ?? "website:submitted",
        failureReason: null,
      },
    });
  } else if (outcome.status === "FAILED") {
    await prisma.application.update({
      where: { id: application.id },
      data: { method: "WEBSITE", status: "FAILED", failureReason: outcome.reason ?? "Automation failed" },
    });
  } else {
    await prisma.application.update({
      where: { id: application.id },
      data: {
        method: "WEBSITE",
        status: "PENDING_SUBMISSION",
        failureReason: `Paused: ${outcome.reason ?? "manual review required"}`,
      },
    });
  }

  await logActivity({
    userId: input.userId,
    type: "application.website",
    level: outcome.status === "SUBMITTED" ? "success" : outcome.status === "FAILED" ? "error" : "warn",
    message:
      outcome.status === "SUBMITTED"
        ? `Website application submitted for ${application.job.title} at ${application.job.company}`
        : `Website application ${outcome.status.toLowerCase()} for ${application.job.title}: ${outcome.reason}`,
    jobId: application.jobId,
    applicationId: application.id,
    meta: { workflow: workflow.id, screenshot, steps: outcome.steps },
  });

  return { status: outcome.status, reason: outcome.reason, confirmation: outcome.confirmation };
}
