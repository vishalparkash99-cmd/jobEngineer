import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { aiCredentialSchema } from "@/lib/validation";
import { encryptSecret, maskSecret } from "@/lib/security/crypto";
import { getOrCreateSettings, DEFAULT_MODELS } from "@/lib/services/settings";
import { testAiConnection } from "@/lib/ai/provider";
import { logActivity } from "@/lib/activity";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";

export async function PUT(request: Request) {
  try {
    const user = await requireApiUser();
    const limit = rateLimit(`ai-key:${user.id}:${clientKey(request)}`, 20, 10 * 60_000);
    if (!limit.ok) return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });

    const body = await request.json().catch(() => null);
    const parsed = aiCredentialSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Enter a valid provider and API key." }, { status: 400 });
    }
    const { provider, apiKey, test } = parsed.data;
    const settings = await getOrCreateSettings(user.id);
    const model = parsed.data.model || settings.aiModel || DEFAULT_MODELS[provider];

    let testResult: Awaited<ReturnType<typeof testAiConnection>> | null = null;
    if (test) {
      testResult = await testAiConnection({ provider, model, apiKey });
      if (!testResult.ok) {
        return Response.json({ error: testResult.message, test: testResult }, { status: 400 });
      }
    }

    await prisma.providerCredential.upsert({
      where: { userId_provider: { userId: user.id, provider } },
      create: {
        userId: user.id,
        provider,
        encryptedKey: encryptSecret(apiKey.trim()),
        keyHint: maskSecret(apiKey.trim()),
      },
      update: {
        encryptedKey: encryptSecret(apiKey.trim()),
        keyHint: maskSecret(apiKey.trim()),
      },
    });

    await prisma.appSettings.update({
      where: { userId: user.id },
      data: { aiProvider: provider, aiModel: model },
    });

    await logActivity({
      userId: user.id,
      type: "ai.credentials_saved",
      level: "success",
      message: `Saved ${provider} API key and selected model ${model}`,
    });

    return Response.json({ ok: true, provider, model, test: testResult });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(request: Request) {
  try {
    const user = await requireApiUser();
    const provider = new URL(request.url).searchParams.get("provider");
    if (!provider) return Response.json({ error: "Provider is required." }, { status: 400 });
    await prisma.providerCredential.deleteMany({
      where: { userId: user.id, provider: provider as never },
    });
    await logActivity({
      userId: user.id,
      type: "ai.credentials_deleted",
      level: "warn",
      message: `Deleted stored ${provider} API key`,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
