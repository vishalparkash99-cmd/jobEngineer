"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  Loader2,
  Sparkles,
  Trash2,
  UploadCloud,
  Wand2,
  XCircle,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/utils";

type Resume = {
  id: string;
  label: string;
  filename: string;
  size: number;
  isActive: boolean;
  createdAt: string;
  skillCount: number;
  role: string | null;
};

function sizeLabel(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ResumeManager({ resumes }: { resumes: Resume[] }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [label, setLabel] = useState("");
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ method: string; warning?: string | null; skills: number; role: string } | null>(null);

  function pick(selected: File | null | undefined) {
    if (!selected) return;
    setFile(selected);
    setLabel(selected.name.replace(/\.[^.]+$/, ""));
    setError(null);
  }

  async function upload() {
    if (!file) {
      setError("Choose a resume file first.");
      return;
    }
    setUploading(true);
    setError(null);
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", file);
      if (label.trim()) form.append("label", label.trim());
      const response = await fetch("/api/resumes", { method: "POST", body: form });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Upload failed.");
      setResult({
        method: data.method,
        warning: data.warning,
        skills: data.parsed?.skills?.length ?? 0,
        role: data.parsed?.currentDesignation || "Not detected",
      });
      setFile(null);
      setLabel("");
      if (inputRef.current) inputRef.current.value = "";
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  }

  async function act(id: string, action: "activate" | "apply" | "delete") {
    if (action === "delete" && !window.confirm("Delete this resume? This cannot be undone.")) return;
    setBusyId(id);
    setError(null);
    try {
      const response = await fetch(
        action === "delete" ? `/api/resumes/${id}` : `/api/resumes/${id}/${action}`,
        { method: action === "delete" ? "DELETE" : "POST" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Action failed.");
      if (action === "apply") setResult({ method: "profile", skills: 0, role: "Profile updated from resume" });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_1.3fr]">
      <Card className="p-5">
        <h2 className="text-sm font-semibold">Upload a master resume</h2>
        <p className="mt-1 text-xs text-muted-foreground">
          PDF, DOCX or TXT up to 8 MB. Text is extracted, then parsed with AI (or a deterministic fallback).
        </p>

        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            pick(event.dataTransfer.files?.[0]);
          }}
          className={`mt-4 flex w-full flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-10 text-center transition-colors ${
            dragging ? "border-primary/60 bg-primary/10" : "border-border bg-white/[0.02] hover:bg-white/[0.04]"
          }`}
        >
          <UploadCloud className="h-7 w-7 text-[#a99fff]" />
          <span className="mt-2 text-sm font-medium">{file ? file.name : "Drop your resume or click to browse"}</span>
          <span className="mt-1 text-[11px] text-muted-foreground">
            {file ? sizeLabel(file.size) : "Your file stays private to your account."}
          </span>
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          className="hidden"
          onChange={(event) => pick(event.target.files?.[0])}
        />

        <div className="mt-4 space-y-2">
          <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Label (e.g. Senior full-stack resume)" />
          <Button className="w-full" onClick={upload} disabled={uploading || !file}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
            {uploading ? "Extracting and parsing…" : "Upload & parse"}
          </Button>
        </div>

        {error && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-red-400/20 bg-red-400/10 p-3 text-xs text-red-300">
            <XCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </div>
        )}
        {result && (
          <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-400/20 bg-emerald-400/10 p-3 text-xs text-emerald-300">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            <div>
              Parsed via {result.method}. {result.skills > 0 ? `${result.skills} skills detected.` : ""} {result.role}
              {result.warning ? <div className="mt-1 text-amber-300">{result.warning}</div> : null}
            </div>
          </div>
        )}
      </Card>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold">Your resumes</h2>
          <Badge variant="outline">{resumes.length} stored</Badge>
        </div>
        {resumes.length === 0 ? (
          <Card className="p-8 text-center text-sm text-muted-foreground">
            No resumes yet. Upload one to enable profile extraction and tailored document generation.
          </Card>
        ) : (
          resumes.map((resume) => (
            <Card key={resume.id} className="p-4">
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-[#a99fff]">
                  <FileText className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate text-sm font-medium">{resume.label}</span>
                    {resume.isActive && <Badge variant="success">Active</Badge>}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {resume.filename} · {sizeLabel(resume.size)} · {formatDate(resume.createdAt)}
                  </div>
                  <div className="mt-1 text-[11px] text-muted-foreground">
                    {resume.role ? `${resume.role} · ` : ""}
                    {resume.skillCount} skills parsed
                  </div>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
                <a href={`/api/resumes/${resume.id}/download`}>
                  <Button variant="ghost" size="sm">
                    <Download className="h-3.5 w-3.5" /> Download
                  </Button>
                </a>
                <Button variant="ghost" size="sm" onClick={() => act(resume.id, "apply")} disabled={Boolean(busyId)}>
                  {busyId === resume.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wand2 className="h-3.5 w-3.5" />}
                  Apply to profile
                </Button>
                {!resume.isActive && (
                  <Button variant="ghost" size="sm" onClick={() => act(resume.id, "activate")} disabled={Boolean(busyId)}>
                    Make active
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-red-300 hover:text-red-200"
                  onClick={() => act(resume.id, "delete")}
                  disabled={Boolean(busyId)}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </Button>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
