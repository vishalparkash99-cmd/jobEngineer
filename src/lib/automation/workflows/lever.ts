import type { AutomationStep, AutomationWorkflow } from "@/lib/automation/types";
import {
  addStep,
  clickFirst,
  countEmptyRequired,
  detectChallenge,
  detectSubmissionError,
  detectSuccess,
  fillFirst,
  uploadFirst,
} from "@/lib/automation/helpers";

/**
 * Generic Lever application form support. Not validated against every company
 * page; falls back to pausing whenever it cannot verify a safe submission.
 */
export const leverWorkflow: AutomationWorkflow = {
  id: "lever",
  name: "Lever job board",
  supports(url) {
    return /(^|\.)lever\.co$/i.test(url.hostname);
  },
  async run(page, input) {
    const steps: AutomationStep[] = [];
    await page.goto(input.job.applicationUrl, { waitUntil: "domcontentloaded", timeout: input.timeoutMs });
    const challenge = await detectChallenge(page);
    if (challenge) {
      addStep(steps, "challenge-check", "paused", challenge);
      return { status: "PAUSED", reason: challenge, steps };
    }

    const p = input.profile;
    const filledName = await fillFirst(page, ['input[name="name"]', "#name"], p.fullName);
    const filledEmail = await fillFirst(page, ['input[name="email"]', "#email"], p.email);
    const filledPhone = await fillFirst(page, ['input[name="phone"]', "#phone"], p.phone);
    await fillFirst(page, ['input[name="location"]', "#location"], p.currentLocation);
    await fillFirst(page, ['input[name="urls[LinkedIn]"]', 'input[name*="linkedin" i]'], p.linkedinUrl);
    await fillFirst(page, ['input[name="urls[GitHub]"]', 'input[name*="github" i]'], p.githubUrl);
    const uploaded = await uploadFirst(page, ['input[name="resume"]', 'input[type="file"]'], input.resumePath);
    await fillFirst(page, ['textarea[name="comments"]', 'textarea[name*="cover" i]'], input.coverLetter);

    addStep(steps, "fill-fields", filledName && filledEmail ? "ok" : "error");
    if (!uploaded) {
      addStep(steps, "upload-resume", "paused", "Resume upload field not found");
      return { status: "PAUSED", reason: "Could not locate the resume upload field on this Lever form.", steps };
    }

    const missing = await countEmptyRequired(page);
    if (missing > 0) {
      addStep(steps, "required-fields", "paused", `${missing} required fields are still empty`);
      return { status: "PAUSED", reason: "Required questions need answers before submission.", steps };
    }

    const clicked = await clickFirst(page, ['button[type="submit"]', 'input[type="submit"]', ".template-btn-submit"]);
    if (!clicked) {
      addStep(steps, "submit", "error");
      return { status: "FAILED", reason: "Submit button not found.", steps };
    }
    await page.waitForTimeout(2500);

    const challengeAfter = await detectChallenge(page);
    if (challengeAfter) {
      addStep(steps, "verify", "paused", challengeAfter);
      return { status: "PAUSED", reason: challengeAfter, steps };
    }
    const error = await detectSubmissionError(page);
    if (error) {
      addStep(steps, "verify", "error", error);
      return { status: "FAILED", reason: error, steps };
    }
    const success = await detectSuccess(page, input.job.applicationUrl);
    if (!success) {
      addStep(steps, "verify", "paused", "No confirmation message found");
      return { status: "PAUSED", reason: "Submission could not be confirmed. Verify manually.", steps };
    }
    addStep(steps, "verify", "ok", success);
    return { status: "SUBMITTED", confirmation: success, steps };
  },
};
