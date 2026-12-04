import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { runMatchingForUser } from "@/lib/matching/service";

export async function POST(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const job = await prisma.job.findUnique({ where: { id }, select: { id: true } });
    if (!job) return Response.json({ error: "Job not found." }, { status: 404 });
    await runMatchingForUser(user.id, { jobIds: [id] });
    const match = await prisma.jobMatch.findUnique({ where: { userId_jobId: { userId: user.id, jobId: id } } });
    return Response.json({ match });
  } catch (error) {
    return jsonError(error);
  }
}
