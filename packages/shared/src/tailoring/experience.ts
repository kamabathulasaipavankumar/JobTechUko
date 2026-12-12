import { z } from "zod";
import type { Resume } from "../schemas/resume";

/**
 * Experience requirements ("2+ years of frontend development", Step 2.5).
 * They aren't skills: never part of the skill score, shown on their own line
 * ("Experience: 2+ years asked, you have ~2.9 years: Met"). Years come from
 * the resume's dates, never from the model.
 */

export const ExperienceRequirementSchema = z.object({
  /** "2+ years" -> 2; "1-3 years" -> 1 (the minimum). */
  minYears: z.number().min(0).max(30),
  /** What the experience is in, as the JD writes it ("frontend development"), or null. */
  area: z.string().trim().min(1).max(100).nullable(),
});
export type ExperienceRequirement = z.infer<typeof ExperienceRequirementSchema>;

/** "2+ years frontend development", "1-3 yrs of experience in Java", "minimum 2 years experience": an experience requirement. */
const YEARS = /^(?:(?:minimum|min\.?|at least|atleast)\s+(?:of\s+)?)?(\d{1,2}(?:\.\d)?)\s*(?:\+|plus)?\s*(?:(?:-|to)\s*\d{1,2}\s*)?(?:years?|yrs?)\b\+?(?:\s+of)?(?:\s+(?:hands-on|relevant|professional|work|working|industry))?(?:\s+experience)?(?:\s+(?:in|with|of|as|on))?\s*(.*)$/i;

/** The requirement a JD term states, or null when the term isn't about years of experience. */
export function parseExperienceTerm(term: string): ExperienceRequirement | null {
  const m = YEARS.exec(term.trim());
  if (!m) return null;
  const minYears = Number(m[1]);
  if (!Number.isFinite(minYears) || minYears > 30) return null;
  const area = m[2]!.replace(/\s+experience$/i, "").replace(/[.,;:]+$/, "").trim();
  return { minYears, area: area ? area.slice(0, 100) : null };
}

const WORK_TYPES = new Set(["full_time", "part_time", "freelance"]);
const INTERNSHIP_TYPES = new Set(["internship", "apprenticeship"]);

/** Month index (year x 12 + month - 1) of a partial date; a year alone is January (start) or December (end). */
function monthIndex(date: string, edge: "start" | "end"): number | null {
  const m = /^(\d{4})(?:-(\d{2}))?/.exec(date);
  if (!m) return null;
  const month = m[2] ? Number(m[2]) : edge === "start" ? 1 : 12;
  return Number(m[1]) * 12 + month - 1;
}

/** Total length in years of possibly overlapping month ranges [start, end), counted once. */
function mergedYears(ranges: Array<[number, number]>): number {
  const sorted = ranges.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  let months = 0;
  let cursor = -Infinity;
  for (const [s, e] of sorted) {
    const from = Math.max(s, cursor);
    if (e > from) months += e - from;
    cursor = Math.max(cursor, e);
  }
  return months / 12;
}

export type ResumeExperience = {
  /** Full-time, part-time and freelance work, in years (overlaps counted once). */
  work: number;
  /** Internships and apprenticeships, in years: overlaps counted once, months during a job not at all. */
  internships: number;
};

/**
 * Years of experience from the resume's dates. An ended entry counts its
 * months inclusively (2023-06 to 2023-11 = 6 months); a current one up to
 * the start of this month. Entries without a start date, or ended without an
 * end date, aren't counted. Volunteering isn't counted.
 */
export function resumeExperience(resume: Resume, now: Date = new Date()): ResumeExperience {
  const thisMonth = now.getFullYear() * 12 + now.getMonth();
  const work: Array<[number, number]> = [];
  const internships: Array<[number, number]> = [];
  for (const e of resume.experience) {
    const start = e.dates?.start ? monthIndex(e.dates.start, "start") : null;
    if (start === null) continue;
    const end = e.dates?.current ? thisMonth : e.dates?.end ? (monthIndex(e.dates.end, "end") ?? null) : null;
    if (end === null) continue;
    const range: [number, number] = [start, e.dates?.current ? end : end + 1];
    if (WORK_TYPES.has(e.type)) work.push(range);
    else if (INTERNSHIP_TYPES.has(e.type)) internships.push(range);
  }
  // Overlaps are merged before summing; an internship's months that fall inside a job are already counted as work.
  const workYears = mergedYears(work);
  return { work: workYears, internships: mergedYears([...work, ...internships]) - workYears };
}

/** Internships count half toward a years-of-experience requirement. */
export const INTERNSHIP_WEIGHT = 0.5;

export type ExperienceCheck = ExperienceRequirement & {
  /** Work years + internship years x INTERNSHIP_WEIGHT. */
  years: number;
  work: number;
  internships: number;
  met: boolean;
};

export function checkExperience(requirement: ExperienceRequirement, experience: ResumeExperience): ExperienceCheck {
  const years = experience.work + experience.internships * INTERNSHIP_WEIGHT;
  return { ...requirement, years, work: experience.work, internships: experience.internships, met: years + 1e-9 >= requirement.minYears };
}

/** "~2.9 years", "~6 months", "no dated work experience". */
export function formatYears(years: number): string {
  if (years <= 0) return "none";
  if (years < 1) {
    const months = Math.max(1, Math.round(years * 12));
    return `~${months} month${months === 1 ? "" : "s"}`;
  }
  const rounded = Math.round(years * 10) / 10;
  return `~${rounded} year${rounded === 1 ? "" : "s"}`;
}

/** "Experience: 2+ years asked (frontend development), you have ~2.9 years: Met" */
export function experienceLine(check: ExperienceCheck): string {
  const asked = `${check.minYears}+ year${check.minYears === 1 ? "" : "s"}${check.area ? ` of ${check.area}` : ""} asked`;
  const internship = check.internships > 0 ? ` (plus ${formatYears(check.internships).slice(1)} of internships, counted as half)` : "";
  const have = check.work > 0 ? `you have ${formatYears(check.work)} of work${internship}` : check.internships > 0 ? `you have ${formatYears(check.internships)} of internships (counted as half)` : "your resume shows no dated work experience";
  return `Experience: ${asked}, ${have}: ${check.met ? "Met" : "Not met"}`;
}
