import type { Resume } from "../schemas/resume";
import { EDUCATION_LEVEL_LABEL, EXPERIENCE_TYPE_LABEL } from "../format/resume-format";
import { normalizeDashes } from "./dashes";
import { termAlternatives, termVariants, textHasTerm } from "../tailoring/terms";
import { FACT_TERMS } from "./lexicon";
import { PLACEHOLDER } from "./placeholders";
import type { TextEditCore } from "./schema";
import { unstatedYears } from "./years-claims";

/**
 * Code-level "never invent" check for AI change proposals. A proposal may
 * rephrase or restructure what the resume already says, and may use
 * placeholders like "[X]%" or "[N]" where a number would help. It is rejected
 * if its new text introduces anything that looks like a new fact:
 * - a number (metrics, dates, years, counts) not already in the resume
 * - a years claim the resume doesn't make in the same form: "3 years" or "3+ years"
 *   when it says "about 3 years" (years-claims.ts)
 * - an organization / degree / tool look-alike: a capitalized word mid-sentence,
 *   an acronym, or a tech-shaped token (Node.js, C++, CI/CD) not in the resume
 * - a known skill, degree or employer term (FACT_TERMS) not in the resume
 * - for skills/tech stack additions: an entry the resume doesn't mention anywhere
 * Deliberately conservative: a rejected good suggestion costs little; an
 * invented fact on a resume costs a lot. Rejections are counted (not logged)
 * so the rules can be tuned.
 */

/**
 * Which sub-check found an invented value (counted per analysis, so the term
 * rules can be tuned):
 * - number: a number not in the resume
 * - techShape: a tech-shaped token (Node.js, C++, CI/CD)
 * - acronym: an all-caps token (AWS, SQL, IIT)
 * - properNoun: a capitalized word mid-sentence
 * - factTerm: a FACT_TERMS skill / degree / employer the token rules missed
 *   (lowercase "docker", "machine learning"): what only the lexicon catches
 * - skillNotInResume: a skills / tech-stack entry the resume doesn't mention
 */
export const NEVER_INVENT_CHECKS = ["number", "techShape", "acronym", "properNoun", "factTerm", "skillNotInResume"] as const;
export type NeverInventCheck = (typeof NEVER_INVENT_CHECKS)[number];
export type NeverInventCounts = Record<NeverInventCheck, number>;
export const emptyNeverInventCounts = (): NeverInventCounts =>
  Object.fromEntries(NEVER_INVENT_CHECKS.map((c) => [c, 0])) as NeverInventCounts;

/** One invented value and the sub-check that found it. */
export type InventedFinding = { check: NeverInventCheck; value: string };

/**
 * `number`: a new number; `term`: a new skill, organization, degree or tool
 * look-alike. `checks`: every sub-check that fired (each once).
 */
export type NeverInventResult =
  | { ok: true }
  | { ok: false; reason: "number" | "term"; found: string[]; checks: NeverInventCheck[] };

export const NUMBER = /\d+(?:[.,]\d+)*/g;

/** Every string in the resume, lowercased and space-joined (the "facts" the AI may reuse). */
export function resumeCorpus(resume: Resume): string {
  return corpusOf(resume);
}

/** Every string (and number) inside `value`, lowercased and space-joined. */
/** Keys that never hold text the student sees on their resume: ids, the schema version, and `meta` (template, order, style). */
const HIDDEN_KEYS: ReadonlySet<string> = new Set(["id", "schemaVersion", "meta"]);
/** Enum keys: their values are internal ("class_12"); the resume shows a label instead. */
const ENUM_KEYS: ReadonlySet<string> = new Set(["level", "type"]);
/** Each enum value as the resume shows it ("" = not shown: a percentage is just "92.4%"). */
const SHOWN_AS: Readonly<Record<string, string>> = Object.freeze({
  ...EDUCATION_LEVEL_LABEL,
  ...EXPERIENCE_TYPE_LABEL,
  cgpa: "CGPA",
  percentage: "",
  grade: "Grade",
});

/**
 * The text of a resume (or one entry, or a string) as the student sees it,
 * lowercased: every user-visible field, enum values as their labels
 * ("class_12" -> "Class XII"), never ids ("edu-1"), `schemaVersion` or `meta`.
 * So "12" or "1" in a proposal isn't "stated" just because an id or an enum
 * holds the digit.
 */
export function corpusOf(value: unknown): string {
  const parts: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === "string") parts.push(value);
    else if (typeof value === "number") parts.push(String(value));
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === "object") {
      for (const [key, child] of Object.entries(value)) {
        if (HIDDEN_KEYS.has(key)) continue;
        if (ENUM_KEYS.has(key) && typeof child === "string") {
          const label = SHOWN_AS[child];
          if (label) parts.push(label);
          continue;
        }
        walk(child);
      }
    }
  };
  walk(value);
  return ` ${normalizeDashes(parts.join(" \n ")).toLowerCase()} `;
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Whole-term match in the corpus (term boundaries: not a letter/digit on either side). */
export function corpusHas(corpus: string, term: string): boolean {
  const t = term.toLowerCase().trim();
  if (!t) return true;
  return new RegExp(`(^|[^a-z0-9])${escapeRe(t)}($|[^a-z0-9])`).test(corpus);
}

