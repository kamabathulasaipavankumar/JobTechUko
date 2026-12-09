import type { AtsTarget, EditTarget, Resume } from "@jobtechuko/shared";
import { getEditorSection, type EditorSectionKey } from "../sections";

/** Human label for where a proposal or suggestion applies: "Projects · CampusConnect · bullet 1". */
export function locationLabel(resume: Resume, target: EditTarget | AtsTarget): string {
  const section = getEditorSection(target.section as EditorSectionKey).label;
  const parts = [section];
  if (target.itemId) {
    const item = itemName(resume, target.section, target.itemId);
    if (item) parts.push(item);
  }
  const field = target.field ? fieldLabel(target.field, target.index) : null;
  if (field && !(target.section === "summary" && target.field === "summary")) parts.push(field);
  return parts.join(" · ");
}

function itemName(resume: Resume, section: string, id: string): string | null {
  switch (section) {
    case "experience": {
      const e = resume.experience.find((x) => x.id === id);
      return e ? `${e.role}, ${e.organization}` : null;
    }
    case "projects":
      return resume.projects.find((x) => x.id === id)?.name ?? null;
    case "education":
      return resume.education.find((x) => x.id === id)?.institution ?? null;
    case "skills":
      return resume.skills.find((x) => x.id === id)?.category ?? null;
    case "certifications":
      return resume.certifications.find((x) => x.id === id)?.name ?? null;
    case "achievements":
    case "positionsOfResponsibility":
    case "extracurriculars":
      return resume[section].find((x) => x.id === id)?.title ?? null;
    default:
      return null;
  }
}

const FIELD_LABEL: Record<string, string> = {
  bullets: "bullet",
  highlights: "highlight",
  skills: "skills",
  techStack: "tech stack",
  description: "description",
  headline: "headline",
  phone: "phone",
  city: "city",
  links: "links",
  score: "score",
  dates: "dates",
};

function fieldLabel(field: string, index?: number): string {
  const label = FIELD_LABEL[field] ?? field;
  return index !== undefined && (field === "bullets" || field === "highlights") ? `${label} ${index + 1}` : label;
}
