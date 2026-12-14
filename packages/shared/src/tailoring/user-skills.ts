import { z } from "zod";
import { applyResumeEdits } from "../edits/apply";
import { sameText } from "../edits/same-text";
import type { ResumeEdit } from "../edits/schema";
import type { Resume } from "../schemas/resume";
import { termKey } from "./terms";

/**
 * "I know this" (tailoring only): a skill the job asks for that the student
 * says they have, in their own words. It is the student's fact, never the
 * AI's: added as written (deterministic cleanup only, `cleanUserLine`), to the
 * tailored copy, and to the base only when they tick "Also add to my base
 * resume" (through the editor's applyEdits: one undo step, autosave).
 *
 * - level "familiar": the skill goes to a "Familiar" skills group (an existing
 *   group whose name says familiar, else a new one at the end)
 * - level "working": the best-fitting existing group by a small category map
 *   (languages, frameworks, databases, cloud, tools), else "Other" (existing
 *   or new). Never one group per skill.
 * - `entry`: also a bullet in that internship / job / project with what they
 *   did with it (required then).
 *
 * Session-scoped: kept in the tab's tailoring session and sent with the
 * proposals request, where the server re-validates it (at most 20, a skill of
 * at most 60 characters, a line of at most 200) and treats it as resume text,
 * so a rewrite may mention it. Stored on the saved copy's `tailoring`
 * metadata (`userAdded`) so the copy shows it as "Added by you" and a
 * re-tailor for the same job starts with it.
 */

export const USER_SKILLS_MAX = 20;
export const USER_SKILL_MAX_CHARS = 60;
export const USER_LINE_MAX_CHARS = 200;

export const USER_SKILL_LEVELS = ["familiar", "working"] as const;
export const USER_SKILL_LEVEL_LABEL = Object.freeze({ familiar: "Familiar", working: "Working knowledge" });

export const UserSkillEntrySchema = z.object({
  section: z.enum(["experience", "projects"]),
  itemId: z.string().min(1).max(100),
  line: z
    .string()
    .trim()
    .min(3, "Say in a few words what you did with it.")
    .max(USER_LINE_MAX_CHARS, `Keep it under ${USER_LINE_MAX_CHARS} characters.`),
});

export const UserSkillSchema = z
  .object({
    id: z.string().min(1).max(20),
    term: z.string().trim().min(1).max(USER_SKILL_MAX_CHARS),
    level: z.enum(USER_SKILL_LEVELS),
    /** null: Skills only. */
    entry: UserSkillEntrySchema.nullable(),
  })
  // A term longer than a Skills list item (40) can only go into an entry's line.
  .refine((s) => s.entry !== null || s.term.length <= 40, { message: "This name is too long for the Skills list. Pick where you used it.", path: ["entry"] });
export type UserSkill = z.infer<typeof UserSkillSchema>;

export const UserSkillsSchema = z.array(UserSkillSchema).max(USER_SKILLS_MAX);

/** The student's line as written: trimmed, single spaces, a capital first letter and a final full stop. Nothing else. */
export function cleanUserLine(line: string): string {
  const text = line.replace(/\s+/g, " ").trim();
  if (!text) return "";
  const capital = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(capital) ? capital : `${capital}.`;
}

export const FAMILIAR_GROUP = "Familiar";
export const OTHER_GROUP = "Other";

type SkillKind = "language" | "framework" | "database" | "cloud" | "tool";

/** A small map from a skill (its termKey) to the kind of group it belongs in. */
const KIND_OF: Readonly<Record<string, SkillKind>> = Object.freeze({
  ...Object.fromEntries(
    ["javascript", "typescript", "python", "java", "c", "c++", "c#", "golang", "go", "kotlin", "swift", "ruby", "php", "rust", "scala", "r", "dart", "sql", "html", "css", "bash", "matlab"].map(
      (k) => [k, "language" as const],
    ),
  ),
  ...Object.fromEntries(
    ["react", "angular", "vue", "next.js", "express", "django", "flask", "spring", "spring boot", "node.js", "react native", "flutter", "tailwind", "bootstrap", "redux", "jquery", ".net", "laravel", "fastapi", "pandas", "numpy", "tensorflow", "pytorch", "scikit-learn", "jest", "material ui", "react testing library"].map(
      (k) => [k, "framework" as const],
    ),
  ),
  ...Object.fromEntries(
    ["mysql", "postgresql", "mongodb", "redis", "sqlite", "oracle", "firebase", "dynamodb", "cassandra", "elasticsearch"].map((k) => [k, "database" as const]),
  ),
  ...Object.fromEntries(
    ["aws", "azure", "gcp", "docker", "kubernetes", "jenkins", "ci/cd", "terraform", "linux", "nginx", "github actions", "vercel", "netlify", "heroku"].map(
      (k) => [k, "cloud" as const],
    ),
  ),
  ...Object.fromEntries(
    ["git", "github", "gitlab", "jira", "postman", "figma", "vs code", "webpack", "vite", "npm", "yarn", "microsoft excel", "power bi", "tableau", "autocad", "solidworks", "ansys", "canva"].map(
      (k) => [k, "tool" as const],
    ),
  ),
});

