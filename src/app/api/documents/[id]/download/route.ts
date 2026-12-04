import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";

export async function GET(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const doc = await prisma.generatedDocument.findFirst({ where: { id, userId: user.id } });
    if (!doc) return Response.json({ error: "Document not found." }, { status: 404 });
    if (!doc.fileData) {
      return new Response(doc.content, {
        headers: {
          "content-type": "text/plain; charset=utf-8",
          "content-disposition": `attachment; filename="document.txt"`,
        },
      });
    }
    const meta = doc.metadata as { fileName?: string } | null;
    const fallback = `${doc.type.toLowerCase().replace(/_/g, "-")}-${doc.version}.${doc.format.toLowerCase()}`;
    const filename = (meta?.fileName || fallback).replace(/["\r\n]/g, "-");
    const mime =
      doc.format === "PDF"
        ? "application/pdf"
        : doc.format === "DOCX"
          ? "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          : "text/plain; charset=utf-8";
    return new Response(new Uint8Array(doc.fileData), {
      headers: {
        "content-type": mime,
        "content-disposition": `attachment; filename="${filename}"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (error) {
    return jsonError(error);
  }
}
