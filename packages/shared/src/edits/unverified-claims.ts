import type { Resume } from "../schemas/resume";
import { PRAISE_TERMS } from "./lexicon";
import { entryOf } from "./never-drop";
import { corpusHas, corpusOf, resumeCorpus } from "./never-invent";
import { PLACEHOLDER } from "./placeholders";
import type { TextEditCore } from "./schema";

/**
 * "No unverifiable praise": a proposal may not add a PRAISE_TERMS phrase
 * ("proven ability", "expert", "high-traffic", "industry-leading", ...) unless
 * the resume already uses it. Such claims aren't facts the never-invent check
 * sees (no number, no proper noun), but they overstate what the student wrote.
 * Hyphens count as spaces, so "large scale" and "large-scale" match alike.
 */
export type UnverifiedClaimResult = { ok: true } | { ok: false; found: string[] };

const unhyphen = (s: string) => s.replace(/[-‐‑–]/g, " ");

/** PRAISE_TERMS phrases in `text` that `corpus` (lowercased) doesn't contain. */
export function unverifiedClaims(text: string, corpus: string): string[] {
  const lower = ` ${unhyphen(text.replace(PLACEHOLDER, " ").toLowerCase())} `;
  const known = unhyphen(corpus);
  return PRAISE_TERMS.filter((term) => corpusHas(lower, unhyphen(term)) && !corpusHas(known, unhyphen(term)));
}

/**
 * Leadership / ownership verbs ("drove", "led", "spearheaded", "owned",
 * "headed", "managed", "architected", "championed", any form). Adding one
 * turns "Migrated 30 modules" into "Drove TypeScript adoption by migrating 30
 * modules": a role the student never claimed. Not flagged: "data-driven" /
 * "test-driven", "leading to" (an outcome, cut elsewhere), "architecture",
 * managing a technical thing ("managed app state with Redux") and
 * "management" unless it's of people or projects ("user management screens").
 */
const INFLATION = new RegExp(
  [
    String.raw`(?<![-\w])(?:drove|drives?|driving|driven)\b`,
    String.raw`\b(?:led|leads?|leading)\b(?!\s+to\b)`,
    String.raw`\bspearhead(?:ed|ing|s)?\b`,
    String.raw`\b(?:owned|owning|owns|ownership)\b`,
    String.raw`\b(?:headed|heading\s+up|heads\s+up)\b`,
    String.raw`\b(?:managed|manages?|managing|(?:project|team|people|product|stakeholder)\s+management)\b`,
    String.raw`\barchitect(?:ed|ing|s)?\b`,
    String.raw`\bchampion(?:ed|ing|s)?\b`,
  ].join("|"),
  "gi",
);

/** Technical things one "manages" (no leadership claim): checked in the words around the verb. */
const MANAGED_THING = /\b(?:state|data|cache|caching|memory|dependenc(?:y|ies)|packages?|files?|sessions?|config(?:uration)?s?|content|inventory|errors?|forms?|routes?|routing|assets?|secrets?|tokens?|versions?)\b/;

/**
 * Nouns spelled like the verbs, by the word before them: "placement drives",
 * "a blood donation drive", "Google Drive", "sales leads". Only "drive(s)"
 * and "lead(s)": "drove", "led" and "driving" are verbs anywhere (except the
 * cases in nounUse).
 */