/** Group names that fit a kind, in order of preference. */
const GROUP_FIT: Readonly<Record<SkillKind, readonly RegExp[]>> = Object.freeze({
  language: [/languag/i],
  framework: [/framework|librar/i, /front.?end|back.?end|web/i],
  database: [/database|\bdb/i, /back.?end/i],
  cloud: [/cloud|devops|deploy/i, /tool/i],
  tool: [/tool|software/i],
});

type Groups = Resume["skills"];

/** The Skills list's own limits (SkillGroupSchema): a longer term goes only into the entry's line. */
export const SKILL_ITEM_MAX_CHARS = 40;
const GROUP_MAX_SKILLS = 25;

/** Can this term be a Skills list item? */
export const fitsSkillsList = (term: string) => term.trim().length <= SKILL_ITEM_MAX_CHARS;

function uniqueId(groups: Groups, base: string): string {
  let id = base;
  for (let n = 2; groups.some((g) => g.id === id); n++) id = `${base}-${n}`;
  return id;
}

/** Where the skill goes: an existing group's id, or a new group's id and name. */
export function skillGroupFor(groups: Groups, term: string, level: UserSkill["level"]): { id: string; category: string; isNew: boolean } {
  const existing = (test: RegExp) => groups.find((g) => test.test(g.category) && g.skills.length < GROUP_MAX_SKILLS);
  if (level === "familiar") {
    const g = existing(/familiar/i);
    return g ? { id: g.id, category: g.category, isNew: false } : { id: uniqueId(groups, "skills-familiar"), category: FAMILIAR_GROUP, isNew: true };
  }
  const kind = KIND_OF[termKey(term)];
  for (const test of kind ? GROUP_FIT[kind] : []) {
    const g = existing(test);
    if (g && !/familiar/i.test(g.category)) return { id: g.id, category: g.category, isNew: false };
  }
  const other = existing(/^other/i);
  return other ? { id: other.id, category: other.category, isNew: false } : { id: uniqueId(groups, "skills-other"), category: OTHER_GROUP, isNew: true };
}

/**
 * The edits that add one "I know this" skill to `resume`, in order: a new
 * skills group if needed (`add` on `skills.items`, code-made only), the skill
 * (unless some group already lists it, in any spelling), and the entry's new
 * bullet. Plain ResumeEdits, so the editor's applyEdits can write them to the
 * base (one undo step).
 */
export function userSkillEdits(resume: Resume, skill: UserSkill): ResumeEdit[] {
  const edits: ResumeEdit[] = [];
  const reason = "Added by you";
  const listed = resume.skills.some((g) => g.skills.some((s) => sameText(s, skill.term) || termKey(s) === termKey(skill.term)));
  if (!listed && fitsSkillsList(skill.term)) {
    const group = skillGroupFor(resume.skills, skill.term, skill.level);
    if (group.isNew) {
      edits.push({ id: `${skill.id}-g`, op: "add", target: { section: "skills", itemId: group.id, field: "items" }, after: group.category, reason });
    }
    edits.push({ id: `${skill.id}-s`, op: "add", target: { section: "skills", itemId: group.id, field: "skills" }, after: skill.term.trim(), reason });
  }
  if (skill.entry) {
    edits.push({
      id: `${skill.id}-b`,
      op: "add",
      target: { section: skill.entry.section, itemId: skill.entry.itemId, field: "bullets" },
      after: cleanUserLine(skill.entry.line),
      reason,
    });
  }
  return edits;
}

/**
 * The resume with the student's skills added, one by one (each all or
 * nothing). A skill whose entry is gone (deleted from the base since) is
 * skipped and reported.
 */
export function applyUserSkills(resume: Resume, skills: readonly UserSkill[]): { resume: Resume; applied: string[]; skipped: string[] } {
  let current = resume;
  const applied: string[] = [];
  const skipped: string[] = [];
  for (const skill of skills) {
    const edits = userSkillEdits(current, skill);
    if (edits.length === 0) {
      applied.push(skill.id);
      continue;
    }
    const result = applyResumeEdits(current, edits);
    if (result.ok) {
      current = result.resume;
      applied.push(skill.id);
    } else skipped.push(skill.id);
  }
  return { resume: current, applied, skipped };
}

/** "Skills (Familiar)", "Internship: Frontend Intern at Example Tech", "Project: Library API". */
export function userSkillPlace(resume: Resume, skill: UserSkill): string {
  if (!skill.entry) return "Skills only";
  const entry = skill.entry;
  if (entry.section === "projects") {
    const p = resume.projects.find((x) => x.id === entry.itemId);
    return p ? `Project: ${p.name}` : "A project";
  }
  const e = resume.experience.find((x) => x.id === entry.itemId);
  return e ? `${e.role} at ${e.organization}` : "An experience entry";
}

/** What the saved copy keeps about the student's own additions (its `tailoring.userAdded`). */
export const UserAddedSchema = z.array(UserSkillSchema).max(USER_SKILLS_MAX);
