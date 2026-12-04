"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  CalendarClock,
  ChevronDown,
  Download,
  Loader2,
  Mail,
  Save,
  Send,
  ExternalLink,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { StatusBadge } from "@/components/status-badge";
import { formatDate } from "@/lib/utils";
import Link from "next/link";

const STATUS_OPTIONS = [
  "DISCOVERED",
  "MATCHED",
  "DOCUMENTS_GENERATED",
  "PENDING_SUBMISSION",
  "SUBMITTED",
  "EMAIL_SENT",
  "INTERVIEW",
  "REJECTED",
  "WITHDRAWN",
  "FAILED",
];

type Props = {
  application: {
    id: string;
    jobId: string;
    status: string;
    method: string | null;
    recipient: string | null;
    recruiterEmail: string | null;
    appliedAt: Date | string | null;
    followUpAt: Date | string | null;
    notes: string | null;
    failureReason: string | null;
    confirmation: string | null;
  };
  job: {
    title: string;
    company: string;
    applicationUrl: string | null;
    applyEmail: string | null;
  };
  documents: { id: string; type: string; format: string; version: number }[];
  score: number | null;
  applicationMode: string;
  canSubmit: boolean;
};

export function ApplicationRow({ application, job, documents, score, applicationMode, canSubmit }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState(application.status);
  const [recruiterEmail, setRecruiterEmail] = useState(application.recruiterEmail ?? "");
  const [notes, setNotes] = useState(application.notes ?? "");
  const [followUpAt, setFollowUpAt] = useState(
    application.followUpAt ? new Date(application.followUpAt).toISOString().slice(0, 10) : "",
  );
  const [busy, setBusy] = useState<"save" | "submit" | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setBusy("save");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/applications/${application.id}/status`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          status,
          notes: notes || undefined,
          recruiterEmail: recruiterEmail || null,
          followUpAt: followUpAt ? new Date(`${followUpAt}T09:00:00`).toISOString() : null,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not update application.");
      setMessage("Application updated.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update application.");
    } finally {
      setBusy(null);
    }
  }

  async function submit() {
    if (!window.confirm("Approve and submit this application now?")) return;
    setBusy("submit");
    setError(null);
    setMessage(null);
    try {
      const response = await fetch(`/api/applications/${application.id}/submit`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approved: true, sync: true }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Submission failed.");
      if (data.queued) {
        setMessage("Queued for submission.");
      } else {
        setMessage(data.channel === "EMAIL" ? "Emailed successfully." : "Submitted through the browser workflow.");
        setStatus(data.channel === "EMAIL" ? "EMAIL_SENT" : "SUBMITTED");
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed.");
    } finally {
      setBusy(null);
    }
  }

  const recipient = application.recruiterEmail || job.applyEmail;

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={application.status} />
            {application.method && <Badge variant="outline">{application.method}</Badge>}
            {score !== null && <Badge variant="primary">{Math.round(score)}% match</Badge>}
            {application.failureReason && <Badge variant="danger">Needs attention</Badge>}
          </div>
          <Link href={`/jobs/${application.jobId}`} className="mt-2 block truncate text-sm font-semibold hover:text-[#a99fff]">
            {job.title}
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span>{job.company}</span>
            {application.appliedAt && <span>Applied {formatDate(application.appliedAt)}</span>}
            {recipient && (
              <span className="inline-flex items-center gap-1">
                <Mail className="h-3 w-3" /> {recipient}
              </span>
            )}
          </div>
          {application.failureReason && (
            <div className="mt-2 rounded-lg border border-red-400/20 bg-red-400/10 px-2.5 py-1.5 text-[11px] text-red-300">
              {application.failureReason}
            </div>
          )}
          {message && <div className="mt-2 text-[11px] text-emerald-300">{message}</div>}
          {error && <div className="mt-2 text-[11px] text-red-300">{error}</div>}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canSubmit && (
            <Button size="sm" onClick={submit} disabled={Boolean(busy)}>
              {busy === "submit" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Approve & submit
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => setOpen((value) => !value)}>
            Manage <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} />
          </Button>
        </div>
      </div>

      {documents.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-border px-5 py-3">
          {documents.map((doc) => (
            <a
              key={doc.id}
              href={`/api/documents/${doc.id}/download`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
            >
              <Download className="h-3 w-3" />
              {doc.type === "COVER_LETTER" ? "Cover" : "Resume"} {doc.format}
            </a>
          ))}
          {job.applicationUrl && (
            <a
              href={job.applicationUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-white/[0.02] px-2.5 py-1.5 text-[11px] text-muted-foreground hover:bg-white/[0.05] hover:text-foreground"
            >
              <ExternalLink className="h-3 w-3" /> Original posting
            </a>
          )}
        </div>
      )}

      {open && (
        <div className="grid gap-4 border-t border-border bg-black/20 p-5 md:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor={`status-${application.id}`}>Status</Label>
            <select
              id={`status-${application.id}`}
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className="h-10 w-full rounded-xl border border-border bg-input px-3 text-sm focus:border-primary/60 focus:outline-none"
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {option.replace(/_/g, " ").toLowerCase()}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`followup-${application.id}`}>Follow up on</Label>
            <div className="relative">
              <CalendarClock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id={`followup-${application.id}`}
                type="date"
                value={followUpAt}
                onChange={(event) => setFollowUpAt(event.target.value)}
                className="pl-9"
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor={`recruiter-${application.id}`}>Recruiter email</Label>
            <Input
              id={`recruiter-${application.id}`}
              type="email"
              value={recruiterEmail}
              onChange={(event) => setRecruiterEmail(event.target.value)}
              placeholder={job.applyEmail || "recruiter@company.com"}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor={`notes-${application.id}`}>Notes</Label>
            <Textarea
              id={`notes-${application.id}`}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Recruiter call, interview prep, follow-up context…"
            />
          </div>
          <div className="flex items-end gap-2 md:col-span-2">
            <Button size="sm" onClick={save} disabled={Boolean(busy)}>
              {busy === "save" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save changes
            </Button>
            <Badge variant="outline">{applicationMode.replace(/_/g, " ").toLowerCase()}</Badge>
            {application.confirmation && (
              <span className="text-[11px] text-muted-foreground">Confirmation: {application.confirmation}</span>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
