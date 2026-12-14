import type { Resume } from "../schemas/resume";
import { textHasTerm } from "../tailoring/terms";
import { FACT_TERMS } from "./lexicon";
import { TECH_SHAPE, corpusHas, corpusOf, resumeCorpus } from "./never-invent";
import { entryOf } from "./never-drop";
import { PLACEHOLDER } from "./placeholders";
import type { TextEditCore } from "./schema";
import { withoutStatedOutcomes } from "./unverified-outcomes";
import { IRREGULAR, contentKeys, words } from "./word-keys";

/**
 * Rewrite fidelity: a rewrite says the same thing the student wrote, better.
 * Four checks, for analysis and tailoring alike, run in this order (the first
 * that fails names the drop):
 *
 * - toolNotInEntry: a tool or technology added to a bullet or description
 *   must already be in that same entry (its bullets, description or tech
 *   stack). "… using Node.js, Express, and TypeScript" on an internship that
 *   never mentions TypeScript is moved there from another job. The summary and
 *   headline sum up the whole resume, so the whole resume counts for them.
 * - ownershipInflated: a modest "helped / assisted / worked on / contributed
 *   to / supported / part of / involved in / took part / participated /
 *   collaborated" stays modest ("Worked on the order service" -> "Developed
 *   the order service" fails), and "designed / architected / engineered /
 *   from scratch / end-to-end / single-handedly / independently" is added
 *   only when the source already says it ("Built 6 REST endpoints" ->
 *   "Designed and implemented 6 REST APIs" fails; any one in the source allows
 *   the others). "Did" -> "Performed" is fine.
 * - tenseChanged: a bullet or description in the past stays in the past: no
 *   JD-style imperative ("Build reusable …", "Write unit tests …"), and the
 *   present ("Builds", "Building") only for a current entry.
 * - activityChanged (last): the rewrite keeps the original activity. At least 60% of
 *   the content words of `before` (generic verbs such as "made", "worked",
 *   "developed" left out) must still be there, and it may add at most 2
 *   content words that neither `before` nor the entry has ("Helped assemble
 *   and test the prototype" -> "Compiled test data … in MS Excel";
 *   "…, performance data logged in MS Excel").
 *
 * Item fields only (bullets, descriptions, highlights), except the
 * designed/architected rule, which also checks the summary and headline
 * against the whole resume. Skills and tech-stack entries are single terms
 * and are never checked here.
 */

export type FidelityCheck = "toolNotInEntry" | "activityChanged" | "ownershipInflated" | "tenseChanged";
export type FidelityResult = { ok: true } | { ok: false; check: FidelityCheck; found: string[] };

const LIST_TERM_FIELDS = new Set(["skills", "techStack"]);

const isWholeResume = (edit: TextEditCore) => edit.target.section === "summary" || edit.target.section === "personal";

/** Checks one proposal; the first check that fails wins (in the order above). */
export function checkRewriteFidelity(resume: Resume, edit: TextEditCore): FidelityResult {
  const [first] = allFidelityFailures(resume, edit);
  return first ? { ok: false, ...first } : { ok: true };
}

/** Every fidelity check that fails, in order (each run on its own). */
export function allFidelityFailures(resume: Resume, edit: TextEditCore): Array<{ check: FidelityCheck; found: string[] }> {
  if (edit.op === "remove" || LIST_TERM_FIELDS.has(edit.target.field)) return [];
  const out: Array<{ check: FidelityCheck; found: string[] }> = [];
  const fail = (check: FidelityCheck, found: string[]) => {
    if (found.length) out.push({ check, found });
  };
  if (isWholeResume(edit)) {
    fail("ownershipInflated", unsupportedOwnership(edit.after, edit.op === "replace" ? edit.before : "", resumeCorpus(resume)));
    return out;
  }
  const entry = entryOf(resume, edit);
  const entryText = corpusOf(entry);
  const before = edit.op === "replace" ? edit.before : "";
  fail("toolNotInEntry", toolsNotInEntry(resume, edit.after, entryText));
  fail("ownershipInflated", unsupportedOwnership(edit.after, before, before));
  if (!before) return out;
  const tense = tenseChange(before, edit.after, isCurrent(entry));
  fail("tenseChanged", tense ? [tense] : []);
  // A restated result (", reducing execution time from 4 s to 300 ms") isn't new wording.
  fail("activityChanged", activityChanges(before, withoutStatedOutcomes(edit.after, before), entryText));
  return out;
}

