import type { Resume, SectionKey } from "@jobtechuko/shared";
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
 * Workspace modes (the left rail on desktop, the bottom tabs on phones).
 * Chat (Step 2.6) gets a mode when it's built; an old `?view=chat` link opens Edit.
 */
export const WORKSPACE_MODES = ["analysis", "tailoring", "edit"] as const;
export type WorkspaceMode = (typeof WORKSPACE_MODES)[number];

/**
 * `?view=`: a mode, "preview" (phones only: the preview is its own tab; from
 * md up it's always visible, so "preview" shows the Edit mode beside it), or
 * "design" (Templates & settings: the settings panel beside the live preview,
 * the modes hidden; a reload keeps you there).
 */
export type EditorView = WorkspaceMode | "preview" | "design";

/** Server-safe (this module has no "use client"), so the page can parse ?view=. */
export function parseEditorView(value: unknown): EditorView {
  return value === "preview" || value === "design" || WORKSPACE_MODES.includes(value as WorkspaceMode) ? (value as EditorView) : "edit";
}

/** The mode behind a view (the middle panel; Edit for "preview" and "design", whose middle panel is hidden). */
export function modeOfView(view: EditorView): WorkspaceMode {
  return view === "preview" || view === "design" ? "edit" : view;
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
  education: "Most recent first. Add your highest qualification; Class XII and X help if you graduated recently.",
  experience: "Jobs, internships, part-time, freelance and volunteer work. Most recent first.",
  projects: "Work, personal or academic projects that prove a skill.",
  skills: "Group related skills so they're quick to scan.",
  certifications: "Courses and certifications that support your target role.",
  achievements: "Wins, ranks, scholarships and awards.",
  positionsOfResponsibility: "Leadership roles in clubs, events and college bodies.",
  extracurriculars: "Sports, NSS/NCC, cultural and volunteering activities.",
  languages: "Languages you can work in.",
};

/** Include empty sections so they can be positioned before the first entry is added. */
export function editorOrder(saved: readonly SectionKey[]): SectionKey[] {
  const keys = EDITOR_SECTIONS.map(s => s.key).filter(key => key !== "personal");
  return [...new Set([...saved.filter(key => keys.includes(key)), ...keys])];
}

export function moveSection(order: readonly SectionKey[], key: SectionKey, to: number): SectionKey[] {
  const next = [...order];
  const from = next.indexOf(key);
  if (from < 0 || to < 0 || to >= next.length || !Number.isInteger(to)) return next;
  next.splice(from, 1);
  next.splice(to, 0, key);
  return next;
}
