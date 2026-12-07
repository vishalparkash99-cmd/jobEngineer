import type { AutomationStep, AutomationWorkflow } from "@/lib/automation/types";
import {
  addStep,
  clickFirst,
  detectChallenge,
  detectSubmissionError,
  detectSuccess,
  fillFirst,
  readTestId,
  uploadFirst,
} from "@/lib/automation/helpers";

/**
 * Local demo workflow used to prove the automation pipeline end-to-end without
 * touching third-party sites. It is the only workflow exercised in CI.
 */
export const demoWorkflow: AutomationWorkflow = {
  id: "demo",
  name: "Job Engineer demo application form",
  supports(url, job) {
    return job.isDemo && /\/demo\/apply\.html$/.test(url.pathname);
  },
  async run(page, input) {
    const steps: AutomationStep[] = [];
    await page.goto(input.job.applicationUrl, { waitUntil: "domcontentloaded", timeout: input.timeoutMs });

    const challenge = await detectChallenge(page);
    if (challenge) {
      addStep(steps, "challenge-check", "paused", challenge);
      return { status: "PAUSED", reason: challenge, steps };
    }
    addStep(steps, "navigate", "ok", input.job.applicationUrl);

    await fillFirst(page, ["#full-name", 'input[name="fullName"]'], input.profile.fullName);
    await fillFirst(page, ["#email", 'input[name="email"]'], input.profile.email);
    await fillFirst(page, ["#phone", 'input[name="phone"]'], input.profile.phone);
    await fillFirst(page, ["#location", 'input[name="location"]'], input.profile.currentLocation);
    await fillFirst(page, ["#cover-letter", 'textarea[name="coverLetter"]'], input.coverLetter);
    addStep(steps, "fill-fields", "ok", "Filled name, email, phone, location and cover letter");

    const uploaded = await uploadFirst(page, ["#resume", 'input[name="resume"]'], input.resumePath);
    if (!uploaded) {
      addStep(steps, "upload-resume", "error", "Resume file input not found");
      return { status: "FAILED", reason: "Could not find the resume upload field.", steps };
    }
    addStep(steps, "upload-resume", "ok");

    const clicked = await clickFirst(page, ["#submit-application", 'button[type="submit"]']);
    if (!clicked) {
      addStep(steps, "submit", "error", "Submit button not found");
      return { status: "FAILED", reason: "Could not find the submit button.", steps };
    }
    addStep(steps, "submit", "ok");

    await page.waitForTimeout(1500);
    const error = await detectSubmissionError(page);
    if (error) {
      addStep(steps, "verify", "error", error);
      return { status: "FAILED", reason: error, steps };
    }

    const confirmation = await readTestId(page, "confirmation");
    const success = confirmation || (await detectSuccess(page, input.job.applicationUrl));
    if (!success) {
      addStep(steps, "verify", "paused", "No confirmation detected");
      return {
        status: "PAUSED",
        reason: "Could not confirm the application was submitted. Check the site manually.",
        steps,
      };
    }

    addStep(steps, "verify", "ok", confirmation ? `Confirmation: ${confirmation}` : "Confirmation page reached");
    return { status: "SUBMITTED", confirmation: confirmation ?? success, steps };
  },
};
