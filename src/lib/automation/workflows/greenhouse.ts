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

function splitName(fullName: string) {
  const parts = fullName.trim().split(/\s+/);
  return { first: parts[0] ?? fullName, last: parts.slice(1).join(" ") || parts[0] || "" };
}

/**
 * Generic Greenhouse application form support. Selectors follow Greenhouse's
 * public application forms. It has NOT been validated against every board and
 * will pause instead of guessing when a required question is unknown.
 */
export const greenhouseWorkflow: AutomationWorkflow = {
  id: "greenhouse",
  name: "Greenhouse job board",
  supports(url) {
    return /(^|\.)greenhouse\.io$/i.test(url.hostname);
  },
  async run(page, input) {
    const steps: AutomationStep[] = [];
    await page.goto(input.job.applicationUrl, { waitUntil: "domcontentloaded", timeout: input.timeoutMs });
    const challenge = await detectChallenge(page);
    if (challenge) {
      addStep(steps, "challenge-check", "paused", challenge);
      return { status: "PAUSED", reason: challenge, steps };
    }

    const { first, last } = splitName(input.profile.fullName);
    const p = input.profile;
    const filledName = await fillFirst(page, ["#first_name", 'input[name="first_name"]'], first);
    const filledLast = await fillFirst(page, ["#last_name", 'input[name="last_name"]'], last);
    const filledEmail = await fillFirst(page, ["#email", 'input[name="email"]'], p.email);
    const filledPhone = await fillFirst(page, ["#phone", 'input[name="phone"]'], p.phone);
    await fillFirst(page, ["#job_application_location", 'input[name="job_application_location"]'], p.currentLocation);
    await fillFirst(page, ["#job_application_linkedin", 'input[name*="linkedin"]'], p.linkedinUrl);
    await fillFirst(page, ["#job_application_website", 'input[name*="website"]'], p.githubUrl);
    const uploaded = await uploadFirst(page, ["#resume", 'input[name="resume"]', 'input[type="file"]'], input.resumePath);
    await fillFirst(page, ["#cover_letter", 'textarea[name="cover_letter"]', 'textarea[name*="cover"]'], input.coverLetter);

    addStep(steps, "fill-fields", filledName && filledEmail ? "ok" : "error", "Name, contact and resume fields");
    if (!uploaded) {
      addStep(steps, "upload-resume", "paused", "Resume upload field not found");
      return { status: "PAUSED", reason: "Could not locate the resume upload field on this Greenhouse form.", steps };
    }

    const missing = await countEmptyRequired(page);
    if (missing > 0) {
      addStep(steps, "required-fields", "paused", `${missing} required fields are still empty`);
      return {
        status: "PAUSED",
        reason: "Required application questions need answers. Open the job URL and add custom answers first.",
        steps,
      };
    }

    const clicked = await clickFirst(page, ['input[type="submit"]', 'button[type="submit"]', "#submit_app"]);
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
