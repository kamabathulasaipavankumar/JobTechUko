import { inventedTerms, corpusOf, corpusHas } from "../edits/never-invent";
import { findPlaceholders, PLACEHOLDER } from "../edits/placeholders";
import { isAlternativesList } from "../edits/rename";
import { unsupportedInflation, unverifiedClaims } from "../edits/unverified-claims";
import type { Resume } from "../schemas/resume";
import { JD_LIST_RUN, jdListRun, jdTermsIn } from "./filter";
import type { JobExtraction } from "./job";
import { responsibilityLeaks } from "./responsibilities";
import { termKey } from "./terms";
import { skillCategory, USER_LINE_MAX_CHARS, USER_SKILL_MAX_CHARS, type SkillCategory } from "./user-skills";

/**
 * "I know this": draft starts for "What did you do with it?" (templates only,
 * no AI call). Each draft is a sentence with exactly ONE "[placeholder]" for
 * the detail only the student knows; the dialog fills the textarea with it
 * and keeps Add disabled until the placeholder is replaced. Never inserted on
 * its own, and the saved line is still the student's ("Added by you").
 *
 * Built only from:
 * - the skill, as the student picked it (the JD's spelling; never a list of
 *   alternatives),
 * - the chosen entry: a short form of its name ("in Library API", "at Example
 *   Tech"; a long or suffixed title becomes "in this project" / "in this
 *   role"), and one tool it already lists (a project's tech stack, or a
 *   resume skill its bullets name),
 * - the level: Familiar gets soft verbs (Explored, Used … in a small feature,
 *   Learned … while), Working gets doing verbs (Built, Integrated,
 *   Implemented, Wrote).
 *
 * Every draft then passes the same honesty checks as AI text, and a failing
 * one is dropped: no number, no term the entry (plus the skill) doesn't
 * support (`inventedTerms`), no leadership verb or praise, no other JD term,
 * no keyword run, no JD responsibility phrase.
 */

export type KnowSuggestionLevel = "familiar" | "working";

export type KnowSuggestionInput = {
  resume: Resume;
  entry: { section: "experience" | "projects"; itemId: string };
  /** The skill as it will be added ("PostgreSQL"; the picked alternative, never "React / Angular"). */
  skill: string;
  level: KnowSuggestionLevel;
  /** The job's extraction, when there is one: its other terms and duties never appear in a draft. */
  extraction?: JobExtraction | null;
};

export type KnowSuggestion = { text: string; placeholder: string };

export const KNOW_SUGGESTIONS_MAX = 3;
/** An entry name longer than this is written "this project" / "this role". */
export const ENTRY_SHORT_MAX = 40;

/** Template kinds: the tech categories of `skillCategory`, plus non-IT ones (CAD and design, office and accounts, an activity like "GST filing") and a generic fallback. */
type Kind = SkillCategory | "design" | "office" | "activity" | "general";

const DESIGN = /autocad|solidworks|catia|\bcreo\b|fusion 360|revit|staad|ansys|\bnx\b|sketchup|canva|photoshop|illustrator|coreldraw|indesign|\bfigma\b|premiere|after effects|blender/i;
const OFFICE = /\btally\b|\bgst\b|\bexcel\b|\bms office\b|\bword\b|powerpoint|\bsap\b|quickbooks|zoho|\bbusy\b|google sheets|\baccounting\b|bookkeeping|\btds\b/i;

function kindOf(skill: string): Kind {
  const words = skill.trim().split(/\s+/);
  // "GST filing", "Bookkeeping", "Payroll processing": something one does, not a tool one uses.
  if (words.length > 1 && /ing$/i.test(words[words.length - 1]!) && !/\bengineering$/i.test(skill)) return "activity";
  if (DESIGN.test(skill)) return "design";
  if (OFFICE.test(skill)) return "office";
  return skillCategory(skill) ?? "general";
}

/**
 * One template: `{s}` the skill, `{t}` a tool the entry already lists (the
 * template is skipped without one), `{in}` where ("in Library API", "at
 * Example Tech", "in this role"), and exactly one [placeholder].
 */
type Template = string;

