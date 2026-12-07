import { sleep } from "@/lib/utils";

const lastRequestByHost = new Map<string, number>();

export class HttpError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

async function throttle(url: string, minIntervalMs = 300) {
  const host = new URL(url).host;
  const last = lastRequestByHost.get(host) ?? 0;
  const wait = minIntervalMs - (Date.now() - last);
  if (wait > 0) await sleep(wait);
  lastRequestByHost.set(host, Date.now());
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit = {},
  opts: { timeoutMs?: number; attempts?: number; userAgent?: string } = {},
): Promise<Response> {
  const attempts = opts.attempts ?? 3;
  const timeoutMs = opts.timeoutMs ?? 20000;
  let lastError: unknown;

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      await throttle(url);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const response = await fetch(url, {
        ...init,
        signal: controller.signal,
        headers: {
          "user-agent": opts.userAgent || "Job EngineerAI/0.1",
          accept: "application/json, text/xml, application/rss+xml, text/plain, */*",
          ...(init.headers || {}),
        },
      });
      clearTimeout(timer);

      if (response.status === 429 || response.status >= 500) {
        if (attempt < attempts - 1) {
          const retryAfter = Number(response.headers.get("retry-after"));
          const delay = Number.isFinite(retryAfter) && retryAfter > 0
            ? retryAfter * 1000
            : 1000 * Math.pow(2, attempt);
          await sleep(Math.min(delay, 15000));
          continue;
        }
      }
      if (!response.ok) {
        throw new HttpError(`HTTP ${response.status} for ${new URL(url).host}`, response.status);
      }
      return response;
    } catch (error) {
      lastError = error;
      if (error instanceof HttpError && error.status >= 400 && error.status < 500 && error.status !== 429) {
        throw error;
      }
      if (attempt < attempts - 1) {
        await sleep(1000 * Math.pow(2, attempt));
        continue;
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Request failed");
}

export async function fetchJson<T>(url: string, opts?: { userAgent?: string; timeoutMs?: number; headers?: Record<string, string> }): Promise<T> {
  const response = await fetchWithRetry(url, { headers: opts?.headers }, opts);
  const text = await response.text();
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`Expected JSON from ${new URL(url).host} but received: ${text.slice(0, 120)}`);
  }
}

export async function fetchText(url: string, opts?: { userAgent?: string; timeoutMs?: number }): Promise<string> {
  const response = await fetchWithRetry(url, {}, opts);
  return response.text();
}
