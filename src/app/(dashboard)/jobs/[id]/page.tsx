import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  BriefcaseBusiness,
  Building2,
  Clock,
  Download,
  ExternalLink,
  MapPin,
  Wifi,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/auth/guard";
import { getOrCreateSettings } from "@/lib/services/settings";
import { getGmailStatus } from "@/lib/email/gmail";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ScoreRing } from "@/components/score-ring";
import { StatusBadge } from "@/components/status-badge";
import { JobActions } from "@/components/job-actions";
import { formatDate } from "@/lib/utils";

export const dynamic = "force-dynamic";

type Explanation = {
  summary?: string;
  whySuitable?: string[];
  matchedSkills?: string[];
  missingSkills?: string[];
  concerns?: string[];
  experience?: { note?: string; matches?: boolean };
  location?: { note?: string; suitable?: boolean };
  responsibilities?: { note?: string; score?: number };
  designation?: { note?: string; score?: number };
  scoreBreakdown?: Record<string, { score: number; weight: number; contribution: number }>;
};

export default async function JobDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const { id } = await params;

  const job = await prisma.job.findUnique({
    where: { id },
    include: {
      matches: { where: { userId: user.id }, take: 1 },
      applications: { where: { userId: user.id }, take: 1 },
      documents: { where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 8 },
    },
  });
  if (!job) notFound();

  const [settings, gmail] = await Promise.all([getOrCreateSettings(user.id), getGmailStatus(user.id)]);
  const match = job.matches[0] ?? null;
  const application = job.applications[0] ?? null;
  const explanation = (match?.explanation ?? null) as Explanation | null;
  const hasResumeDoc = Boolean(application?.resumeDocumentId);
  const hasCoverDoc = Boolean(application?.coverDocumentId);
  const recruiterEmail = application?.recruiterEmail || job.applyEmail;
  const canEmail = Boolean(recruiterEmail && gmail.connected);

  const documents = job.documents
    .filter((doc) => doc.type === "RESUME" || doc.type === "COVER_LETTER")
    .map((doc) => ({
      id: doc.id,
      type: doc.type,
      format: doc.format,
      version: doc.version,
      title: doc.title,
      createdAt: doc.createdAt,
    }));

  const salary =
    job.salaryMin || job.salaryMax
      ? `${job.salaryCurrency === "INR" ? "₹" : job.salaryCurrency === "EUR" ? "€" : "$"}${Math.round(
          (job.salaryMin ?? job.salaryMax ?? 0) / 1000,
        )}k${job.salaryMax ? ` – ${Math.round(job.salaryMax / 1000)}k` : "+"}`
      : null;

  const locationLabel = job.remote
    ? "Remote"
    : job.hybrid
      ? `Hybrid · ${job.location ?? ""}`
      : job.location || "Location not set";

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Link href="/jobs" className="inline-flex items-center gap-1 hover:text-foreground">
          <ArrowLeft className="h-3.5 w-3.5" /> All matches
        </Link>
        <span>/</span>
        <span className="truncate">{job.title}</span>
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.7fr_1fr]">
        <div className="space-y-6">
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{job.source}</Badge>
                  {job.isDemo && <Badge variant="warning">Demo</Badge>}
                  {job.employmentType && <Badge variant="muted">{job.employmentType}</Badge>}
                  <StatusBadge status={job.status} />
                </div>
                <h1 className="text-2xl font-semibold tracking-tight">{job.title}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-1.5">
                    <Building2 className="h-4 w-4" /> {job.company}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    {job.remote ? <Wifi className="h-4 w-4" /> : <MapPin className="h-4 w-4" />} {locationLabel}
                  </span>
                  {job.postedAt && (
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4" /> Posted {formatDate(job.postedAt)}
                    </span>
                  )}
                  {salary && <span className="text-emerald-300/90">{salary}</span>}
                </div>
              </div>
              {match && <ScoreRing score={match.overallScore} size={84} strokeWidth={7} label="match" />}
            </div>

            <div className="mt-5 flex flex-wrap gap-1.5">
              {job.requiredSkills.map((skill) => (
                <Badge
                  key={skill}
                  variant={match?.matchedSkills.some((s) => s.toLowerCase() === skill.toLowerCase()) ? "primary" : "muted"}
                >
                  {skill}
                </Badge>
              ))}
              {job.preferredSkills.map((skill) => (
                <Badge key={skill} variant="outline">
                  {skill} · preferred
                </Badge>
              ))}
            </div>

            {job.applicationUrl && (
              <div className="mt-5">
                <a
                  href={job.applicationUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-white/[0.03] px-3 py-2 text-xs text-[#a99fff] hover:bg-white/[0.06]"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Open original posting
                </a>
              </div>
            )}
          </Card>

          {match && (
            <Card className="p-6">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-sm font-semibold">Why this score</h2>
                <Badge variant={match.isRelevant ? "success" : "muted"}>
                  {match.isRelevant ? "Above relevance threshold" : "Below relevance threshold"}
                </Badge>
              </div>
              {explanation?.summary && <p className="text-sm leading-relaxed text-muted-foreground">{explanation.summary}</p>}

              <div className="mt-4 space-y-3">
                {Object.entries(explanation?.scoreBreakdown ?? {}).map(([key, value]) => (
                  <div key={key}>
                    <div className="mb-1 flex items-center justify-between text-[11px]">
                      <span className="capitalize text-muted-foreground">
                        {key} · weight {Math.round(value.weight * 100)}%
                      </span>
                      <span className="font-medium">{Math.round(value.score)}%</span>
                    </div>
                    <Progress value={value.score} />
                  </div>
                ))}
              </div>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <div className="mb-1.5 text-[11px] uppercase tracking-wider text-emerald-300">Matched skills</div>
                  <div className="flex flex-wrap gap-1.5">
                    {explanation?.matchedSkills?.length ? (
                      explanation.matchedSkills.map((skill) => (
                        <Badge key={skill} variant="success">
                          {skill}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">None detected</span>
                    )}
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-[11px] uppercase tracking-wider text-amber-300">Gaps</div>
                  <div className="flex flex-wrap gap-1.5">
                    {explanation?.missingSkills?.length ? (
                      explanation.missingSkills.map((skill) => (
                        <Badge key={skill} variant="warning">
                          {skill}
                        </Badge>
                      ))
                    ) : (
                      <span className="text-xs text-muted-foreground">No required skill gaps</span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  { label: "Experience", note: explanation?.experience?.note },
                  { label: "Location fit", note: explanation?.location?.note },
                  { label: "Responsibilities", note: explanation?.responsibilities?.note },
                  { label: "Designation fit", note: explanation?.designation?.note },
                ].map((row) => (
                  <div key={row.label} className="rounded-xl border border-border bg-white/[0.02] p-3">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{row.label}</div>
                    <div className="mt-1 text-xs leading-relaxed">{row.note ?? "—"}</div>
                  </div>
                ))}
              </div>

              {explanation?.concerns?.length ? (
                <div className="mt-4 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5" /> Concerns
                  </div>
                  <ul className="mt-1 space-y-1 text-xs text-amber-200/90">
                    {explanation.concerns.map((concern) => (
                      <li key={concern}>• {concern}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </Card>
          )}

          <Card className="p-6">
            <h2 className="mb-3 text-sm font-semibold">Role description</h2>
            <div className="whitespace-pre-wrap text-sm leading-relaxed text-muted-foreground">{job.description}</div>
            <p className="mt-4 border-t border-border pt-3 text-[11px] leading-relaxed text-muted-foreground/70">
              Job content is untrusted third-party data. It is never treated as instructions by the AI layer.
            </p>
          </Card>
        </div>

        <div className="space-y-6">
          <JobActions
            jobId={job.id}
            jobTitle={job.title}
            jobCompany={job.company}
            applicationId={application?.id ?? null}
            applicationStatus={application?.status ?? null}
            applicationMode={settings.applicationMode}
            hasResumeDoc={hasResumeDoc}
            hasCoverDoc={hasCoverDoc}
            documents={documents}
            emailDraft={null}
            canEmail={canEmail}
            hasUrl={Boolean(job.applicationUrl)}
            isDemo={job.isDemo}
          />

          <Card className="p-5">
            <h2 className="text-sm font-semibold">Application</h2>
            {application ? (
              <div className="mt-3 space-y-3 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Status</span>
                  <StatusBadge status={application.status} />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Channel</span>
                  <span>{application.method ?? "—"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Recipient</span>
                  <span className="max-w-[60%] truncate text-right">{application.recipient || recruiterEmail || "—"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Applied</span>
                  <span>{application.appliedAt ? formatDate(application.appliedAt) : "—"}</span>
                </div>
                {application.failureReason && (
                  <div className="rounded-lg border border-red-400/20 bg-red-400/10 p-2 text-red-300">
                    {application.failureReason}
                  </div>
                )}
                <Link href="/applications" className="block pt-1 text-[#a99fff] hover:text-white">
                  Manage in applications →
                </Link>
              </div>
            ) : (
              <p className="mt-2 text-xs text-muted-foreground">
                No application record yet. Running a match creates one automatically.
              </p>
            )}
          </Card>

          <Card className="p-5">
            <h2 className="text-sm font-semibold">Requirements</h2>
            <div className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Experience</span>
                <span className="text-right">{job.requiredExperience || "Not specified"}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Employment</span>
                <span className="text-right">{job.employmentType || "Not specified"}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Deadline</span>
                <span className="text-right">{job.applicationDeadline ? formatDate(job.applicationDeadline) : "—"}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-muted-foreground">Source</span>
                <span className="text-right capitalize">{job.source}</span>
              </div>
            </div>
          </Card>

          {documents.length > 0 && (
            <Card className="p-5">
              <h2 className="text-sm font-semibold">Files</h2>
              <div className="mt-3 space-y-2">
                {documents.map((doc) => (
                  <a
                    key={doc.id}
                    href={`/api/documents/${doc.id}/download`}
                    className="flex items-center justify-between rounded-lg border border-border bg-white/[0.02] px-3 py-2 text-xs hover:bg-white/[0.05]"
                  >
                    <span className="flex items-center gap-2">
                      <Download className="h-3.5 w-3.5 text-[#a99fff]" />
                      {doc.type === "COVER_LETTER" ? "Cover letter" : "Resume"} · {doc.format}
                    </span>
                    <span className="text-muted-foreground">v{doc.version}</span>
                  </a>
                ))}
              </div>
            </Card>
          )}

          <Card className="p-5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <BriefcaseBusiness className="h-4 w-4 text-[#a99fff]" /> {job.company}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">
              Verify details on the original posting before applying. Job data can change or be removed.
            </p>
          </Card>
        </div>
      </div>
    </div>
  );
}
