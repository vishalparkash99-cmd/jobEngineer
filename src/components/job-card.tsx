import Link from "next/link";
import { ArrowUpRight, Building2, Clock, MapPin, Wifi } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { ScoreRing } from "@/components/score-ring";
import { StatusBadge } from "@/components/status-badge";
import { formatDate } from "@/lib/utils";

type JobLike = {
  id: string;
  title: string;
  company: string;
  location: string | null;
  remote: boolean;
  hybrid: boolean;
  employmentType: string | null;
  requiredExperience?: string | null;
  requiredSkills: string[];
  salaryMin: number | null;
  salaryMax: number | null;
  salaryCurrency: string | null;
  postedAt: Date | null;
  isDemo: boolean;
  status?: string;
  source?: string;
};

type MatchLike = {
  overallScore: number;
  technicalScore: number;
  isRelevant: boolean;
  matchedSkills: string[];
  missingSkills: string[];
  explanation?: unknown;
} | null;

function salary(job: JobLike) {
  if (!job.salaryMin && !job.salaryMax) return null;
  const currency = job.salaryCurrency === "INR" ? "₹" : job.salaryCurrency === "EUR" ? "€" : "$";
  const fmt = (value: number) =>
    job.salaryCurrency === "INR" ? `${(value / 100000).toFixed(1)}L` : `${Math.round(value / 1000)}k`;
  if (job.salaryMin && job.salaryMax) return `${currency}${fmt(job.salaryMin)} – ${fmt(job.salaryMax)}`;
  return `${currency}${fmt((job.salaryMin ?? job.salaryMax) as number)}+`;
}

export function JobCard({ job, match, applicationStatus }: { job: JobLike; match: MatchLike; applicationStatus?: string | null }) {
  const locationLabel = job.remote ? "Remote" : job.hybrid ? `Hybrid · ${job.location ?? ""}` : job.location || "Location not set";
  return (
    <Card className="card-hover group relative overflow-hidden p-5">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <StatusBadge status={job.status ?? "ACTIVE"} />
            {job.isDemo && <Badge variant="warning">Demo</Badge>}
            {applicationStatus && <StatusBadge status={applicationStatus} />}
          </div>
          <Link href={`/jobs/${job.id}`} className="block">
            <h3 className="truncate pr-6 text-[15px] font-semibold tracking-tight transition-colors group-hover:text-primary">
              {job.title}
            </h3>
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Building2 className="h-3.5 w-3.5" /> {job.company}
            </span>
            <span className="inline-flex items-center gap-1">
              {job.remote ? <Wifi className="h-3.5 w-3.5" /> : <MapPin className="h-3.5 w-3.5" />} {locationLabel}
            </span>
            {job.postedAt && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" /> {formatDate(job.postedAt)}
              </span>
            )}
          </div>
        </div>
        {match ? (
          <ScoreRing score={match.overallScore} label="match" />
        ) : (
          <div className="flex h-16 w-16 items-center justify-center rounded-full border border-dashed border-border text-[10px] uppercase tracking-wide text-muted-foreground">
            New
          </div>
        )}
      </div>

      <div className="mt-4 flex flex-wrap gap-1.5">
        {job.requiredSkills.slice(0, 7).map((skill) => (
          <Badge key={skill} variant={match?.matchedSkills.some((s) => s.toLowerCase() === skill.toLowerCase()) ? "primary" : "muted"}>
            {skill}
          </Badge>
        ))}
        {job.requiredSkills.length > 7 && <Badge variant="muted">+{job.requiredSkills.length - 7}</Badge>}
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-xs text-muted-foreground">
        <div className="flex flex-wrap items-center gap-3">
          {job.source && <span className="capitalize">{job.source.replace(/[_-]/g, " ")}</span>}
          {job.requiredExperience && <span>{job.requiredExperience}</span>}
          {job.employmentType && <span>{job.employmentType}</span>}
          {salary(job) && <span className="text-emerald-600 dark:text-emerald-300/90">{salary(job)}</span>}
          {match && <span>Tech {Math.round(match.technicalScore)}%</span>}
        </div>
        <Link href={`/jobs/${job.id}`} className="inline-flex items-center gap-1 text-primary hover:opacity-80">
          Review <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>
    </Card>
  );
}
