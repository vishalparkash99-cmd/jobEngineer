import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { settingsSchema } from "@/lib/validation";
import { getOrCreateSettings } from "@/lib/services/settings";

export async function GET() {
  try {
    const user = await requireApiUser();
    const settings = await getOrCreateSettings(user.id);
    return Response.json({ settings });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireApiUser();
    const body = await request.json().catch(() => null);
    const parsed = settingsSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json({ error: "Invalid settings.", details: parsed.error.flatten() }, { status: 400 });
    }
    await getOrCreateSettings(user.id);
    const data = { ...parsed.data };

    if (data.allowedAutomationDomains) {
      data.allowedAutomationDomains = Array.from(
        new Set(
          data.allowedAutomationDomains
            .map((domain) => domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
            .filter(Boolean),
        ),
      );
    }
    if (data.applicationMode && data.applicationMode !== "AUTOMATIC") {
      data.autoApplyEnabled = false;
    }
    if (data.aiModel === "") data.aiModel = null;

    const settings = await prisma.appSettings.update({
      where: { userId: user.id },
      data,
    });
    return Response.json({ settings });
  } catch (error) {
    return jsonError(error);
  }
}
