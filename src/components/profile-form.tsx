"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  BriefcaseBusiness,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Trash2,
  UserRound,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";

export type ProfileData = {
  fullName: string;
  email: string;
  phone: string;
  currentLocation: string;
  totalExperience: string;
  currentDesignation: string;
  summary: string;
  skills: string;
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  noticePeriod: string;
  expectedSalary: string;
  currentSalary: string;
  workAuthorization: string;
  relocationReady: boolean;
  preferredLocations: string;
  employmentTypes: string[];
  certifications: string;
  experience: { title: string; company: string; startDate: string; endDate: string; location: string; description: string }[];
  projects: { name: string; description: string; technologies: string; url: string }[];
  education: { degree: string; institution: string; field: string; year: string }[];
};

const EMPLOYMENT_TYPES = ["Full-time", "Part-time", "Contract", "Internship", "Freelance"];

function Section({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-[#a99fff]">{icon}</div>
        <div>
          <h2 className="text-sm font-semibold">{title}</h2>
          <p className="text-[11px] text-muted-foreground">{description}</p>
        </div>
      </div>
      {children}
    </Card>
  );
}

function Field({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label>{label}</Label>
      {children}
    </div>
  );
}

export function ProfileForm({ initial }: { initial: ProfileData }) {
  const router = useRouter();
  const [form, setForm] = useState<ProfileData>(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  function set<K extends keyof ProfileData>(key: K, value: ProfileData[K]) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function updateArrayItem<K extends "experience" | "projects" | "education">(
    key: K,
    index: number,
    field: string,
    value: string,
  ) {
    setForm((current) => {
      const items = [...current[key]];
      items[index] = { ...items[index], [field]: value };
      return { ...current, [key]: items };
    });
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const payload = {
        fullName: form.fullName,
        email: form.email,
        phone: form.phone || null,
        currentLocation: form.currentLocation || null,
        totalExperience: form.totalExperience === "" ? null : Number(form.totalExperience),
        currentDesignation: form.currentDesignation || null,
        summary: form.summary || null,
        skills: form.skills.split(",").map((item) => item.trim()).filter(Boolean),
        experience: form.experience,
        projects: form.projects.map((project) => ({
          ...project,
          technologies: project.technologies.split(",").map((item) => item.trim()).filter(Boolean),
        })),
        education: form.education,
        certifications: form.certifications.split(",").map((item) => item.trim()).filter(Boolean),
        linkedinUrl: form.linkedinUrl || null,
        githubUrl: form.githubUrl || null,
        portfolioUrl: form.portfolioUrl || null,
        noticePeriod: form.noticePeriod || null,
        expectedSalary: form.expectedSalary || null,
        currentSalary: form.currentSalary || null,
        employmentTypes: form.employmentTypes,
        preferredLocations: form.preferredLocations.split(",").map((item) => item.trim()).filter(Boolean),
        relocationReady: form.relocationReady,
        workAuthorization: form.workAuthorization || null,
        customAnswers: {},
      };
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save profile.");
      setMessage("Profile saved. New matches will use these details.");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save profile.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-5">
      <Section icon={<UserRound className="h-4 w-4" />} title="Identity" description="Facts used on every tailored document.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name">
            <Input value={form.fullName} onChange={(event) => set("fullName", event.target.value)} required />
          </Field>
          <Field label="Email">
            <Input type="email" value={form.email} onChange={(event) => set("email", event.target.value)} required />
          </Field>
          <Field label="Phone">
            <Input value={form.phone} onChange={(event) => set("phone", event.target.value)} placeholder="+91…" />
          </Field>
          <Field label="Current location">
            <Input
              value={form.currentLocation}
              onChange={(event) => set("currentLocation", event.target.value)}
              placeholder="Mohali, Punjab"
            />
          </Field>
          <Field label="Years of experience">
            <Input
              type="number"
              min={0}
              max={60}
              step="0.5"
              value={form.totalExperience}
              onChange={(event) => set("totalExperience", event.target.value)}
            />
          </Field>
          <Field label="Current designation">
            <Input
              value={form.currentDesignation}
              onChange={(event) => set("currentDesignation", event.target.value)}
              placeholder="Senior Full-Stack Engineer"
            />
          </Field>
          <Field label="Professional summary" className="sm:col-span-2">
            <Textarea
              value={form.summary}
              onChange={(event) => set("summary", event.target.value)}
              placeholder="2–4 sentences describing your experience and strengths. This is source material, not a template."
            />
          </Field>
          <Field label="Skills (comma separated)" className="sm:col-span-2">
            <Textarea
              value={form.skills}
              onChange={(event) => set("skills", event.target.value)}
              placeholder="React, TypeScript, Node.js, PostgreSQL, AWS…"
            />
          </Field>
        </div>
      </Section>

      <Section icon={<Sparkles className="h-4 w-4" />} title="Work experience" description="Add roles in reverse-chronological order.">
        <div className="space-y-3">
          {form.experience.map((item, index) => (
            <div key={index} className="rounded-xl border border-border bg-white/[0.02] p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Role {index + 1}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-300"
                  onClick={() => set("experience", form.experience.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title">
                  <Input value={item.title} onChange={(event) => updateArrayItem("experience", index, "title", event.target.value)} />
                </Field>
                <Field label="Company">
                  <Input value={item.company} onChange={(event) => updateArrayItem("experience", index, "company", event.target.value)} />
                </Field>
                <Field label="Start date">
                  <Input value={item.startDate} onChange={(event) => updateArrayItem("experience", index, "startDate", event.target.value)} placeholder="Jan 2022" />
                </Field>
                <Field label="End date">
                  <Input value={item.endDate} onChange={(event) => updateArrayItem("experience", index, "endDate", event.target.value)} placeholder="Present" />
                </Field>
                <Field label="Location">
                  <Input value={item.location} onChange={(event) => updateArrayItem("experience", index, "location", event.target.value)} />
                </Field>
                <Field label="Highlights" className="sm:col-span-2">
                  <Textarea
                    value={item.description}
                    onChange={(event) => updateArrayItem("experience", index, "description", event.target.value)}
                    placeholder="Impact, technologies, measurable outcomes…"
                  />
                </Field>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              set("experience", [
                ...form.experience,
                { title: "", company: "", startDate: "", endDate: "", location: "", description: "" },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" /> Add role
          </Button>
        </div>
      </Section>

      <Section icon={<BriefcaseBusiness className="h-4 w-4" />} title="Projects" description="Optional proof of relevant work.">
        <div className="space-y-3">
          {form.projects.map((item, index) => (
            <div key={index} className="rounded-xl border border-border bg-white/[0.02] p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Project {index + 1}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-300"
                  onClick={() => set("projects", form.projects.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Name">
                  <Input value={item.name} onChange={(event) => updateArrayItem("projects", index, "name", event.target.value)} />
                </Field>
                <Field label="URL">
                  <Input value={item.url} onChange={(event) => updateArrayItem("projects", index, "url", event.target.value)} />
                </Field>
                <Field label="Technologies (comma separated)" className="sm:col-span-2">
                  <Input
                    value={item.technologies}
                    onChange={(event) => updateArrayItem("projects", index, "technologies", event.target.value)}
                  />
                </Field>
                <Field label="Description" className="sm:col-span-2">
                  <Textarea
                    value={item.description}
                    onChange={(event) => updateArrayItem("projects", index, "description", event.target.value)}
                  />
                </Field>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => set("projects", [...form.projects, { name: "", description: "", technologies: "", url: "" }])}
          >
            <Plus className="h-3.5 w-3.5" /> Add project
          </Button>
        </div>
      </Section>

      <Section icon={<GraduationCap className="h-4 w-4" />} title="Education & certifications" description="Degrees and credentials used to verify eligibility.">
        <div className="space-y-3">
          {form.education.map((item, index) => (
            <div key={index} className="rounded-xl border border-border bg-white/[0.02] p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[11px] uppercase tracking-wider text-muted-foreground">Education {index + 1}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-red-300"
                  onClick={() => set("education", form.education.filter((_, i) => i !== index))}
                >
                  <Trash2 className="h-3.5 w-3.5" /> Remove
                </Button>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Degree">
                  <Input value={item.degree} onChange={(event) => updateArrayItem("education", index, "degree", event.target.value)} />
                </Field>
                <Field label="Institution">
                  <Input value={item.institution} onChange={(event) => updateArrayItem("education", index, "institution", event.target.value)} />
                </Field>
                <Field label="Field">
                  <Input value={item.field} onChange={(event) => updateArrayItem("education", index, "field", event.target.value)} />
                </Field>
                <Field label="Year">
                  <Input value={item.year} onChange={(event) => updateArrayItem("education", index, "year", event.target.value)} />
                </Field>
              </div>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => set("education", [...form.education, { degree: "", institution: "", field: "", year: "" }])}
          >
            <Plus className="h-3.5 w-3.5" /> Add education
          </Button>
          <Field label="Certifications (comma separated)">
            <Textarea value={form.certifications} onChange={(event) => set("certifications", event.target.value)} />
          </Field>
        </div>
      </Section>

      <Section icon={<Sparkles className="h-4 w-4" />} title="Job preferences" description="Used for location scoring and application defaults.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Preferred locations (comma separated)">
            <Input
              value={form.preferredLocations}
              onChange={(event) => set("preferredLocations", event.target.value)}
              placeholder="Mohali, Remote, Hybrid"
            />
          </Field>
          <Field label="Work authorization">
            <Input
              value={form.workAuthorization}
              onChange={(event) => set("workAuthorization", event.target.value)}
              placeholder="India — no sponsorship needed"
            />
          </Field>
          <Field label="Notice period">
            <Input value={form.noticePeriod} onChange={(event) => set("noticePeriod", event.target.value)} placeholder="30 days" />
          </Field>
          <Field label="Expected salary">
            <Input value={form.expectedSalary} onChange={(event) => set("expectedSalary", event.target.value)} placeholder="₹22–28 LPA" />
          </Field>
          <Field label="Current salary">
            <Input value={form.currentSalary} onChange={(event) => set("currentSalary", event.target.value)} />
          </Field>
          <Field label="Links">
            <div className="space-y-2">
              <Input value={form.linkedinUrl} onChange={(event) => set("linkedinUrl", event.target.value)} placeholder="LinkedIn URL" />
              <Input value={form.githubUrl} onChange={(event) => set("githubUrl", event.target.value)} placeholder="GitHub URL" />
              <Input value={form.portfolioUrl} onChange={(event) => set("portfolioUrl", event.target.value)} placeholder="Portfolio URL" />
            </div>
          </Field>
          <div className="sm:col-span-2">
            <Label>Employment types</Label>
            <div className="mt-2 flex flex-wrap gap-2">
              {EMPLOYMENT_TYPES.map((type) => {
                const active = form.employmentTypes.includes(type);
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() =>
                      set(
                        "employmentTypes",
                        active ? form.employmentTypes.filter((item) => item !== type) : [...form.employmentTypes, type],
                      )
                    }
                    className={`rounded-full border px-3 py-1.5 text-[11px] transition-colors ${
                      active ? "border-primary/40 bg-primary/15 text-white" : "border-border bg-white/[0.02] text-muted-foreground"
                    }`}
                  >
                    {type}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex items-center justify-between rounded-xl border border-border bg-white/[0.02] p-3 sm:col-span-2">
            <div>
              <div className="text-sm font-medium">Open to relocation</div>
              <div className="text-[11px] text-muted-foreground">Improves location scoring for on-site roles outside your city.</div>
            </div>
            <Switch checked={form.relocationReady} onCheckedChange={(value) => set("relocationReady", value)} label="Open to relocation" />
          </div>
        </div>
      </Section>

      <div className="sticky bottom-4 z-10 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-[#0c0e17]/95 p-3 shadow-2xl backdrop-blur">
        <Button type="submit" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Save profile
        </Button>
        {error && (
          <span className="inline-flex items-center gap-1.5 text-xs text-red-300">
            <XCircle className="h-3.5 w-3.5" /> {error}
          </span>
        )}
        {message && (
          <span className="inline-flex items-center gap-1.5 text-xs text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" /> {message}
          </span>
        )}
      </div>
    </form>
  );
}