const TEMPLATES: Readonly<Record<Kind, Readonly<Record<KnowSuggestionLevel, readonly Template[]>>>> = Object.freeze({
  testing: {
    familiar: ["Explored {s} by writing tests for [which feature] {in}.", "Used {s} to test a small feature, [which feature], {in}.", "Learned {s} while testing [which part] {in}."],
    working: ["Wrote {s} tests for [which feature] {in}.", "Tested [which feature] with {s} {in}.", "Set up {s} tests for the {t} code of [which part] {in}."],
  },
  tools: {
    familiar: ["Used {s} to [what you did] {in}.", "Explored {s} while setting up [which part] {in}.", "Learned {s} by using it for [which task] {in}."],
    working: ["Set up {s} for [which part] {in}.", "Integrated {s} into [which workflow] {in}.", "Used {s} with {t} to [what you did] {in}."],
  },
  cloud: {
    familiar: ["Explored {s} by deploying [which part] {in}.", "Used {s} for a small feature, [which part], {in}.", "Learned {s} while deploying [which part] {in}."],
    working: ["Deployed [which part] on {s} {in}.", "Set up {s} for [which service] {in}.", "Integrated {s} with the {t} code for [which part] {in}."],
  },
  data: {
    familiar: ["Explored {s} to analyse [which data] {in}.", "Used {s} in a small analysis of [which data] {in}.", "Learned {s} while working with [which data] {in}."],
    working: ["Analysed [which data] with {s} {in}.", "Built [what you built] with {s} {in}.", "Used {s} with {t} to [what you did] {in}."],
  },
  database: {
    familiar: ["Used {s} to store [which data] {in}.", "Explored {s} by writing queries for [which feature] {in}.", "Learned {s} while working on [which feature] {in}."],
    working: ["Wrote {s} queries for [which feature] {in}.", "Integrated {s} with {t} for [which feature] {in}.", "Created the {s} tables for [which feature] {in}."],
  },
  backend: {
    familiar: ["Explored {s} by building [which endpoint] {in}.", "Used {s} in a small feature, [which feature], {in}.", "Learned {s} while working on [which feature] {in}."],
    working: ["Built [which endpoints] with {s} {in}.", "Implemented [which feature] with {s} {in}.", "Integrated {s} with {t} for [which feature] {in}."],
  },
  frontend: {
    familiar: ["Used {s} in a small feature, [which screen], {in}.", "Explored {s} by building [which screen] {in}.", "Learned {s} while working on [which screen] {in}."],
    working: ["Built [which screens] with {s} {in}.", "Implemented [which feature] with {s} {in}.", "Integrated {s} with {t} for [which feature] {in}."],
  },
  language: {
    familiar: ["Used {s} for [which task] {in}.", "Explored {s} by writing [which part] {in}.", "Learned {s} while working on [which feature] {in}."],
    working: ["Wrote [which part] using {s} {in}.", "Implemented [which feature] using {s} {in}.", "Built [what you built] using {s} {in}."],
  },
  design: {
    familiar: ["Used {s} to create [what you made] {in}.", "Explored {s} while working on [which part] {in}.", "Learned {s} by using it for [which task] {in}."],
    working: ["Created [what you made] using {s} {in}.", "Prepared [which drawings] using {s} {in}.", "Used {s} to [what you did] {in}."],
  },
  office: {
    familiar: ["Used {s} to [what you did] {in}.", "Learned {s} while working on [which task] {in}.", "Explored {s} for [which task] {in}."],
    working: ["Maintained [which records] using {s} {in}.", "Prepared [which reports] using {s} {in}.", "Used {s} to [what you did] {in}."],
  },
  activity: {
    familiar: ["Assisted with {s} for [which work] {in}.", "Learned {s} while working on [which task] {in}.", "Took part in {s} for [which work] {in}."],
    working: ["Handled {s} for [which work] {in}.", "Prepared [which records] for {s} {in}.", "Worked on {s} for [which work] {in}."],
  },
  general: {
    familiar: ["Used {s} to [what you did] {in}.", "Explored {s} for [which task] {in}.", "Learned {s} while working on [which task] {in}."],
    working: ["Worked with {s} on [which feature] {in}.", "Integrated {s} into [which part] {in}.", "Built [what you built] with {s} {in}."],
  },
});

/** "Pvt Ltd", "Private Limited", "LLP", … at the end of a company name: left out of a draft ("at Example Traders"). */
const COMPANY_SUFFIX = /[\s,]+(?:pvt\.?\s*ltd\.?|private\s+limited|ltd\.?|limited|llp|inc\.?|corp\.?)\s*$/i;

/** A name's short form: the part before a " - ", " | ", " – " or ": " suffix, or null when that is still too long (or empty). */
export function shortEntryName(name: string | undefined): string | null {
  const text = (name ?? "").replace(/\s+/g, " ").trim();
  if (!text) return null;
  const head = text
    .split(/\s+[-–—|:]\s+|\s*\|\s*|:\s+/)[0]!
    .replace(COMPANY_SUFFIX, "")
    .trim();
  if (head.length < 2 || head.length > ENTRY_SHORT_MAX) return null;
  // A bracket would read as a placeholder; a name that is only digits or symbols reads badly.
  if (/[[\]]/.test(head) || !/[A-Za-z]/.test(head)) return null;
  return head;
}

type Entry = { where: string; name: string | null; tools: string[]; corpus: string; source: string };

