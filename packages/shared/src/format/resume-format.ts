import type { Education, Resume, Score, SectionKey } from "../schemas/resume";
import type { DateFormat } from "../schemas/style";

/**
 * Pure, platform-neutral formatting for rendering a Resume (web preview,
 * Phase-2 PDF templates, future mobile app). No React, no DOM.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/**
 * "2022-08" → "Aug 2022" (short), "08/2022" (numeric) or "2022" (year);
 * "2022-08-15" likewise; "2022" → "2022" in every format.
 */
export function formatPartialDate(value: string | undefined, format: DateFormat = "short"): string {
  if (!value) return "";
  const [year, month] = value.split("-");
  const m = month ? Number(month) : NaN;
  if (format === "year" || !(Number.isInteger(m) && m >= 1 && m <= 12)) return year ?? "";
  return format === "numeric" ? `${String(m).padStart(2, "0")}/${year}` : `${MONTHS[m - 1]} ${year}`;
}

/**
 * "Aug 2022 – Present", "May 2025 – Jul 2025", "2022" (end only), "" when
 * empty. A range whose ends read the same in `format` prints once ("2025").
 */
export function formatDateRange(
  dates: { start?: string; end?: string; current?: boolean } | undefined,
  format: DateFormat = "short",
): string {
  if (!dates) return "";
  const start = formatPartialDate(dates.start, format);
  // "Present" only makes sense after a start date; ongoing without a start prints nothing.
  if (dates.current) return start ? `${start} – Present` : "";
  const end = formatPartialDate(dates.end, format);
  if (start && end) return start === end ? start : `${start} – ${end}`;
  return start || end;
}

/** "CGPA 8.6/10", "92.4%", "Grade A1". */
export function formatScore(score: Score | undefined): string {
  if (!score) return "";
  switch (score.type) {
    case "cgpa":
      return `CGPA ${score.value}/${score.outOf}`;
    case "percentage":
      return `${score.value}%`;
    case "grade":
      return `Grade ${score.value}`;
  }
}

export const EDUCATION_LEVEL_LABEL: Record<Education["level"], string> = {
  class_10: "Class X",
  class_12: "Class XII",
  diploma: "Diploma",
  undergraduate: "Undergraduate",
  postgraduate: "Postgraduate",
  doctorate: "Doctorate",
  other: "Education",
};

/** "B.Tech, Computer Science" for degrees; "Class XII" for school levels. */
export function educationTitle(edu: Education): string {
  if (edu.level === "class_10" || edu.level === "class_12") return EDUCATION_LEVEL_LABEL[edu.level];
  return [edu.degree, edu.fieldOfStudy].filter(Boolean).join(", ") || EDUCATION_LEVEL_LABEL[edu.level];
}

export const EXPERIENCE_TYPE_LABEL: Record<Resume["experience"][number]["type"], string> = {
  internship: "Internship",
  full_time: "Full-time",
  part_time: "Part-time",
  freelance: "Freelance",
  apprenticeship: "Apprenticeship",
  volunteer: "Volunteer",
};

/** "https://www.github.com/a/" → "github.com/a" (for printed links). */
export function displayUrl(url: string): string {
  return url.replace(/^[a-z][a-z0-9+.-]*:\/\//i, "").replace(/^www\./i, "").replace(/\/+$/, "");
}

export const SECTION_TITLE: Record<SectionKey, string> = {
  summary: "Summary",
  education: "Education",
  experience: "Experience",
  projects: "Projects",
  skills: "Skills",
  certifications: "Certifications",
  achievements: "Achievements",
  positionsOfResponsibility: "Positions of Responsibility",
  extracurriculars: "Extracurricular Activities",
  languages: "Languages",
};

export function isSectionEmpty(resume: Resume, key: SectionKey): boolean {
  if (key === "summary") return !resume.summary?.trim();
  return resume[key].length === 0;
}

/**
 * Download name for a resume PDF: "Priya Sharma" → "Priya_Sharma_Resume.pdf".
 * ASCII only (accents stripped, other characters dropped) so it is safe in a
 * Content-Disposition `filename="…"`; falls back to "Resume.pdf".
 */
export function pdfFileName(fullName: string | undefined): string {
  const ascii = (fullName ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 60)
    .replace(/_+$/, "");
  return ascii ? `${ascii}_Resume.pdf` : "Resume.pdf";
}

/** Sections to render, in `meta.sectionOrder`, without empty, unknown or duplicate keys. */
export function orderedSections(resume: Resume): SectionKey[] {
  const seen = new Set<SectionKey>();
  const out: SectionKey[] = [];
  for (const key of resume.meta.sectionOrder) {
    if (seen.has(key) || !(key in SECTION_TITLE)) continue;
    seen.add(key);
    if (!isSectionEmpty(resume, key)) out.push(key);
  }
  return out;
}
