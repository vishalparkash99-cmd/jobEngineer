import { prisma } from "@/lib/db";
import { requireApiUser, jsonError } from "@/lib/auth/guard";
import {
  MAX_RESUME_BYTES,
  extractResumeText,
  parseResumeWithAi,
  resumeKind,
} from "@/lib/documents/parse";
import { logActivity } from "@/lib/activity";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET() {
  try {
    const user = await requireApiUser();
    const resumes = await prisma.masterResume.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        label: true,
        filename: true,
        mimeType: true,
        size: true,
        isActive: true,
        createdAt: true,
        parsedData: true,
      },
    });
    return Response.json({ resumes });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireApiUser();
    const limit = rateLimit(`resume-upload:${user.id}:${clientKey(request)}`, 10, 10 * 60_000);
    if (!limit.ok) return Response.json({ error: "Too many uploads. Try again shortly." }, { status: 429 });

    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!file || typeof file === "string") {
      return Response.json({ error: "Attach a resume file." }, { status: 400 });
    }
    if (file.size > MAX_RESUME_BYTES) {
      return Response.json({ error: "Resume must be under 8 MB." }, { status: 413 });
    }
    const kind = resumeKind(file.type, file.name);
    if (!kind) {
      return Response.json({ error: "Upload a PDF, DOCX or TXT resume." }, { status: 415 });
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const text = await extractResumeText(buffer, file.type, file.name);
    if (text.trim().length < 40) {
      return Response.json(
        { error: "Could not read enough text from this file. Is it a scanned/image-only PDF?" },
        { status: 422 },
      );
    }

    const { parsed, method, warning } = await parseResumeWithAi(user.id, text);
    const activate = form?.get("activate") !== "false";
    const existing = await prisma.masterResume.count({ where: { userId: user.id } });
    const shouldActivate = activate || existing === 0;

    const resume = await prisma.$transaction(async (tx) => {
      if (shouldActivate) {
        await tx.masterResume.updateMany({ where: { userId: user.id }, data: { isActive: false } });
      }
      return tx.masterResume.create({
        data: {
          userId: user.id,
          label: (form?.get("label") as string)?.slice(0, 120) || file.name.replace(/\.[^.]+$/, ""),
          filename: file.name.slice(0, 200),
          mimeType: file.type || "application/octet-stream",
          size: file.size,
          fileData: buffer,
          extractedText: text.slice(0, 120000),
          parsedData: parsed,
          isActive: shouldActivate,
        },
        select: { id: true, label: true, filename: true, size: true, isActive: true, createdAt: true },
      });
    });

    await logActivity({
      userId: user.id,
      type: "resume.uploaded",
      level: "success",
      message: `Uploaded resume "${resume.label}" (${method} extraction)`,
      meta: { resumeId: resume.id, method, warning: warning ?? null },
    });

    return Response.json({ resume, parsed, method, warning });
  } catch (error) {
    return jsonError(error);
  }
}
