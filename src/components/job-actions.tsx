"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AlertTriangle, CheckCircle2, Download, ExternalLink, FileText, Loader2, Send, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";

type Doc = {
  id: string;
  type: string;
  format: string;
  version: number;
  title: string;
  createdAt: string | Date;
};

type Props = {
  jobId: string;
  jobTitle: string;
  jobCompany: string;
  applicationId: string | null;
  applicationStatus: string | null;
  applicationMode: string;
  hasResumeDoc: boolean;
  hasCoverDoc: boolean;
  documents: Doc[];
  emailDraft: { subject: string; body: string } | null;
  canEmail: boolean;
  hasUrl: boolean;
  isDemo: boolean;
};

export function JobActions(props: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [draft, setDraft] = useState(props.emailDraft);

  async function call(action: string, url: string, body?: unknown) {
    setBusy(action);
    setError(null);
    setNotice(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: body ? { "content-type": "application/json" } : undefined,
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Request failed.");
      setNotice(
        action === "match"
          ? "Match recomputed."
          : action === "documents"
            ? "Tailored documents generated."
            : data.queued
              ? "Application queued for the worker."
              : data.channel === "EMAIL"
                ? "Application emailed successfully."
                : "Application submitted through the browser workflow.",
      );
      router.refresh();
      return data;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Request failed.");
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    const data = await call("documents", `/api/jobs/${props.jobId}/documents`, { formats: ["PDF", "DOCX"], sync: true });
    if (data) {
      setWarnings(data.warnings ?? []);
      if (data.emailDraft) setDraft({ subject: data.emailDraft.subject, body: data.emailDraft.body });
    }
  }

  async function submit() {
    if (!props.applicationId) {
      setError("No application record yet. Generate documents first.");
      return;
    }
    const approved =
      props.applicationMode === "APPROVAL_REQUIRED"
        ? window.confirm(
            `Submit this application to ${props.jobCompany}?\n\nYou are approving the tailored documents as-is.`,
          )
        : true;
    if (!approved) return;
    await call("submit", `/api/applications/${props.applicationId}/submit`, { approved: true, sync: true });
  }

  const submitted = ["SUBMITTED", "EMAIL_SENT", "INTERVIEW"].includes(props.applicationStatus ?? "");
  const ready = props.hasResumeDoc && props.hasCoverDoc;

  return (
    <Card className="space-y-4 p-5">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Agent actions</h2>
        <Badge variant="outline" className="capitalize">
          {props.applicationMode.replace(/_/g, " ").toLowerCase()}
        </Badge>
      </div>

      <div className="grid gap-2">
        <Button variant="outline" size="sm" onClick={() => call("match", `/api/jobs/${props.jobId}/match`)} disabled={Boolean(busy)}>
          {busy === "match" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          Recompute match
        </Button>
        <Button size="sm" onClick={generate} disabled={Boolean(busy)}>
          {busy === "documents" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileText className="h-4 w-4" />}
          {ready ? "Regenerate tailored documents" : "Generate tailored documents"}
        </Button>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">
          <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-300">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> {notice}
        </div>
      )}
      {warnings.map((warning) => (
        <div key={warning} className="flex items-start gap-2 rounded-xl border border-amber-400/20 bg-amber-400/10 p-3 text-xs text-amber-300">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {warning}
        </div>
      ))}

      {props.documents.length > 0 && (
        <div className="space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Generated files</div>
          {props.documents.map((doc) => (
            <a
              key={doc.id}
              href={`/api/documents/${doc.id}/download`}
              className="flex items-center justify-between rounded-lg border border-border bg-white/[0.02] px-3 py-2 text-xs hover:bg-white/[0.05]"
            >
              <span className="flex items-center gap-2">
                <Download className="h-3.5 w-3.5 text-[#a99fff]" />
                {doc.type === "COVER_LETTER" ? "Cover letter" : "Resume"} · {doc.format} · v{doc.version}
              </span>
              <span className="text-muted-foreground">Download</span>
            </a>
          ))}
        </div>
      )}

      {draft && (
        <div className="space-y-2">
          <div className="text-[11px] uppercase tracking-wider text-muted-foreground">Email draft</div>
          <div className="rounded-lg border border-border bg-black/20 p-3">
            <div className="text-xs font-medium">{draft.subject}</div>
            <Textarea
              className="mt-2 min-h-[140px] border-0 bg-transparent p-0 text-[11px] leading-relaxed focus-visible:ring-0"
              value={draft.body}
              onChange={(event) => setDraft({ ...draft, body: event.target.value })}
            />
          </div>
        </div>
      )}

      {submitted ? (
        <div className="rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-300">
          This application is already {props.applicationStatus?.replace(/_/g, " ").toLowerCase()}.
        </div>
      ) : (
        <div className="space-y-2 border-t border-border pt-4">
          <Button className="w-full" onClick={submit} disabled={Boolean(busy) || !props.applicationId || !ready}>
            {busy === "submit" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {props.applicationMode === "AUTOMATIC" ? "Submit application" : "Approve & submit"}
          </Button>
          {!ready && (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Generate the tailored resume and cover letter before submitting.
            </p>
          )}
          {ready && !props.canEmail && !props.hasUrl && (
            <p className="text-[11px] leading-relaxed text-amber-300">
              No submission channel: connect Gmail with a recruiter email, or ensure the job has an application URL.
            </p>
          )}
          {props.isDemo && (
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              Demo job: submission uses the local Playwright test page, never an external site.
            </p>
          )}
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            The agent pauses for CAPTCHA, login walls, OTP or unfamiliar forms. It never bypasses access controls.
          </p>
        </div>
      )}

      <Button variant="ghost" size="sm" className="w-full text-muted-foreground" disabled>
        <ExternalLink className="h-3.5 w-3.5" /> Original posting is shown in the job detail
      </Button>
    </Card>
  );
}
