import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const resume = await prisma.masterResume.findFirst({ where: { id, userId: user.id } });
    if (!resume) return Response.json({ error: "Resume not found." }, { status: 404 });
    await prisma.$transaction([
      prisma.masterResume.updateMany({ where: { userId: user.id }, data: { isActive: false } }),
      prisma.masterResume.update({ where: { id: resume.id }, data: { isActive: true } }),
    ]);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