function entryOf(resume: Resume, entry: KnowSuggestionInput["entry"]): Entry | null {
  const skillsListed = resume.skills.flatMap((g) => g.skills).map((s) => s.replace(/\s*\(basic\)\s*$/i, ""));
  if (entry.section === "projects") {
    const p = resume.projects.find((x) => x.id === entry.itemId);
    if (!p) return null;
    const name = shortEntryName(p.name);
    const text = [p.description ?? "", ...p.bullets].join(" ");
    const named = skillsListed.filter((s) => corpusHas(` ${text.toLowerCase()} `, s.toLowerCase()));
    return {
      where: name ? `in ${name}` : "in this project",
      name,
      tools: [...p.techStack, ...named],
      corpus: corpusOf(p),
      source: [p.name, p.role ?? "", text].join(" "),
    };
  }
  const e = resume.experience.find((x) => x.id === entry.itemId);
  if (!e) return null;
  const org = shortEntryName(e.organization);
  const text = e.bullets.join(" ");
  const named = skillsListed.filter((s) => corpusHas(` ${text.toLowerCase()} `, s.toLowerCase()));
  return { where: org ? `at ${org}` : "in this role", name: org, tools: named, corpus: corpusOf(e), source: [e.role, text].join(" ") };
}

/** The skill as safe draft text: one line, no brackets, not a list of alternatives, within a Skills term's limit. */
function cleanSkill(skill: string): string | null {
  const text = skill.replace(/\s+/g, " ").trim();
  if (!text || text.length > USER_SKILL_MAX_CHARS || /[[\]{}<>]/.test(text) || isAlternativesList(text)) return null;
  return text;
}

const lower = (s: string) => ` ${s.toLowerCase()} `;

/** Why a draft fails the honesty checks (the first reason), or null when it passes. */
export function knowSuggestionProblem(text: string, ctx: { skill: string; jobTerm?: string; entryCorpus: string; source: string; extraction?: JobExtraction | null; allowed: readonly string[] }): string | null {
  const slots = findPlaceholders(text);
  if (slots.length !== 1) return "placeholders";
  if (text.length > USER_LINE_MAX_CHARS) return "length";
  // No numbers at all, except inside the skill, the entry's name or a tool it lists ("Fusion 360").
  let bare = text.replace(PLACEHOLDER, " ");
  for (const allowed of [...ctx.allowed].sort((a, b) => b.length - a.length)) bare = bare.split(allowed).join(" ");
  if (/\d/.test(bare)) return "number";
  const corpus = `${ctx.entryCorpus} ${ctx.skill.toLowerCase()}`;
  if (inventedTerms(text, corpus).length > 0) return "invented";
  if (unsupportedInflation(text, ctx.source).length > 0) return "inflation";
  if (unverifiedClaims(text, corpus).length > 0) return "praise";
  const x = ctx.extraction;
  if (x) {
    const own = new Set([termKey(ctx.skill), ...(ctx.jobTerm ? [termKey(ctx.jobTerm)] : [])]);
    const others = jdTermsIn(text, x).filter((t) => !own.has(termKey(t)) && !corpusHas(lower(ctx.entryCorpus), t.toLowerCase()));
    if (others.length > 0) return "jdTerm";
    if (jdListRun(text, x) >= JD_LIST_RUN) return "jdStuffing";
    if (responsibilityLeaks(text, "", ctx.entryCorpus, x.responsibilities).length > 0) return "jdResponsibility";
  }
  return null;
}

const memo = new Map<string, KnowSuggestion[]>();
const MEMO_MAX = 100;

/**
 * 2-3 drafts for the student to pick from (fewer when the checks drop some;
 * none for an unknown entry or an unusable skill). Deterministic, and cached
 * per (entry and its text, skill, level).
 */
export function knowSuggestions(input: KnowSuggestionInput & { jobTerm?: string }): KnowSuggestion[] {
  const skill = cleanSkill(input.skill);
  if (!skill) return [];
  const entry = entryOf(input.resume, input.entry);
  if (!entry) return [];
  const key = JSON.stringify([input.entry.section, input.entry.itemId, entry.corpus, skill, input.jobTerm ?? "", input.level, input.extraction ?? null]);
  const cached = memo.get(key);
  if (cached) return cached;

  const tool = entry.tools.find((t) => termKey(t) !== termKey(skill) && !isAlternativesList(t) && cleanSkill(t) !== null && !/\d/.test(t)) ?? null;
  const out: KnowSuggestion[] = [];
  for (const template of TEMPLATES[kindOf(skill)][input.level]) {
    if (out.length >= KNOW_SUGGESTIONS_MAX) break;
    if (template.includes("{t}") && !tool) continue;
    const text = template.replace("{s}", skill).replace("{t}", tool ?? "").replace("{in}", entry.where);
    const problem = knowSuggestionProblem(text, {
      skill,
      jobTerm: input.jobTerm,
      entryCorpus: entry.corpus,
      source: entry.source,
      extraction: input.extraction,
      allowed: [skill, ...(entry.name ? [entry.name] : []), ...(tool ? [tool] : [])],
    });
    if (problem) continue;
    out.push({ text, placeholder: findPlaceholders(text)[0]!.token });
  }
  if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value!);
  memo.set(key, out);
  return out;
}
