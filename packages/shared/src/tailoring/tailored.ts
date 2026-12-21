import { z } from "zod";
import { sameText } from "../edits/same-text";
import { isSameSkillSpelling } from "../edits/rename";
import { UserAddedSchema } from "./user-skills";
import { isPermutation, sameSequence } from "../edits/reorder";
import { pdfFileName } from "../format/resume-format";
import type { Resume } from "../schemas/resume";

/**
 * A tailored resume: a NEW row copied from a base resume and changed for one
 * job (Step 2.5). The base resume is never written by tailoring.
 */

/**
 * Stored in `resumes.tailoring` on a tailored copy (metadata, not content):
 * the match score before (the base) and after (the copy when it was saved),
 * the formula version they were computed with (SCORE_VERSION), and the
 * base's content hash at that time ("Base updated since tailoring").
 */
export const ResumeTailoringSchema = z.object({
  v: z.literal(1),
  scoreVersion: z.number().int().min(1),
  matchBefore: z.number().int().min(0).max(100).nullable(),
  matchAfter: z.number().int().min(0).max(100).nullable(),
  baseHash: z.string().min(1).max(64),
  tailoredAt: z.iso.datetime(),
  /** "I know this": skills the student added for this job (shown as "Added by you"; a re-tailor starts with them). */
  userAdded: UserAddedSchema.optional(),
});
export type ResumeTailoring = z.infer<typeof ResumeTailoringSchema>;

type JobLabel = { role?: string | null; company?: string | null };

/**
 * `jobs.title` must not be empty, so a job with no title typed and no role in
 * the JD stores its company (or NO_ROLE_TITLE) there instead. Never shown as
 * a role: read it back through jobRole().
 */
export const NO_ROLE_TITLE = "Job";

/** What to store in `jobs.title`: the title typed, else the JD's role, else the company, else NO_ROLE_TITLE. */
export function storedJobTitle(typed: string | null | undefined, role: string | null | undefined, company: string | null | undefined): string {
  for (const v of [typed, role, company]) if (v?.trim()) return v.trim().slice(0, 200);
  return NO_ROLE_TITLE;
}

/** The job's role from a stored row, or null when `title` is only a stand-in (the company, or NO_ROLE_TITLE). */
export function jobRole(job: { title: string; company?: string | null }): string | null {
  const title = job.title.trim();
  // "Untitled job": what jobs stored before storedJobTitle existed.
  if (!title || title === NO_ROLE_TITLE || title === "Untitled job") return null;
  if (job.company && sameText(title.toLowerCase(), job.company.trim().toLowerCase())) return null;
  return title;
}

/** The job in a sentence: "Frontend Developer at Vodafone", "Vodafone", "Frontend Developer", or "this job". */
export function jobLine(job: { title: string; company?: string | null }): string {
  const role = jobRole(job);
  const company = job.company?.trim();
  return role && company ? `${role} at ${company}` : role || company || "this job";
}

/** Who a copy is tailored for, short: the company, else the role, else "a job" ("Tailored for Vodafone"). */
export function tailoredForLabel(job: { title: string; company?: string | null }): string {
  return job.company?.trim() || jobRole(job) || "a job";
}

/** "Sai's resume — Frontend Developer @ Zoho" (at most 200 characters, the title limit). */
export function tailoredTitle(resume: Resume, { role, company }: JobLabel): string {
  const first = resume.personal.fullName.trim().split(/\s+/)[0] || "My";
  const owner = first === "My" ? "My resume" : `${first}'s resume`;
  const r = role?.trim();
  const c = company?.trim();
  const job = r && c ? `${r} @ ${c}` : r || c || "";
  const title = `${owner} — ${job || "tailored"}`;
  return title.length <= 200 ? title : `${title.slice(0, 199).trimEnd()}…`;
}

/** ASCII letters and digits only: accents dropped, "/" and spaces become "_", other symbols removed ("AT&T" -> "ATT"). */
export function fileNamePart(text: string | null | undefined): string {
  return (text ?? "")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[\s/\\|]+/g, "_")
    .replace(/[^A-Za-z0-9_]+/g, "")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "");
}

/** Longest PDF file name, ".pdf" included. */
export const PDF_NAME_MAX = 80;

/**
 * File name of a resume's PDF: "<Name>_Resume.pdf", and for a tailored copy
 * "<Name>_Resume_<Company>_<Role>.pdf". ASCII only, at most PDF_NAME_MAX
 * characters (the role, then the company, is shortened first); an empty or
 * non-ASCII company or role is left out.
 */
