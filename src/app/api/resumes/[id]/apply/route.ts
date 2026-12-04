import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { parsedResumeSchema } from "@/lib/documents/schemas";
import { normalizeSkillList } from "@/lib/discovery/skills";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const resume = await prisma.masterResume.findFirst({ where: { id, userId: user.id } });
    if (!resume) return Response.json({ error: "Resume not found." }, { status: 404 });

    const parsed = parsedResumeSchema.safeParse(resume.parsedData);
    if (!parsed.success) {
      return Response.json({ error: "This resume has no parsed data. Re-upload it." }, { status: 422 });
    }
    const data = parsed.data;
    const current = await prisma.candidateProfile.findUnique({ where: { userId: user.id } });
    if (!current) return Response.json({ error: "Profile not found." }, { status: 404 });
    const currentCertifications = Array.isArray(current.certifications)
      ? current.certifications.filter((item): item is string => typeof item === "string")
      : [];

    const merged = {
      fullName: data.fullName || current.fullName,
      email: data.email || current.email,
      phone: data.phone || current.phone,
      currentLocation: data.currentLocation || current.currentLocation,
      totalExperience: data.totalExperience ?? current.totalExperience,
      currentDesignation: data.currentDesignation || current.currentDesignation,
      summary: data.summary || current.summary,
      skills: normalizeSkillList([...current.skills, ...data.skills]),
      experience: data.experience.length ? data.experience : current.experience,
      projects: data.projects.length ? data.projects : current.projects,
      education: data.education.length ? data.education : current.education,
      certifications: data.certifications.length
        ? Array.from(new Set([...currentCertifications, ...data.certifications]))
        : currentCertifications,
      linkedinUrl: data.linkedinUrl || current.linkedinUrl,
      githubUrl: data.githubUrl || current.githubUrl,
    };

    const profile = await prisma.candidateProfile.update({
      where: { userId: user.id },
      data: {
        ...merged,
        experience: merged.experience as object,
        projects: merged.projects as object,
        education: merged.education as object,
      },
    });

    return Response.json({ profile });
  } catch (error) {
    return jsonError(error);
  }
}
