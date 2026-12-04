import { requireUser } from "@/lib/auth/guard";
import { getOrCreateProfile } from "@/lib/services/settings";
import { PageHeader } from "@/components/ui-blocks";
import { ProfileForm, type ProfileData } from "@/components/profile-form";

export const dynamic = "force-dynamic";

type Experience = { title?: string; company?: string; startDate?: string; endDate?: string; location?: string; description?: string };
type Project = { name?: string; description?: string; technologies?: string[]; url?: string };
type Education = { degree?: string; institution?: string; field?: string; year?: string };

export default async function PreferencesPage() {
  const user = await requireUser();
  const profile = await getOrCreateProfile(user.id);

  const experience = (Array.isArray(profile.experience) ? profile.experience : []) as Experience[];
  const projects = (Array.isArray(profile.projects) ? profile.projects : []) as Project[];
  const education = (Array.isArray(profile.education) ? profile.education : []) as Education[];
  const certifications = (Array.isArray(profile.certifications) ? profile.certifications : []) as string[];

  const initial: ProfileData = {
    fullName: profile.fullName,
    email: profile.email,
    phone: profile.phone ?? "",
    currentLocation: profile.currentLocation ?? "",
    totalExperience: profile.totalExperience === null ? "" : String(profile.totalExperience),
    currentDesignation: profile.currentDesignation ?? "",
    summary: profile.summary ?? "",
    skills: profile.skills.join(", "),
    linkedinUrl: profile.linkedinUrl ?? "",
    githubUrl: profile.githubUrl ?? "",
    portfolioUrl: profile.portfolioUrl ?? "",
    noticePeriod: profile.noticePeriod ?? "",
    expectedSalary: profile.expectedSalary ?? "",
    currentSalary: profile.currentSalary ?? "",
    workAuthorization: profile.workAuthorization ?? "",
    relocationReady: profile.relocationReady,
    preferredLocations: profile.preferredLocations.join(", "),
    employmentTypes: profile.employmentTypes,
    certifications: certifications.join(", "),
    experience: experience.map((item) => ({
      title: item.title ?? "",
      company: item.company ?? "",
      startDate: item.startDate ?? "",
      endDate: item.endDate ?? "",
      location: item.location ?? "",
      description: item.description ?? "",
    })),
    projects: projects.map((item) => ({
      name: item.name ?? "",
      description: item.description ?? "",
      technologies: Array.isArray(item.technologies) ? item.technologies.join(", ") : String(item.technologies ?? ""),
      url: item.url ?? "",
    })),
    education: education.map((item) => ({
      degree: item.degree ?? "",
      institution: item.institution ?? "",
      field: item.field ?? "",
      year: item.year ?? "",
    })),
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Settings"
        title="Job preferences"
        description="This profile is the single source of truth for matching and tailored documents. Edit every fact."
      />
      <ProfileForm initial={initial} />
    </div>
  );
}
