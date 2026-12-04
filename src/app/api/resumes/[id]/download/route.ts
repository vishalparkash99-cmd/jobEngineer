import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const resume = await prisma.masterResume.findFirst({ where: { id, userId: user.id } });
    if (!resume) return Response.json({ error: "Resume not found." }, { status: 404 });
    const filename = resume.filename.replace(/["\r\n]/g, "-");
    return new Response(new Uint8Array(resume.fileData), {
      headers: {
        "content-type": resume.mimeType,
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
