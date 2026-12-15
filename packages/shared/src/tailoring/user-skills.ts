import { z } from "zod";
import { applyResumeEdits } from "../edits/apply";
import { hasPlaceholder } from "../edits/placeholders";
import { sameText } from "../edits/same-text";
import type { ResumeEdit } from "../edits/schema";
import type { Resume } from "../schemas/resume";
import { isAlternativesList } from "../edits/rename";
import { termKey } from "./terms";

/**
 * "I know this" (tailoring only): a skill the job asks for that the student
 * says they have, in their own words. It is the student's fact, never the
 * AI's: added as written (deterministic cleanup only, `cleanUserLine`), to the
 * tailored copy, and to the base only when they tick "Also add to my base
 * resume" (through the editor's applyEdits: one undo step, autosave).
 *
 * - the skill goes to the best-fitting existing skills group by a category
 *   map (testing, tools, cloud, data, databases, APIs & backend, frameworks,
 *   languages: `skillCategory`), never a group named for a level ("AI / GenAI
 *   (Familiar)"); else a new group named for its category ("Cloud & DevOps");
 *   else "Other". Never one group per skill.
 * - `basic` ("Mark as basic knowledge", on by default for Familiar): written
 *   "Docker (basic)" inside that group, instead of a separate Familiar group.
 * - a JD term with alternatives ("React / Angular"): the student picks the one
 *   they know; only that one is added (`jobTerm` keeps the JD's term).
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
    .max(USER_LINE_MAX_CHARS, `Keep it under ${USER_LINE_MAX_CHARS} characters.`)
    // A suggested draft's "[which feature]" must be replaced with what they did before it can be saved.
    .refine((line) => !hasPlaceholder(line), "Replace the part in [brackets] with what you did."),
});

export const UserSkillSchema = z
  .object({
    id: z.string().min(1).max(20),
    term: z.string().trim().min(1).max(USER_SKILL_MAX_CHARS),
    level: z.enum(USER_SKILL_LEVELS),
    /** "Mark as basic knowledge": " (basic)" after the skill in its group. Missing (older sessions) = false. */
    basic: z.boolean().optional(),
    /** The JD term it answers when that differs ("React / Angular" for "React"): shows "Added by you" on it. */
    jobTerm: z.string().trim().min(1).max(USER_SKILL_MAX_CHARS).optional(),
    /** null: Skills only. */
    entry: UserSkillEntrySchema.nullable(),
  })
  // A term longer than a Skills list item (40) can only go into an entry's line.
  .refine((s) => s.entry !== null || fitsSkillsList(s.term, s.basic), { message: "This name is too long for the Skills list. Pick where you used it.", path: ["entry"] });
export type UserSkill = z.infer<typeof UserSkillSchema>;

export const UserSkillsSchema = z.array(UserSkillSchema).max(USER_SKILLS_MAX);

/** The student's line as written: trimmed, single spaces, a capital first letter and a final full stop. Nothing else. */
export function cleanUserLine(line: string): string {
  const text = line.replace(/\s+/g, " ").trim();
  if (!text) return "";
  const capital = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(capital) ? capital : `${capital}.`;
}

/** The Skills text for a "basic knowledge" skill: "Docker (basic)". */
export const BASIC_SUFFIX = " (basic)";

/** What goes into the Skills list for this skill: the term, plus " (basic)" when marked. */
export function userSkillText(skill: { term: string; basic?: boolean }): string {
  return `${skill.term.trim()}${skill.basic ? BASIC_SUFFIX : ""}`;
}

export const OTHER_GROUP = "Other";

/** The kind of skills group a skill belongs in, with the name a new group of that kind gets. */
export const SKILL_CATEGORIES = Object.freeze({
  testing: "Testing & Quality",
  cloud: "Cloud & DevOps",
  tools: "Tools & Practices",
  data: "Data & ML",
  database: "Databases",
  backend: "APIs & Backend",
  frontend: "Frameworks & Libraries",
  language: "Languages",
});
export type SkillCategory = keyof typeof SKILL_CATEGORIES;

const LANGUAGES: ReadonlySet<string> = new Set(
  ["javascript", "typescript", "python", "java", "c", "c++", "c#", "golang", "go", "kotlin", "swift", "ruby", "php", "rust", "scala", "r", "dart", "sql", "html", "css", "bash", "matlab", "perl"],
);

