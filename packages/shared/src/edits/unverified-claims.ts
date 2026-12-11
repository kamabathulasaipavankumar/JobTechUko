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

/** Inflation verbs in `text` (lowercased matches), managing a technical thing excepted. */
export function inflationVerbs(text: string): string[] {
  const lower = text.toLowerCase();
  const found = [...lower.matchAll(INFLATION)].filter((m) => {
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
