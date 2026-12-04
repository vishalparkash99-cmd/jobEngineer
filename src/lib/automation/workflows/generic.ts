import type { AutomationStep, AutomationWorkflow } from "@/lib/automation/types";
import {
  addStep,
  clickFirst,
  detectChallenge,
  detectSubmissionError,
  detectSuccess,
  emptyRequiredFieldLabels,
  fillByAttributePatterns,
  fillFirst,
  selectByPatterns,
  uploadFirst,
} from "@/lib/automation/helpers";

const SENSITIVE_PATTERNS = /salary|compensation|ctc|notice period|relocation|authoriz|sponsor|visa/i;

/**
 * Best-effort generic form filler. It never guesses sensitive answers and pauses
 * whenever a required question cannot be answered from verified profile data.
 */
export const genericWorkflow: AutomationWorkflow = {
  id: "generic",
  name: "Generic application form",
  supports(url) {
    return /^https?:$/.test(url.protocol);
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
    const answers = p.customAnswers ?? {};
    await fillFirst(page, ['input[name*="full" i][name*="name" i]', "#full-name", "#name"], p.fullName);
    await fillByAttributePatterns(page, [/full.?name|^name$|first.?name/], p.fullName);
    await fillFirst(page, ['input[type="email"]', "#email", 'input[name*="email" i]'], p.email);
    await fillByAttributePatterns(page, [/e-?mail/], p.email);
    await fillFirst(page, ['input[type="tel"]', "#phone", 'input[name*="phone" i]'], p.phone);
    await fillByAttributePatterns(page, [/phone|mobile|contact/], p.phone);
    await fillByAttributePatterns(page, [/location|city|address/], p.currentLocation);
    await fillByAttributePatterns(page, [/linkedin/], p.linkedinUrl);
    await fillByAttributePatterns(page, [/github|portfolio|website/], p.githubUrl);
    await fillByAttributePatterns(page, [/expected.?salary|compensation|ctc/], p.expectedSalary);
    await fillByAttributePatterns(page, [/notice.?period|availability/], p.noticePeriod);
    await fillByAttributePatterns(page, [/relocation/], answers.relocation);
    await fillByAttributePatterns(page, [/authoriz|visa|sponsor/], answers.workAuthorization);
    await selectByPatterns(page, [/authoriz|visa|sponsor/], answers.workAuthorization);

    const uploaded = await uploadFirst(page, ['input[type="file"]', 'input[name*="resume" i]'], input.resumePath);
    if (uploaded) addStep(steps, "upload-resume", "ok");
    else addStep(steps, "upload-resume", "skipped", "No file input found");

    const coverFilled = await fillFirst(
      page,
      ['textarea[name*="cover" i]', 'textarea[id*="cover" i]', 'textarea[name*="message" i]', "textarea"],
      input.coverLetter,
    );
    addStep(steps, "cover-letter", coverFilled ? "ok" : "skipped");
    addStep(steps, "fill-fields", "ok", "Filled known profile fields");

    const emptyLabels = await emptyRequiredFieldLabels(page);
    if (emptyLabels.length > 0) {
      const sensitive = emptyLabels.filter((label) => SENSITIVE_PATTERNS.test(label));
      const reason = sensitive.length
        ? `Required questions need verified answers: ${sensitive.join("; ")}`
        : `Required fields are still empty: ${emptyLabels.slice(0, 4).join("; ")}`;
      addStep(steps, "required-fields", "paused", reason);
      return { status: "PAUSED", reason, steps };
    }

    const clicked = await clickFirst(page, [
      'button[type="submit"]',
      'input[type="submit"]',
      'button:has-text("Submit")',
      'button:has-text("Apply")',
    ]);
    if (!clicked) {
      addStep(steps, "submit", "paused", "Submit button not identified");
      return { status: "PAUSED", reason: "Could not safely identify the submit button on this site.", steps };
    }
    addStep(steps, "submit", "ok");
    await page.waitForTimeout(3000);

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
      addStep(steps, "verify", "paused", "No confirmation detected");
      return { status: "PAUSED", reason: "Submission could not be confirmed. Check the site manually.", steps };
    }
    addStep(steps, "verify", "ok", success);
    return { status: "SUBMITTED", confirmation: success, steps };
  },
};
