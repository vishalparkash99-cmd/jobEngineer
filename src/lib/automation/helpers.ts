import type { Page } from "playwright";
import type { AutomationStep } from "@/lib/automation/types";

export function addStep(steps: AutomationStep[], name: string, status: AutomationStep["status"], detail?: string) {
  steps.push({ name, status, detail });
}

export async function pageText(page: Page) {
  try {
    return (await page.locator("body").innerText({ timeout: 5000 })).slice(0, 20000);
  } catch {
    return "";
  }
}

export async function detectChallenge(page: Page): Promise<string | null> {
  const text = (await pageText(page)).toLowerCase();
  const hasCaptchaFrame = await page
    .locator('iframe[src*="recaptcha"], iframe[src*="hcaptcha"], iframe[src*="turnstile"], iframe[title*="captcha" i]')
    .count()
    .catch(() => 0);
  if (hasCaptchaFrame > 0) return "CAPTCHA detected. Complete it manually, then retry.";
  if (/verify you are human|are you a robot|complete the captcha|solve the captcha/.test(text)) {
    return "CAPTCHA detected. Complete it manually, then retry.";
  }
  if (/checking your browser|just a moment|cloudflare|enable javascript and cookies/.test(text)) {
    return "Anti-bot challenge detected. This workflow is paused rather than bypassed.";
  }
  if (/(one[- ]time password|one[- ]time code|\botp\b|verification code|verify your (email|phone))/.test(text)) {
    return "OTP / verification challenge detected. Complete it manually, then retry.";
  }
  return null;
}

export async function fillFirst(page: Page, selectors: string[], value: string | null | undefined) {
  if (!value) return false;
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    try {
      if ((await locator.count()) === 0) continue;
      if (!(await locator.isVisible().catch(() => false))) continue;
      await locator.fill(value, { timeout: 4000 });
      return true;
    } catch {
      continue;
    }
  }
  return false;
}

export async function fillByAttributePatterns(
  page: Page,
  patterns: RegExp[],
  value: string | null | undefined,
) {
  if (!value) return false;
  const candidates = page.locator("input:not([type=hidden]):not([type=file]), textarea");
  const count = await candidates.count();
  for (let i = 0; i < count; i++) {
    const element = candidates.nth(i);
    try {
      if (!(await element.isVisible().catch(() => false))) continue;
      const [name, id, placeholder, aria, type] = await Promise.all([
        element.getAttribute("name"),
        element.getAttribute("id"),
        element.getAttribute("placeholder"),
        element.getAttribute("aria-label"),
        element.getAttribute("type"),
      ]);
      const haystack = `${name ?? ""} ${id ?? ""} ${placeholder ?? ""} ${aria ?? ""}`.toLowerCase();
      if (type === "file" || type === "hidden" || type === "submit") continue;
      if (patterns.some((pattern) => pattern.test(haystack))) {
        await element.fill(value, { timeout: 4000 });
        return true;
      }
    } catch {
      continue;
    }
  }
  return false;
}

export async function selectByPatterns(page: Page, patterns: RegExp[], value: string | null | undefined) {
  if (!value) return false;
  const selects = page.locator("select");
  const count = await selects.count();
  for (let i = 0; i < count; i++) {
    const element = selects.nth(i);
    try {
      const [name, id, aria] = await Promise.all([
        element.getAttribute("name"),
        element.getAttribute("id"),
        element.getAttribute("aria-label"),
      ]);
      const haystack = `${name ?? ""} ${id ?? ""} ${aria ?? ""}`.toLowerCase();
      if (!patterns.some((pattern) => pattern.test(haystack))) continue;
      const options = await element.locator("option").allInnerTexts();
      const match = options.find((option) => option.toLowerCase().includes(value.toLowerCase()));
      if (match) {
        await element.selectOption({ label: match });
        return true;
      }
      await element.selectOption({ label: options[options.length - 1] }).catch(() => undefined);
      return true;
    } catch {
      continue;
    }
  }
  return false;
}

export async function uploadFirst(page: Page, selectors: string[], filePath: string) {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    try {
      if ((await locator.count()) === 0) continue;
      await locator.setInputFiles(filePath, { timeout: 8000 });
      return true;
    } catch {
      continue;
    }
  }
  const anyFile = page.locator('input[type="file"]').first();
  if ((await anyFile.count()) > 0) {
    await anyFile.setInputFiles(filePath, { timeout: 8000 });
    return true;
  }
  return false;
}

export async function clickFirst(page: Page, selectors: string[]) {
  for (const selector of selectors) {
    const locator = page.locator(selector).first();
    try {
      if ((await locator.count()) === 0) continue;
      if (!(await locator.isVisible().catch(() => false))) continue;
      await locator.click({ timeout: 5000 });
      return true;
    } catch {
      continue;
    }
  }
  return false;
}

export async function countEmptyRequired(page: Page) {
  return page.evaluate(() => {
    const elements = Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
        "input[required], textarea[required], select[required]",
      ),
    );
    return elements.filter((element) => {
      if (element instanceof HTMLInputElement && (element.type === "file" || element.type === "hidden")) return false;
      if (!element.offsetParent) return false;
      return !element.value.trim();
    }).length;
  });
}

export async function detectSuccess(page: Page, originalUrl: string) {
  if (page.url() !== originalUrl) {
    const text = (await pageText(page)).toLowerCase();
    if (/thank|submitted|received|success|confirmation/.test(text)) {
      return "Application page navigated to a confirmation screen.";
    }
  }
  const text = (await pageText(page)).toLowerCase();
  if (/thank you for (applying|your application)|application (has been )?submitted|application received|successfully applied/.test(text)) {
    return "Confirmation message detected on the page.";
  }
  return null;
}

export async function detectSubmissionError(page: Page) {
  const text = (await pageText(page)).toLowerCase();
  if (/something went wrong|could not (submit|send)|failed to submit|there was an error|please fix the errors/.test(text)) {
    return "The site displayed a submission error.";
  }
  return null;
}

export async function readTestId(page: Page, testId: string) {
  const locator = page.locator(`[data-testid="${testId}"]`).first();
  if ((await locator.count()) === 0) return null;
  return (await locator.innerText().catch(() => "")).trim() || null;
}

export async function emptyRequiredFieldLabels(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const labels: string[] = [];
    const elements = Array.from(
      document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
        "input[required], textarea[required], select[required]",
      ),
    );
    for (const element of elements) {
      if (element instanceof HTMLInputElement && (element.type === "file" || element.type === "hidden")) continue;
      if (!element.offsetParent) continue;
      if (element.value.trim()) continue;
      const id = element.id;
      const label =
        (id ? document.querySelector(`label[for="${CSS.escape(id)}"]`)?.textContent : null) ||
        element.closest("label")?.textContent ||
        element.getAttribute("aria-label") ||
        element.getAttribute("name") ||
        "unknown field";
      labels.push(label.trim().slice(0, 120));
    }
    return labels;
  });
}
