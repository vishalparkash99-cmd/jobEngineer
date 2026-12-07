import { prisma } from "@/lib/db";
import type { AiProvider } from "@prisma/client";
import { env } from "@/lib/env";

const PROVIDERS: AiProvider[] = ["google", "openai", "anthropic", "openrouter"];

export const PROVIDER_LABELS: Record<AiProvider, string> = {
  google: "Google Gemini",
  openai: "OpenAI",
  anthropic: "Anthropic Claude",
  openrouter: "OpenRouter",
};

export const DEFAULT_MODELS: Record<AiProvider, string> = {
  // Model ids change regularly. Users should confirm the current id in the
  // provider's documentation; these are only convenient starting points.
  google: "gemini-2.5-flash",
  openai: "gpt-4.1-mini",
  anthropic: "claude-sonnet-4-5",
  openrouter: "google/gemini-2.5-flash",
};

export function envKeyFor(provider: AiProvider): string | undefined {
  switch (provider) {
    case "google":
      return process.env.GEMINI_API_KEY || undefined;
    case "openai":
      return process.env.OPENAI_API_KEY || undefined;
    case "anthropic":
      return process.env.ANTHROPIC_API_KEY || undefined;
    case "openrouter":
      return process.env.OPENROUTER_API_KEY || undefined;
  }
}

export function normalizeProvider(value: string | undefined | null): AiProvider {
  const candidate = (value || "").toLowerCase() as AiProvider;
  return PROVIDERS.includes(candidate) ? candidate : "google";
}

async function _getOrCreateSettings(userId: string) {
  const existing = await prisma.appSettings.findUnique({ where: { userId } });
  if (existing) return existing;
  try {
    return await prisma.appSettings.create({
      data: {
        userId,
        aiProvider: normalizeProvider(env.aiProvider),
        aiModel: env.aiModel || null,
        theme: "modern-light",
        locationPriority: ["Remote", "Hybrid", "On-site"],
      },
    });
  } catch {
    // Race-safe: if another request created it, read it.
    const again = await prisma.appSettings.findUnique({ where: { userId } });
    if (again) return again;
    throw new Error("Unable to load settings");
  }
}
export const getOrCreateSettings = _getOrCreateSettings;

async function _getOrCreateProfile(userId: string) {
  const existing = await prisma.candidateProfile.findUnique({ where: { userId } });
  if (existing) return existing;
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, name: true, email: true } });
  if (!user) throw new Error("User not found");
  try {
    return await prisma.candidateProfile.create({
      data: {
        userId,
        fullName: user.name || "",
        email: user.email,
        skills: [],
        employmentTypes: [],
        preferredLocations: [],
      },
    });
  } catch {
    const again = await prisma.candidateProfile.findUnique({ where: { userId } });
    if (again) return again;
    throw new Error("Unable to load profile");
  }
}
export const getOrCreateProfile = _getOrCreateProfile;

async function _getProviderKey(userId: string, provider: AiProvider) {
  const credential = await prisma.providerCredential.findUnique({
    where: { userId_provider: { userId, provider } },
    select: { encryptedKey: true, keyHint: true },
  });
  if (credential) {
    const { decryptSecret } = await import("@/lib/security/crypto");
    return { key: decryptSecret(credential.encryptedKey), source: "user" as const, hint: credential.keyHint };
  }
  const envKey = envKeyFor(provider);
  if (envKey) return { key: envKey, source: "env" as const, hint: undefined };
  return null;
}
export const getProviderKey = _getProviderKey;

export async function resolveAiConfig(userId: string) {
  const settings = await getOrCreateSettings(userId);
  const provider = normalizeProvider(settings.aiProvider);
  const model =
    settings.aiModel || env.aiModel || DEFAULT_MODELS[provider];
  const credential = await getProviderKey(userId, provider);
  return {
    provider,
    model,
    apiKey: credential?.key ?? null,
    keySource: credential?.source ?? null,
    settings,
  };
}

export async function listProviderStatus(userId: string) {
  const settings = await getOrCreateSettings(userId);
  const credentials = await prisma.providerCredential.findMany({
    where: { userId },
    select: { provider: true, keyHint: true },
  });
  return PROVIDERS.map((provider) => {
    const stored = credentials.find((c) => c.provider === provider);
    return {
      provider,
      label: PROVIDER_LABELS[provider],
      configured: Boolean(stored) || Boolean(envKeyFor(provider)),
      source: stored ? "user" : envKeyFor(provider) ? "env" : null,
      hint: stored?.keyHint ?? null,
      defaultModel: DEFAULT_MODELS[provider],
      selected: settings.aiProvider === provider,
    };
  });
}
