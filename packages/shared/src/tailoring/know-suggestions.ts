import { isPractice } from "./classify";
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
 * - the chosen entry: one tool it already lists (a project's tech stack, or a
 *   resume skill its bullets name). Never the entry's name: the line is added
 *   under that entry, so "at Example Tech" would repeat it.
 * - the level: Familiar gets soft verbs (Explored, Used, at most one
 *   Learned … while), Working gets doing verbs (Built, Integrated,
 *   Implemented, Wrote; never Learned).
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

/** Template kinds: the tech categories of `skillCategory`, plus non-IT ones (CAD and design, office and accounts, an activity like "GST filing") and a generic fallback. */
type Kind = SkillCategory | "practice" | "design" | "office" | "activity" | "general";

const DESIGN = /autocad|solidworks|catia|\bcreo\b|fusion 360|revit|staad|ansys|\bnx\b|sketchup|canva|photoshop|illustrator|coreldraw|indesign|\bfigma\b|premiere|after effects|blender/i;
const OFFICE = /\btally\b|\bgst\b|\bexcel\b|\bms office\b|\bword\b|powerpoint|\bsap\b|quickbooks|zoho|\bbusy\b|google sheets|\baccounting\b|bookkeeping|\btds\b/i;

function kindOf(skill: string): Kind {
  if (isPractice(skill)) return "practice";
  const words = skill.trim().split(/\s+/);
  // "GST filing", "Bookkeeping", "Payroll processing": something one does, not a tool one uses.
  if (words.length > 1 && /ing$/i.test(words[words.length - 1]!) && !/\bengineering$/i.test(skill)) return "activity";
  if (DESIGN.test(skill)) return "design";
  if (OFFICE.test(skill)) return "office";
  return skillCategory(skill) ?? "general";
}

/**
 * One template: `{s}` the skill, `{t}` a tool the entry already lists (the
 * template is skipped without one), and exactly one [placeholder]. "Learned"
 * appears at most once per set, and only for Familiar (a unit test checks).
 */
type Template = string;