/** Checked in this order: "React Testing Library" is testing, "Azure DevOps" is tools, "Node.js" is backend. */
const CATEGORY_PATTERNS: ReadonlyArray<readonly [SkillCategory, RegExp]> = Object.freeze([
  ["testing", /\btest|\bqa\b|quality assurance|selenium|cypress|playwright|junit|pytest|\bjest\b|mocha|\btdd\b/],
  ["tools", /ci\/cd|\bci\b|pipelines?\b|docker|\bgit|jenkins|github actions|azure devops|jira|postman|agile|scrum|version control|linux|\bshell\b|webpack|\bvite\b|\bnpm\b|figma|excel|\bvs code|autocad|solidworks|ansys|canva/],
  ["cloud", /\baws\b|amazon web|azure|\bgcp\b|google cloud|kubernetes|\bk8s\b|terraform|cloud|serverless|lambda|\bec2\b|\bs3\b|vercel|netlify|heroku|nginx|devops/],
  ["data", /pandas|numpy|tensorflow|pytorch|scikit|keras|machine learning|deep learning|\bml\b|\bnlp\b|power bi|tableau|data analy|\bllms?\b|genai|opencv/],
  ["database", /sql|database|mongo|postgres|redis|nosql|dynamo|firebase|oracle|sqlite|cassandra|elasticsearch/],
  ["backend", /\brest|\bapis?\b|graphql|back.?end|microservice|\bnode|express|spring|django|flask|fastapi|\.net\b|laravel|server/],
  ["frontend", /react|angular|vue|svelte|next\.?js|tailwind|bootstrap|redux|html|css|front.?end|jquery|material ui|flutter/],
]);

/** The category of a skill, or null when the map doesn't know it (it goes to "Other"). */
export function skillCategory(term: string): SkillCategory | null {
  const key = termKey(term);
  if (LANGUAGES.has(key)) return "language";
  const text = ` ${term.toLowerCase()} `;
  return CATEGORY_PATTERNS.find(([, re]) => re.test(text))?.[0] ?? null;
}

/** Existing group names that fit a category, in order of preference. */
const GROUP_FIT: Readonly<Record<SkillCategory, readonly RegExp[]>> = Object.freeze({
  testing: [/test|\bqa\b|quality/i],
  cloud: [/cloud|devops|deploy|infra/i],
  tools: [/tool|practice|devops|platform/i],
  data: [/\bdata\b|machine|\bml\b|\bai\b|analytic/i],
  database: [/database|\bdbs?\b|data ?stor/i, /back.?end/i],
  backend: [/\bapis?\b|back.?end|server/i, /framework|librar/i],
  frontend: [/framework|librar/i, /front.?end|\bweb\b|\bui\b/i],
  language: [/languag/i],
});

/** A group the student marked as a level ("AI / GenAI (Familiar)", "Basic knowledge"): never chosen for a new skill. */
const LEVEL_GROUP = /familiar|basic|exposure|beginner|learning/i;

type Groups = Resume["skills"];

/** The Skills list's own limits (SkillGroupSchema): a longer term goes only into the entry's line. */
export const SKILL_ITEM_MAX_CHARS = 40;
const GROUP_MAX_SKILLS = 25;

/** Can this term (with " (basic)" when marked) be a Skills list item? Never a JD list of alternatives ("React / Angular"). */
export const fitsSkillsList = (term: string, basic = false): boolean =>
  !isAlternativesList(term) && userSkillText({ term, basic }).length <= SKILL_ITEM_MAX_CHARS;

function uniqueId(groups: Groups, base: string): string {
  let id = base;
  for (let n = 2; groups.some((g) => g.id === id); n++) id = `${base}-${n}`;
  return id;
}

/**
 * Where the skill goes: the best-fitting existing group for its category
 * ("Testing & Quality", "Tools & Practices", …; never a group named for a
 * level like "(Familiar)"), else a new group named for the category ("Cloud &
 * DevOps"), else "Other" for a skill the map doesn't know. Never one group per skill.
 */
export function skillGroupFor(groups: Groups, term: string): { id: string; category: string; isNew: boolean } {
  const usable = groups.filter((g) => !LEVEL_GROUP.test(g.category) && g.skills.length < GROUP_MAX_SKILLS);
  const category = skillCategory(term);
  for (const test of category ? GROUP_FIT[category] : []) {
    const g = usable.find((x) => test.test(x.category));
    if (g) return { id: g.id, category: g.category, isNew: false };
  }
  if (category) {
    const name = SKILL_CATEGORIES[category];
    return { id: uniqueId(groups, `skills-${category}`), category: name, isNew: true };
  }
  const other = usable.find((g) => /^other/i.test(g.category));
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
  const bare = (s: string) => s.replace(/\s*\(basic\)\s*$/i, "");
  const listed = resume.skills.some((g) => g.skills.some((s) => sameText(bare(s), skill.term) || termKey(bare(s)) === termKey(skill.term)));
  if (!listed && fitsSkillsList(skill.term, skill.basic)) {
    const group = skillGroupFor(resume.skills, skill.term);
    if (group.isNew) {
      edits.push({ id: `${skill.id}-g`, op: "add", target: { section: "skills", itemId: group.id, field: "items" }, after: group.category, reason });
    }
    edits.push({ id: `${skill.id}-s`, op: "add", target: { section: "skills", itemId: group.id, field: "skills" }, after: userSkillText(skill), reason });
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
