import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";

export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const resume = await prisma.masterResume.findFirst({ where: { id, userId: user.id } });
    if (!resume) return Response.json({ error: "Resume not found." }, { status: 404 });
    await prisma.masterResume.delete({ where: { id: resume.id } });
    if (resume.isActive) {
      const next = await prisma.masterResume.findFirst({
        where: { userId: user.id },
        orderBy: { createdAt: "desc" },
      });
      if (next) {
        await prisma.masterResume.update({ where: { id: next.id }, data: { isActive: true } });
      }
    }
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
