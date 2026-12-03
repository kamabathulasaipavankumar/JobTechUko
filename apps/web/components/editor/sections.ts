import type { Resume, SectionKey } from "@resumora/shared";
import {
  AlignLeftIcon,
  AwardIcon,
  BadgeCheckIcon,
  BriefcaseIcon,
  FolderGit2Icon,
  GraduationCapIcon,
  LanguagesIcon,
  type LucideIcon,
  MedalIcon,
  UsersRoundIcon,
  UserRoundIcon,
  WrenchIcon,
} from "lucide-react";

/** "personal" is the Basics section; the rest mirror SectionKeySchema in order. */
export type EditorSectionKey = "personal" | SectionKey;

export type EditorSection = {
  key: EditorSectionKey;
  label: string;
  icon: LucideIcon;
  /** Number of entries, or a boolean for single-value sections. */
  status: (resume: Resume) => number | boolean;
  /** True once the section has its own form (others show a placeholder). */
  ready: boolean;
};

export const EDITOR_SECTIONS: readonly EditorSection[] = [
  {
    key: "personal",
    label: "Basics",
    icon: UserRoundIcon,
    status: (r) => Boolean(r.personal.fullName && r.personal.email),
    ready: true,
  },
  { key: "summary", label: "Summary", icon: AlignLeftIcon, status: (r) => Boolean(r.summary), ready: true },
  { key: "education", label: "Education", icon: GraduationCapIcon, status: (r) => r.education.length, ready: true },
  { key: "experience", label: "Experience", icon: BriefcaseIcon, status: (r) => r.experience.length, ready: true },
  { key: "projects", label: "Projects", icon: FolderGit2Icon, status: (r) => r.projects.length, ready: true },
  { key: "skills", label: "Skills", icon: WrenchIcon, status: (r) => r.skills.length, ready: true },
  {
    key: "certifications",
    label: "Certifications",
    icon: BadgeCheckIcon,
    status: (r) => r.certifications.length,
    ready: true,
  },
  { key: "achievements", label: "Achievements", icon: AwardIcon, status: (r) => r.achievements.length, ready: true },
  {
    key: "positionsOfResponsibility",
    label: "Positions of responsibility",
    icon: UsersRoundIcon,
    status: (r) => r.positionsOfResponsibility.length,
    ready: true,
  },
  {
    key: "extracurriculars",
    label: "Extracurriculars",
    icon: MedalIcon,
    status: (r) => r.extracurriculars.length,
    ready: true,
  },
  { key: "languages", label: "Languages", icon: LanguagesIcon, status: (r) => r.languages.length, ready: true },
];

/**
 * Below xl the editor shows one of: the form, the preview or the analysis.
 * At xl the form is always visible, with the preview or the analysis beside it.
 */
export type EditorView = "edit" | "preview" | "analysis";

/** Server-safe (this module has no "use client"), so the page can parse ?view=. */
export function parseEditorView(value: unknown): EditorView {
  return value === "preview" || value === "analysis" ? value : "edit";
}

export function parseEditorSection(value: unknown): EditorSectionKey {
  return EDITOR_SECTIONS.some((s) => s.key === value) ? (value as EditorSectionKey) : "personal";
}

export function getEditorSection(key: EditorSectionKey): EditorSection {
  return EDITOR_SECTIONS.find((s) => s.key === key) ?? EDITOR_SECTIONS[0]!;
}

/** One line under each section's heading (editor and import review). */
export const SECTION_INTRO: Record<EditorSectionKey, string> = {
  personal: "Your name, contact details and links. This is the top of your resume.",
  summary: "A short pitch recruiters read first.",
  education: "Most recent first. Include your degree, Class XII and Class X.",
  experience: "Internships, part-time work, freelance and volunteering.",
  projects: "Your strongest proof of skill as a fresher.",
  skills: "Group related skills so they're quick to scan.",
  certifications: "Courses and certifications that support your target role.",
  achievements: "Wins, ranks, scholarships and awards.",
  positionsOfResponsibility: "Leadership roles in clubs, events and college bodies.",
  extracurriculars: "Sports, NSS/NCC, cultural and volunteering activities.",
  languages: "Languages you can work in.",
};