export const KNOW_TEMPLATES: Readonly<Record<Kind, Readonly<Record<KnowSuggestionLevel, readonly Template[]>>>> = Object.freeze({
  practice: {
    familiar: ["Explored {s} for [which feature].", "Practised {s} while working on [which part].", "Learned about {s} through [which task]."],
    working: ["Worked on {s} for [which feature].", "Applied {s} to [which part].", "Contributed to {s} for [which feature]."],
  },
  testing: {
    familiar: ["Explored {s} by writing tests for [which feature].", "Used {s} to test [which feature].", "Learned {s} while testing [which part]."],
    working: ["Wrote {s} tests for [which feature].", "Tested [which feature] with {s}.", "Set up {s} tests for the {t} code of [which part]."],
  },
  tools: {
    familiar: ["Used {s} to [what you did].", "Explored {s} while setting up [which part].", "Learned {s} by using it for [which task]."],
    working: ["Set up {s} for [which part].", "Integrated {s} into [which workflow].", "Used {s} with {t} to [what you did]."],
  },
  cloud: {
    familiar: ["Explored {s} by deploying [which part].", "Used {s} for [which part].", "Learned {s} while deploying [which part]."],
    working: ["Deployed [which part] on {s}.", "Set up {s} for [which service].", "Integrated {s} with the {t} code for [which part]."],
  },
  data: {
    familiar: ["Used {s} to analyse [which data].", "Explored {s} on [which data].", "Learned {s} while working with [which data]."],
    working: ["Analysed [which data] with {s}.", "Built [what you built] with {s}.", "Used {s} with {t} to [what you did]."],
  },
  database: {
    familiar: ["Used {s} to store [which data].", "Explored {s} by writing queries for [which feature].", "Learned {s} while working on [which feature]."],
    working: ["Wrote {s} queries for [which feature].", "Created {s} tables for [which feature].", "Integrated {s} with {t} for [which feature]."],
  },
  backend: {
    familiar: ["Explored {s} by building [which endpoint].", "Used {s} in [which feature].", "Learned {s} while working on [which feature]."],
    working: ["Built [which endpoints] with {s}.", "Implemented [which feature] with {s}.", "Integrated {s} with {t} for [which feature]."],
  },
  frontend: {
    familiar: ["Used {s} in [which screen].", "Explored {s} by building [which screen].", "Learned {s} while working on [which screen]."],
    working: ["Built [which screens] with {s}.", "Implemented [which feature] with {s}.", "Integrated {s} with {t} for [which feature]."],
  },
  language: {
    familiar: ["Used {s} for [which task].", "Explored {s} by writing [which part].", "Learned {s} while working on [which feature]."],
    working: ["Wrote [which part] using {s}.", "Implemented [which feature] using {s}.", "Built [what you built] using {s}."],
  },
  design: {
    familiar: ["Used {s} to create [what you made].", "Explored {s} while working on [which part].", "Learned {s} by using it for [which task]."],
    working: ["Created [what you made] using {s}.", "Prepared [which drawings] using {s}.", "Used {s} to [what you did]."],
  },
  office: {
    familiar: ["Used {s} to [what you did].", "Explored {s} for [which task].", "Learned {s} while working on [which task]."],
    working: ["Maintained [which records] using {s}.", "Prepared [which reports] using {s}.", "Used {s} to [what you did]."],
  },
  activity: {
    familiar: ["Assisted with {s} for [which work].", "Took part in {s} for [which work].", "Learned {s} while working on [which task]."],
    working: ["Handled {s} for [which work].", "Prepared [which records] for {s}.", "Worked on {s} for [which work]."],
  },
  general: {
    familiar: ["Used {s} to [what you did].", "Explored {s} for [which task].", "Learned {s} while working on [which task]."],
    working: ["Worked with {s} on [which feature].", "Integrated {s} into [which part].", "Built [what you built] with {s}."],
  },
});

type Entry = { tools: string[]; corpus: string; source: string };

function entryOf(resume: Resume, entry: KnowSuggestionInput["entry"]): Entry | null {
  const skillsListed = resume.skills.flatMap((g) => g.skills).map((s) => s.replace(/\s*\(basic\)\s*$/i, ""));
  const namedIn = (text: string) => skillsListed.filter((s) => corpusHas(` ${text.toLowerCase()} `, s.toLowerCase()));
  if (entry.section === "projects") {
    const p = resume.projects.find((x) => x.id === entry.itemId);
    if (!p) return null;
    const text = [p.description ?? "", ...p.bullets].join(" ");
    return { tools: [...p.techStack, ...namedIn(text)], corpus: corpusOf(p), source: [p.name, p.role ?? "", text].join(" ") };
  }
  const e = resume.experience.find((x) => x.id === entry.itemId);
  if (!e) return null;
  const text = e.bullets.join(" ");
  return { tools: namedIn(text), corpus: corpusOf(e), source: [e.role, text].join(" ") };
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
  // No numbers at all, except inside the skill or a tool the entry lists ("Fusion 360").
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
  for (const template of KNOW_TEMPLATES[kindOf(skill)][input.level]) {
    if (out.length >= KNOW_SUGGESTIONS_MAX) break;
    if (template.includes("{t}") && !tool) continue;
    const text = template.replace("{s}", skill).replace("{t}", tool ?? "");
    const problem = knowSuggestionProblem(text, {
      skill,
      jobTerm: input.jobTerm,
      entryCorpus: entry.corpus,
      source: entry.source,
      extraction: input.extraction,
      allowed: [skill, ...(tool ? [tool] : [])],
    });
    if (problem) continue;
    out.push({ text, placeholder: findPlaceholders(text)[0]!.token });
  }
  if (memo.size >= MEMO_MAX) memo.delete(memo.keys().next().value!);
  memo.set(key, out);
  return out;
}
