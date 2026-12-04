import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { hashPassword, validatePasswordStrength } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { registerSchema } from "@/lib/validation";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";

export async function POST(request: Request) {
  if (!env.allowRegistration) {
    return Response.json({ error: "Registration is disabled on this instance." }, { status: 403 });
  }
  const limit = rateLimit(`register:${clientKey(request)}`, 5, 15 * 60_000);
  if (!limit.ok) {
    return Response.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }

  const body = await request.json().catch(() => null);
  const parsed = registerSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Check your name, email and password.", details: parsed.error.flatten() }, { status: 400 });
  }
  const passwordError = validatePasswordStrength(parsed.data.password);
  if (passwordError) return Response.json({ error: passwordError }, { status: 400 });

  const email = parsed.data.email.toLowerCase().trim();
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return Response.json({ error: "An account with this email already exists." }, { status: 409 });

  const passwordHash = await hashPassword(parsed.data.password);
  const user = await prisma.user.create({
    data: {
      email,
      name: parsed.data.name.trim(),
      passwordHash,
      settings: { create: {} },
      profile: {
        create: {
          fullName: parsed.data.name.trim(),
          email,
          skills: [],
          employmentTypes: [],
          preferredLocations: [],
        },
      },
    },
  });

  await createSession(user.id);
  return Response.json({ ok: true, user: { id: user.id, email: user.email, name: user.name } });
}
