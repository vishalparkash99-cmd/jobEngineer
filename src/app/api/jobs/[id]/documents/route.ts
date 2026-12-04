import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { documentRequestSchema } from "@/lib/validation";
import { generateDocumentsForJob } from "@/lib/documents/generate";
import { finalizeDocumentsForJob } from "@/lib/applications/finalize";
import { enqueueDocumentGeneration } from "@/lib/queue/queues";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(request: Request, ctx: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireApiUser();
    const { id } = await ctx.params;
    const job = await prisma.job.findUnique({ where: { id }, select: { id: true } });
    if (!job) return Response.json({ error: "Job not found." }, { status: 404 });

    const body = await request.json().catch(() => ({}));
    const parsed = documentRequestSchema.safeParse(body);
    if (!parsed.success) return Response.json({ error: "Invalid document options." }, { status: 400 });

    if (parsed.data.sync === false) {
      const queued = await enqueueDocumentGeneration(user.id, id);
      return Response.json({ queued: true, jobId: queued?.id });
    }

    const bundle = await generateDocumentsForJob({
      userId: user.id,
      jobId: id,
      formats: parsed.data.formats,
      includeEmailDraft: true,
    });
    const finalize = await finalizeDocumentsForJob(user.id, id);

    const pick = (doc: (typeof bundle.resume)[number]) => ({
      id: doc.id,
      type: doc.type,
      format: doc.format,
      version: doc.version,
      title: doc.title,
      content: doc.content,
      metadata: doc.metadata,
      createdAt: doc.createdAt,
    });

    return Response.json({
      resume: bundle.resume.map(pick),
      coverLetter: bundle.coverLetter.map(pick),
      emailDraft: bundle.emailDraft,
      resumeMethod: bundle.resumeMethod,
      coverLetterMethod: bundle.coverLetterMethod,
      warnings: bundle.warnings,
      finalize,
    });
  } catch (error) {
    return jsonError(error);
  }
}