export function corpusNumbers(corpus: string): Set<string> {
  return new Set((corpus.match(NUMBER) ?? []).map((n) => n.replace(/,/g, "")));
}

export function isSentenceStart(words: string[], i: number): boolean {
  if (i === 0) return true;
  // Separators count too: a headline like "B.Tech CSE student · Aspiring developer" or "… | Backend".
  return /[.!?:;•·|\-–—]$/.test(words[i - 1]!);
}

export const TECH_SHAPE = /^[A-Za-z][A-Za-z0-9]*([.+#/][A-Za-z0-9+#]*)+$|^[A-Za-z]+[+#]+$/;
export const ACRONYM = /^[A-Z][A-Z0-9&]{1,}s?$/;

/** Words in `text` that look like new facts against `corpus`. */
export function inventedTerms(text: string, corpus: string): string[] {
  return [...new Set(inventedFindings(text, corpus).map((f) => f.value))];
}

/**
 * Does the resume (its lowercase corpus) support `term` the way the job
 * matcher reads it? Every alternative of a slash / comma / "or" term must be
 * there in some spelling ("HTML/CSS" by "HTML5, CSS3"; TERM_ALIASES), longest
 * name first ("React" isn't found inside "React Testing Library"). Spellings
 * of 1-2 letters ("TS", "JS") don't count against a lowercase corpus.
 */
export function corpusSupportsTerm(corpus: string, term: string): boolean {
  const alternatives = termAlternatives(term);
  return alternatives.every(
    (alt) => textHasTerm(corpus, alt) || termVariants(alt).some((v) => v.replace(/[^a-z0-9]/g, "").length > 2 && corpusHas(corpus, v)),
  );
}

/** Like inventedTerms, with the sub-check that found each value (reported once, by the first check, in this order). */
export function inventedFindings(text: string, corpus: string): InventedFinding[] {
  // Keyed case-insensitively: "Google" caught as a proper noun isn't counted again as a fact term.
  const found = new Map<string, InventedFinding>();
  const add = (value: string, check: NeverInventCheck) => {
    const key = value.toLowerCase();
    if (!found.has(key)) found.set(key, { value, check });
  };
  const clean = text.replace(PLACEHOLDER, " ");

  // 1. Numbers: every number must already appear in the resume.
  const known = corpusNumbers(corpus);
  for (const n of clean.match(NUMBER) ?? []) {
    if (!known.has(n.replace(/,/g, ""))) add(n, "number");
  }
  // 1b. Years claims: the resume's own words, qualifier included ("about 3 years" never becomes "3 years" or "3+ years").
  for (const claim of unstatedYears(clean, corpus)) add(claim, "number");

  // 2. Proper-noun, acronym and tech-shaped tokens (as written).
  const words = clean.split(/\s+/).filter(Boolean);
  words.forEach((raw, i) => {
    const word = raw.replace(/^[("'“‘]+|[)"'”’,.!?:;]+$/g, "");
    if (!word || /^\d/.test(word)) return;
    const check: NeverInventCheck | null = TECH_SHAPE.test(word)
      ? "techShape"
      : ACRONYM.test(word)
        ? "acronym"
        : /^[A-Z]/.test(word) && !isSentenceStart(words, i) && word !== "I"
          ? "properNoun"
          : null;
    if (!check) return;
    const singular = word.replace(/s$/, "");
    if (!corpusHas(corpus, word) && !corpusHas(corpus, singular) && !corpusSupportsTerm(corpus, word)) add(word, check);
  });

  // 3. Known skill / degree / employer terms the token rules missed (lowercase, multi-word).
  const lower = ` ${clean.toLowerCase()} `;
  const tokens = ` ${[...found.keys()].join(" \n ")} `; // "vue" inside "Vue.js" was already found
  for (const term of FACT_TERMS) {
    if (corpusHas(lower, term) && !corpusHas(corpus, term) && !corpusHas(tokens, term) && !corpusSupportsTerm(corpus, term)) add(term, "factTerm");
  }

  return [...found.values()];
}

/** Checks one proposal against the resume it applies to. */
export function checkNeverInvent(
  resume: Resume,
  edit: TextEditCore & { id?: string },
  { allow }: { allow?: string } = {},
): NeverInventResult {
  if (edit.op === "remove") return { ok: true };
  // `allow`: extra words this proposal may use (tailoring: the role title in a headline). Never numbers.
  const extra = allow ? ` ${normalizeDashes(allow).toLowerCase().replace(NUMBER, " ")} ` : "";
  const corpus = resumeCorpus(resume) + extra;
  const found = inventedFindings(edit.after, corpus);

  // A new skill / tech-stack entry must already be mentioned somewhere in the resume.
  const isSkillList =
    (edit.target.section === "skills" && edit.target.field === "skills") ||
    (edit.target.section === "projects" && edit.target.field === "techStack");
  const entry = edit.after.replace(PLACEHOLDER, "").trim();
  if (isSkillList && !corpusHas(corpus, entry) && !corpusSupportsTerm(corpus, entry)) {
    found.push({ value: edit.after, check: "skillNotInResume" });
  }

  if (found.length === 0) return { ok: true };
  const reason = found.some((f) => f.check === "number") ? "number" : "term";
  return {
    ok: false,
    reason,
    found: [...new Set(found.map((f) => f.value))],
    checks: NEVER_INVENT_CHECKS.filter((c) => found.some((f) => f.check === c)),
  };
}
