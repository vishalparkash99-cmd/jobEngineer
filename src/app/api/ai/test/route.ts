import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { aiTestSchema } from "@/lib/validation";
import { testAiConnection } from "@/lib/ai/provider";
import { resolveAiConfig, DEFAULT_MODELS } from "@/lib/services/settings";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const limit = rateLimit(`ai-test:${user.id}:${clientKey(request)}`, 15, 10 * 60_000);
    if (!limit.ok) return Response.json({ error: "Too many connection tests. Try again later." }, { status: 429 });

    const body = await request.json().catch(() => ({}));
    const parsed = aiTestSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Select a provider." }, { status: 400 });

    const resolved = await resolveAiConfig(user.id);
    const provider = parsed.data.provider;
    const model =
      parsed.data.model ||
      (provider === resolved.provider ? resolved.model : DEFAULT_MODELS[provider]);
    const apiKey = parsed.data.apiKey || (provider === resolved.provider ? resolved.apiKey : null);

    if (!apiKey) {
      return Response.json(
        { ok: false, message: `No API key available for ${provider}. Add one or set it in .env.` },
        { status: 400 },
      );
    }

    const result = await testAiConnection({ provider, model, apiKey });
    return Response.json(result, { status: result.ok ? 200 : 502 });
  } catch (error) {
    return jsonError(error);
  }
}
