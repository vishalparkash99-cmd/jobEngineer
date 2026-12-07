const requiredInProduction = ["DATABASE_URL", "AUTH_SECRET", "APP_ENCRYPTION_KEY"] as const;

export function assertServerEnv() {
  if (process.env.NODE_ENV === "production") {
    const missing = requiredInProduction.filter((key) => !process.env[key]);
    if (missing.length > 0) {
      throw new Error(
        `Missing required environment variables: ${missing.join(", ")}. See .env.example.`,
      );
    }
  }
}

export const env = {
  get appUrl() {
    return process.env.APP_URL || "http://localhost:3000";
  },
  get databaseUrl() {
    return process.env.DATABASE_URL;
  },
  get redisUrl() {
    return process.env.REDIS_URL || "redis://localhost:6379";
  },
  get authSecret() {
    return process.env.AUTH_SECRET || "dev-only-insecure-auth-secret-change-me";
  },
  get encryptionKey() {
    return process.env.APP_ENCRYPTION_KEY || process.env.AUTH_SECRET || "dev-only-insecure-encryption-key";
  },
  get allowRegistration() {
    return (process.env.ALLOW_REGISTRATION ?? "true").toLowerCase() === "true";
  },
  get aiProvider() {
    return process.env.AI_PROVIDER || "google";
  },
  get aiModel() {
    return process.env.AI_MODEL || "";
  },
  get google() {
    return {
      clientId: process.env.GOOGLE_CLIENT_ID || "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
      redirectUri: process.env.GOOGLE_REDIRECT_URI || `${this.appUrl}/api/gmail/callback`,
    };
  },
  get automation() {
    return {
      headless: (process.env.AUTOMATION_HEADLESS ?? "true").toLowerCase() !== "false",
      timeoutMs: Number(process.env.AUTOMATION_TIMEOUT_MS || 45000),
      allowedDomains: (process.env.AUTOMATION_ALLOWED_DOMAINS || "")
        .split(",")
        .map((d) => d.trim().toLowerCase())
        .filter(Boolean),
    };
  },
  get discoveryUserAgent() {
    return process.env.DISCOVERY_USER_AGENT || "Job EngineerAI/0.1 (open-source job agent)";
  },
  get demoMode() {
    return (process.env.DEMO_MODE ?? "false").toLowerCase() === "true";
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
};