const NOUN_BEFORE: Readonly<Record<string, ReadonlySet<string>>> = Object.freeze({
  drive: new Set([
    "placement", "recruitment", "hiring", "campus", "pool", "walk-in", "off-campus", "on-campus", "interview",
    "donation", "blood", "awareness", "cleanliness", "cleanup", "clean-up", "plantation", "tree", "fund", "fundraising",
    "fund-raising", "vaccination", "enrolment", "enrollment", "membership", "registration", "collection", "food", "book",
    "clothes", "relief", "literacy", "signature", "sports", "hard", "disk", "flash", "usb", "pen", "google", "test", "road",
  ]),
  lead: new Set(["sales", "qualified", "potential", "new", "business", "customer", "marketing", "inbound", "outbound", "hot"]),
});
/** Words after which "drives" / "leads" is a plural noun: determiners, quantifiers, prepositions. */
const BEFORE_PLURAL_NOUN = new Set([
  "the", "these", "those", "all", "many", "several", "multiple", "various", "some", "few", "two", "three", "four", "five",
  "of", "for", "in", "during", "across", "at", "from", "between", "such", "our", "their", "its", "his", "her", "my",
]);
/** Things a "driving …" phrase names (no leadership claim). */
const DRIVING_NOUN = /^\s+(?:licen[cs]e|school|test|range|simulator|cycle)\b/;
/** "LED", "LEDs" as written, or "led" before a lighting word: the light, not the verb. */
const LED_NOUN = /^\s*(?:-\s*based|strips?|lights?|lighting|matri(?:x|ces)|displays?|bulbs?|panels?|screens?|drivers?|indicators?|arrays?|cubes?|lamps?|tvs?)\b/i;

/** True when this match is a noun, not the verb (see NOUN_BEFORE, BEFORE_PLURAL_NOUN, DRIVING_NOUN, LED_NOUN). */
function nounUse(text: string, lower: string, word: string, index: number): boolean {
  const after = lower.slice(index + word.length, index + word.length + 25);
  if (word === "led" || word === "leds") return /^LEDs?$/.test(text.slice(index, index + word.length)) || LED_NOUN.test(after);
  if (word === "driving") return DRIVING_NOUN.test(after);
  const stem = word.replace(/s$/, "");
  if (stem !== "drive" && stem !== "lead") return false;
  // The word just before, in the same sentence ("portal. Drives adoption" has none: a verb).
  const prev = /([a-z0-9][a-z0-9-]*)\s+$/.exec(lower.slice(Math.max(0, index - 40), index))?.[1];
  if (!prev) return false;
  if (NOUN_BEFORE[stem]!.has(prev)) return true;
  // A plural after a determiner, a number or an -ing verb is the object, not the verb: "tracking drives", "two leads".
  return word.endsWith("s") && (BEFORE_PLURAL_NOUN.has(prev) || /^\d+$/.test(prev) || /[a-z]{3,}ing$/.test(prev));
}

/**
 * Inflation verbs in `text` (lowercased matches): managing a technical thing
 * and the nouns spelled like the verbs ("placement drives", "LED strip",
 * "driving licence") excepted.
 */
export function inflationVerbs(text: string): string[] {
  const lower = text.toLowerCase();
  const found = [...lower.matchAll(INFLATION)].filter((m) => {
    if (nounUse(text, lower, m[0], m.index)) return false;
    if (!/^manag(?:ed|es?|ing)$/.test(m[0])) return true;
    const around = lower.slice(Math.max(0, m.index - 25), m.index + m[0].length + 30);
    return !MANAGED_THING.test(around);
  });
  return [...new Set(found.map((m) => m[0].replace(/\s+/g, " ")))];
}

/**
 * Inflation verbs the new text adds when its source states none: the text it
 * rewrites for a bullet or description, the whole resume for the summary and
 * headline. Any one in the source ("Led the migration") allows the others.
 */
export function unsupportedInflation(text: string, source: string): string[] {
  if (inflationVerbs(source).length > 0) return [];
  return inflationVerbs(text.replace(PLACEHOLDER, " "));
}

/**
 * Checks one proposal's new text: praise against the whole resume, and
 * leadership verbs against its entry (skills and tech-stack entries are single
 * terms and only get the praise check). Removals add nothing.
 */
export function checkUnverifiedClaims(resume: Resume, edit: TextEditCore & { id?: string }): UnverifiedClaimResult {
  if (edit.op === "remove") return { ok: true };
  const found = unverifiedClaims(edit.after, resumeCorpus(resume));
  const { section, field } = edit.target;
  if (field !== "skills" && field !== "techStack") {
    const source =
      section === "summary" || section === "personal" ? resumeCorpus(resume) : edit.op === "replace" ? edit.before : corpusOf(entryOf(resume, edit));
    found.push(...unsupportedInflation(edit.after, source));
  }
  return found.length ? { ok: false, found } : { ok: true };
}
