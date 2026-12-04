import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { profileSchema } from "@/lib/validation";
import { normalizeSkillList } from "@/lib/discovery/skills";
import { uniqueStrings } from "@/lib/utils";

export async function GET() {
  try {
    const user = await requireApiUser();
    const profile = await prisma.candidateProfile.findUnique({ where: { userId: user.id } });
    return Response.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}

export async function PUT(request: Request) {
  try {
    const user = await requireApiUser();
    const body = await request.json().catch(() => null);
    const parsed = profileSchema.safeParse(body);
    if (!parsed.success) {
      return Response.json(
        { error: "Please check the profile fields.", details: parsed.error.flatten() },
        { status: 400 },
      );
    }
    const data = parsed.data;
    const values = {
      fullName: data.fullName.trim(),
      email: data.email.toLowerCase().trim(),
      phone: data.phone || null,
      currentLocation: data.currentLocation || null,
      totalExperience: data.totalExperience ?? null,
      currentDesignation: data.currentDesignation || null,
      summary: data.summary || null,
      skills: normalizeSkillList(data.skills),
      experience: data.experience,
      projects: data.projects,
      education: data.education,
      certifications: uniqueStrings(data.certifications),
      linkedinUrl: data.linkedinUrl || null,
      githubUrl: data.githubUrl || null,
      portfolioUrl: data.portfolioUrl || null,
      noticePeriod: data.noticePeriod || null,
      expectedSalary: data.expectedSalary || null,
      currentSalary: data.currentSalary || null,
      employmentTypes: uniqueStrings(data.employmentTypes),
      preferredLocations: uniqueStrings(data.preferredLocations),
      relocationReady: data.relocationReady,
      workAuthorization: data.workAuthorization || null,
      customAnswers: data.customAnswers,
    };

    const profile = await prisma.candidateProfile.upsert({
      where: { userId: user.id },
      create: { userId: user.id, ...values },
      update: values,
    });
    return Response.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}