export function resumePdfFileName(fullName: string | undefined, job?: JobLabel): string {
  const parts = [fileNamePart(job?.company), fileNamePart(job?.role)].filter(Boolean);
  if (parts.length === 0) return pdfFileName(fullName); // a base resume, or nothing usable: "<Name>_Resume.pdf"
  const name = fileNamePart(fullName).slice(0, 40).replace(/_+$/, "");
  let base = name ? `${name}_Resume` : "Resume";
  const room = PDF_NAME_MAX - ".pdf".length;
  for (const part of parts) {
    const left = room - base.length - 1;
    if (left < 3) break;
    base = `${base}_${part.slice(0, left).replace(/_+$/, "")}`;
  }
  return `${base}.pdf`;
}

/**
 * Is there enough to tailor? Tailoring rewords and reorders what the resume
 * says, so it needs at least one education / internship / project entry and
 * either a line about what the student did (a bullet or description) or a few
 * skills. Checked BEFORE any AI call.
 */
export function tailoringReadiness(resume: Resume): { ok: true } | { ok: false; message: string } {
  const entries = resume.education.length + resume.experience.length + resume.projects.length;
  const lines =
    resume.experience.reduce((n, e) => n + e.bullets.filter((b) => b.trim()).length, 0) +
    resume.projects.reduce((n, p) => n + p.bullets.filter((b) => b.trim()).length + (p.description?.trim() ? 1 : 0), 0);
  const skills = resume.skills.reduce((n, g) => n + g.skills.length, 0);
  if (entries > 0 && (lines > 0 || skills >= 3)) return { ok: true };
  return {
    ok: false,
    message:
      "There's nothing to tailor yet. Add your education and at least one project or internship with a line about what you did (or a few skills), then come back.",
  };
}

/** What tailoring changed, for the Save step's "Base vs tailored" summary. */
export type TailoringChanges = {
  headline: boolean;
  summary: boolean;
  /** Bullets whose text changed (not just moved). */
  bulletsReworded: number;
  /** Descriptions and highlights whose text changed. */
  otherText: number;
  reordered: { skills: boolean; projects: boolean; bullets: number };
  /** Skills in the tailored copy that the base doesn't list (added by the student). */
  skillsAdded: string[];
  /** Skills written the job's way ("Use the job's wording"): HTML -> HTML5. */
  skillsRenamed: Array<{ from: string; to: string }>;
};

export function tailoringChanges(base: Resume, tailored: Resume): TailoringChanges {
  const changes: TailoringChanges = {
    headline: !sameText(base.personal.headline, tailored.personal.headline),
    summary: !sameText(base.summary, tailored.summary),
    bulletsReworded: 0,
    otherText: 0,
    reordered: { skills: false, projects: false, bullets: 0 },
    skillsAdded: [],
    skillsRenamed: [],
  };
  for (const section of ["experience", "projects"] as const) {
    const before = new Map<string, { bullets: string[]; description?: string }>(base[section].map((i) => [i.id, i]));
    for (const item of tailored[section]) {
      const old = before.get(item.id);
      if (!old) continue;
      changes.bulletsReworded += item.bullets.filter((b) => !old.bullets.some((o) => sameText(o, b))).length;
      if (!sameSequence(old.bullets, item.bullets) && isPermutation(old.bullets, item.bullets)) changes.reordered.bullets++;
      if ("description" in item && !sameText(old.description, item.description)) changes.otherText++;
    }
  }
  for (const section of ["education", "achievements", "positionsOfResponsibility", "extracurriculars"] as const) {
    const before = new Map(base[section].map((i) => [i.id, JSON.stringify(i)]));
    for (const item of tailored[section]) if (before.has(item.id) && before.get(item.id) !== JSON.stringify(item)) changes.otherText++;
  }
  const baseSkills = base.skills.flatMap((g) => g.skills);
  const tailoredSkills = tailored.skills.flatMap((g) => g.skills);
  const gone = baseSkills.filter((b) => !tailoredSkills.some((s) => sameText(b, s)));
  for (const s of tailoredSkills.filter((t) => !baseSkills.some((b) => sameText(b, t)))) {
    const from = gone.find((g) => isSameSkillSpelling(g, s) && !changes.skillsRenamed.some((r) => r.from === g));
    if (from) changes.skillsRenamed.push({ from, to: s });
    else changes.skillsAdded.push(s);
  }
  /** A base skill as the tailored copy spells it. */
  const spelled = (skill: string) => changes.skillsRenamed.find((r) => r.from === skill)?.to ?? skill;
  const moved = (a: string[], b: string[]) => !sameSequence(a, b) && isPermutation(a, b);
  changes.reordered.projects = moved(base.projects.map((p) => p.id), tailored.projects.map((p) => p.id));
  const baseGroups = new Map(base.skills.map((g) => [g.id, g.skills]));
  changes.reordered.skills =
    moved(base.skills.map((g) => g.id), tailored.skills.map((g) => g.id)) ||
    tailored.skills.some((g) => {
      const old = baseGroups.get(g.id);
      return old !== undefined && moved(old.map(spelled), g.skills);
    });
  return changes;
}
