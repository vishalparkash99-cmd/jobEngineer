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

export async function getOrCreateSettings(userId: string) {
  const existing = await prisma.appSettings.findUnique({ where: { userId } });
  if (existing) return existing;
  return prisma.appSettings.create({
    data: {
      userId,
      aiProvider: normalizeProvider(env.aiProvider),
      aiModel: env.aiModel || null,
      theme: "modern-light",
      locationPriority: ["Remote", "Hybrid", "On-site"],
    },
  });
}

export async function getOrCreateProfile(userId: string) {
  const existing = await prisma.candidateProfile.findUnique({ where: { userId } });
  if (existing) return existing;
  const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
  return prisma.candidateProfile.create({
    data: {
      userId,
      fullName: user.name || "",
      email: user.email,
      skills: [],
      employmentTypes: [],
      preferredLocations: [],
    },
  });
}

export async function getProviderKey(userId: string, provider: AiProvider) {
  const credential = await prisma.providerCredential.findUnique({
    where: { userId_provider: { userId, provider } },
  });
  if (credential) {
    const { decryptSecret } = await import("@/lib/security/crypto");
    return { key: decryptSecret(credential.encryptedKey), source: "user" as const, hint: credential.keyHint };
  }
  const envKey = envKeyFor(provider);
  if (envKey) return { key: envKey, source: "env" as const, hint: undefined };
  return null;
}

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
  const [settings, credentials] = await Promise.all([
    getOrCreateSettings(userId),
    prisma.providerCredential.findMany({ where: { userId } }),
  ]);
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