// --- toolNotInEntry -------------------------------------------------------

/** The resume's own tools: skills and project tech stacks. */
function resumeTools(resume: Resume): string[] {
  return [...resume.skills.flatMap((g) => g.skills), ...resume.projects.flatMap((p) => p.techStack)]
    .map((t) => t.trim())
    .filter((t) => t.length > 1);
}

/**
 * Tools and technologies in `text` that the entry doesn't name: the resume's
 * skills and tech stacks, FACT_TERMS tools and tech-shaped tokens ("Node.js",
 * "C++"). Plain acronyms ("UI", "API") aren't tools.
 */
export function toolsNotInEntry(resume: Resume, text: string, entryText: string): string[] {
  const clean = text.replace(PLACEHOLDER, " ");
  const lower = corpusOf(clean);
  const candidates = new Set<string>();
  for (const term of [...resumeTools(resume), ...FACT_TERMS]) if (corpusHas(lower, term)) candidates.add(term);
  for (const raw of clean.split(/\s+/)) {
    const word = raw.replace(/^[("'“‘]+|[)"'”’,.!?:;]+$/g, "");
    if (!TECH_SHAPE.test(word) || /^\d/.test(word)) continue;
    for (const part of word.split("/")) if (part.length > 1) candidates.add(part);
  }
  const byLower = new Map<string, string>();
  for (const term of candidates) if (!byLower.has(term.toLowerCase())) byLower.set(term.toLowerCase(), term);
  const found = [...byLower.entries()].filter(([, term]) => !corpusHas(entryText, term) && !textHasTerm(entryText, term));
  // "Node.js" also yields "Node": report the longest spelling only.
  return found.filter(([t]) => !found.some(([o]) => o !== t && o.includes(t))).map(([, term]) => term);
}

// --- activityChanged ------------------------------------------------------

/** Generic action and outcome verbs (as keys): rewording them is fine, they don't name the activity ("Cut" -> "Optimized"). */
const FILLER = new Set(
  [
    "make", "do", "work", "help", "use", "utilize", "utilise", "create", "develop", "build", "write", "perform",
    "implement", "design", "feature", "involve", "part", "take", "assist", "contribute", "support", "participate",
    "collaborate", "handle", "add", "cut", "reduce", "lower", "optimize", "optimise", "improve", "enhance", "increase", "boost", "successfully", "various", "several", "basic", "detailed", "key", "including",
  ].flatMap((w) => contentKeys(`${w} ${w}s ${w}ed ${w}d ${w}ing ${w.replace(/e$/, "")}ing`)),
);

const MIN_KEPT = 0.6;
const MAX_ADDED = 2;

/**
 * Trailing -ing clauses ("…, creating reusable components for responsive
 * interfaces"; also after ";" or a dash, or "by" / "while" + -ing). Stated
 * outcome clauses were already taken out (withoutStatedOutcomes) or cut
 * (trimUnverifiedOutcome).
 */
const ING_CLAUSE = /(?:[,;]|\s[-–—]|\s(?:by|while|thereby))\s+([a-z]+ing\b[^,;]*)/gi;

export function addedClauses(before: string, after: string, entryText: string): string[] {
  const known = new Set([...contentKeys(before), ...contentKeys(entryText)]);
  const found: string[] = [];
  for (const m of after.replace(PLACEHOLDER, " ").matchAll(ING_CLAUSE)) {
    const clause = m[1]!.trim();
    const missing = contentKeys(clause).filter((k) => !FILLER.has(k) && !known.has(k));
    if (missing.length > 0) found.push(`+clause: ${clause}`);
  }
  return found;
}

/**
 * What the rewrite lost or added: empty when it keeps the activity. An added
 * -ing clause must be backed by this entry word for word (any content word
 * neither `before` nor the entry has fails it), however few words it adds.
 */
export function activityChanges(before: string, after: string, entryText: string): string[] {
  const clauses = addedClauses(before, after, entryText);
  if (clauses.length > 0) return clauses;
  const beforeKeys = new Set(contentKeys(before).filter((k) => !FILLER.has(k)));
  const afterKeys = new Set(contentKeys(after).filter((k) => !FILLER.has(k)));
  const known = new Set([...beforeKeys, ...contentKeys(entryText)]);
  const added = [...afterKeys].filter((k) => !known.has(k));
  if (added.length > MAX_ADDED) return added.map((k) => `+${k}`);
  if (beforeKeys.size >= 3) {
    const lost = [...beforeKeys].filter((k) => !afterKeys.has(k));
    if ((beforeKeys.size - lost.length) / beforeKeys.size < MIN_KEPT) return lost.map((k) => `-${k}`);
  }
  return [];
}

// --- ownershipInflated ----------------------------------------------------

const MODEST = /\b(?:help(?:ed|ing|s)?|assist(?:ed|ing|s)?|worked on|working on|contribut(?:ed|ing|es)|support(?:ed|ing|s)?|part of|involved in|took part|taking part|participat(?:ed|ing|es)|collaborat(?:ed|ing|es))\b/gi;
const STRONG = /\b(?:designed|architected|engineered|from scratch|end[- ]to[- ]end|single[- ]handedly|independently|solely)\b/gi;

const phrases = (re: RegExp, text: string) => [...new Set((text.replace(PLACEHOLDER, " ").match(re) ?? []).map((m) => m.toLowerCase().replace(/\s+/g, " ")))];

/**
 * Ownership the new text claims beyond its source: a modest verb of `before`
 * that disappeared (reported as "helped -> …") or a strong one that `source`
 * doesn't have.
 */
export function unsupportedOwnership(after: string, before: string, source: string): string[] {
  const found: string[] = [];
  const modest = phrases(MODEST, before);
  if (modest.length && !phrases(MODEST, after).length) found.push(`${modest[0]} ->`);
  // Any one in the source ("Designed a … component architecture") allows the others, as for leadership verbs.
  if (!phrases(STRONG, source).length) found.push(...phrases(STRONG, after));
  return found;
}

// --- tenseChanged ---------------------------------------------------------

/** Base forms of action verbs a bullet may start with ("Build reusable …"). */
const BASE_VERBS = new Set(
  (
    "build write develop create design implement integrate drive improve maintain collaborate participate optimize optimise " +
    "manage lead test deploy support ensure prepare conduct apply use make work help assist contribute deliver analyze analyse " +
    "perform organize organise enhance migrate fix add own architect engineer automate configure document refactor review " +
    "train mentor coordinate plan research model draw assemble compile streamline reduce increase handle run set launch ship " +
    "translate convert monitor debug resolve establish execute present"
  ).split(" "),
);

type Tense = "past" | "base" | "present" | null;

/** The tense of the first verb in the first two words ("Unit tested …" is past). */
function tenseOf(text: string): Tense {
  const first = words(text).slice(0, 2);
  for (const [i, w] of first.entries()) {
    if (IRREGULAR[w] || (w.endsWith("ed") && w.length > 4)) return "past";
    // Only the very first word can be an imperative or a present form.
    if (i > 0) continue;
    if (BASE_VERBS.has(w)) return "base";
    const stem = w.endsWith("ing") ? [w.slice(0, -3), `${w.slice(0, -3)}e`] : w.endsWith("es") ? [w.slice(0, -1), w.slice(0, -2)] : w.endsWith("s") ? [w.slice(0, -1)] : [];
    if (stem.some((s) => BASE_VERBS.has(s))) return "present";
  }
  return null;
}

const isCurrent = (entry: unknown) =>
  !!entry && typeof entry === "object" && (entry as { dates?: { current?: boolean } }).dates?.current === true;

/** The new tense when a past bullet turns imperative, or present on an entry that has ended. */
export function tenseChange(before: string, after: string, current: boolean): string | null {
  if (tenseOf(before) !== "past") return null;
  const tense = tenseOf(after);
  if (tense === "base") return `imperative "${words(after)[0]}"`;
  if (tense === "present" && !current) return `present "${words(after)[0]}"`;
  return null;
}
