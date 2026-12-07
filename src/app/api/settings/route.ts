import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { settingsSchema } from "@/lib/validation";
import { getOrCreateSettings } from "@/lib/services/settings";

function cleanList(values: string[] | undefined, max = 200) {
  if (!values) return undefined;
  return Array.from(
    new Set(values.map((v) => v.trim()).filter(Boolean)),
  ).slice(0, max);
}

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
    const data = { ...parsed.data } as Record<string, unknown>;

    if (Array.isArray(data.allowedAutomationDomains)) {
      data.allowedAutomationDomains = Array.from(
        new Set(
          (data.allowedAutomationDomains as string[])
            .map((domain) => domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, ""))
            .filter(Boolean),
        ),
      ).slice(0, 100);
    }
    if (Array.isArray(data.discoverySources)) data.discoverySources = cleanList(data.discoverySources as string[], 20);
    if (Array.isArray(data.locationPriority)) data.locationPriority = cleanList(data.locationPriority as string[], 10);
    if (Array.isArray(data.targetJobTitles)) data.targetJobTitles = cleanList(data.targetJobTitles as string[], 20);
    if (Array.isArray(data.preferredTechnologies)) data.preferredTechnologies = cleanList(data.preferredTechnologies as string[], 50);
    if (Array.isArray(data.preferredCompanies)) data.preferredCompanies = cleanList(data.preferredCompanies as string[], 50);
    if (Array.isArray(data.blacklistedCompanies)) data.blacklistedCompanies = cleanList(data.blacklistedCompanies as string[], 200);
    if (data.applicationMode && data.applicationMode !== "AUTOMATIC") {
      data.autoApplyEnabled = false;
    }
    if (data.aiModel === "") data.aiModel = null;
    if (data.minExperience === "") data.minExperience = null;
    if (data.minSalary === "") data.minSalary = null;

    const settings = await prisma.appSettings.update({
      where: { userId: user.id },
      data: data as never,
    });
    return Response.json({ settings });
  } catch (error) {
    return jsonError(error);
  }
}
