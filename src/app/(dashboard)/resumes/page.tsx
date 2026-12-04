import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/guard";
import { PageHeader } from "@/components/ui-blocks";
import { Card } from "@/components/ui/card";
import { ResumeManager } from "@/components/resume-manager";

export const dynamic = "force-dynamic";

type ParsedResume = {
  skills?: string[];
  currentDesignation?: string | null;
};

export default async function ResumesPage() {
  const user = await requireUser();
  const resumes = await prisma.masterResume.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      label: true,
      filename: true,
      size: true,
      isActive: true,
      createdAt: true,
      parsedData: true,
    },
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Candidate data"
        title="Resume manager"
        description="Upload a master resume, extract structured facts, and keep one version active as the source of truth."
      />

      <ResumeManager
        resumes={resumes.map((resume) => {
          const parsed = (resume.parsedData ?? {}) as ParsedResume;
          return {
            id: resume.id,
            label: resume.label,
            filename: resume.filename,
            size: resume.size,
            isActive: resume.isActive,
            createdAt: resume.createdAt.toISOString(),
            skillCount: parsed.skills?.length ?? 0,
            role: parsed.currentDesignation ?? null,
          };
        })}
      />

      <Card className="p-5">
        <h2 className="text-sm font-semibold">How resumes are used</h2>
        <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-muted-foreground">
          <li>• The active resume seeds your profile; you can review and edit every field afterwards.</li>
          <li>• Tailored resumes only rephrase and reorder verified facts — they never invent employers, dates or skills.</li>
          <li>• Files are stored privately per user and served only through authenticated download routes.</li>
          <li>• If AI parsing fails, a deterministic parser extracts what it can and flags the result for review.</li>
        </ul>
      </Card>
    </div>
  );
}
