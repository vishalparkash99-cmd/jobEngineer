const PRIVATE_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^169\.254\./,
  /^0\.0\.0\.0$/,
  /^\[?::1\]?$/,
  /\.local$/i,
  /^metadata\./i,
];

export function isPrivateHost(hostname: string): boolean {
  return PRIVATE_HOST_PATTERNS.some((pattern) => pattern.test(hostname));
}

export function parseSafeHttpUrl(value: string, allowedPrivateOrigin?: string): URL | null {
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (isPrivateHost(url.hostname)) {
      if (!allowedPrivateOrigin) return null;
      if (url.origin !== new URL(allowedPrivateOrigin).origin) return null;
    }
    return url;
  } catch {
    return null;
  }
}

/**
 * Browser automation may only navigate to public HTTP(S) URLs and, if an
 * allowlist is configured, only hosts on that list. Private networks are always
 * blocked to prevent SSRF.
 */
export function assertNavigationAllowed(value: string, allowlist: string[] = []): URL {
  const url = parseSafeHttpUrl(value);
  if (!url) throw new Error(`Blocked unsafe application URL: ${value}`);
  if (allowlist.length > 0) {
    const host = url.hostname.toLowerCase();
    const allowed = allowlist.some(
      (domain) => host === domain || host.endsWith(`.${domain}`),
    );
    if (!allowed) {
      throw new Error(
        `Domain ${url.hostname} is not in AUTOMATION_ALLOWED_DOMAINS. Add it to enable this workflow.`,
      );
    }
  }
  return url;
}
