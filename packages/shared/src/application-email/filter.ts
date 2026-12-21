import { normalizeDashes, plainVerbs } from "../edits/dashes";
import { CLICHE_TERMS } from "../edits/lexicon";
import { corpusHas, inventedFindings, resumeCorpus } from "../edits/never-invent";
import { PLACEHOLDER } from "../edits/placeholders";
import type { TextEditCore } from "../edits/schema";
import { unsupportedInflation, unverifiedClaims } from "../edits/unverified-claims";
import { trimUnverifiedOutcome } from "../edits/unverified-outcomes";
import type { Resume } from "../schemas/resume";
import { jdSkillsNotInResume } from "../tailoring/filter";
import type { JobExtraction } from "../tailoring/job";
import { companyMention } from "./company";
import { MODEL_LINES } from "./schema";

/**
 * The application email's body sentences are checked like a summary rewrite:
 * against the WHOLE resume, with the same rules as tailoring, so the email
 * says nothing the resume doesn't.
 */
export const EMAIL_DROP_REASONS = [
  "closing", // a greeting, sign-off or "resume attached" line: code writes those
  "placeholder", // "[X]", "[company]": nothing to fill in an email
  "contact", // an address, link or phone number: the signature is code
  "tooLong",
  "outcome", // only an unstated outcome (a cut clause alone is counted in `cut`)
  "cliche",
  "neverInvent", // numbers, years, tools, names, fact terms the resume doesn't have
  "praise",
  "inflation", // led / drove / spearheaded …
  "jdSkill", // a job-post skill the resume never mentions
] as const;
export type EmailDropReason = (typeof EMAIL_DROP_REASONS)[number];

export type EmailLineDrop = {
  reason: EmailDropReason;
  /** What fired. CONTENT: eval reports and tests only, never logs or storage. */
  terms: string[];
};

export type FilteredLines = {
  lines: string[];
  dropped: EmailLineDrop[];
  /** Lines kept after an unstated outcome clause was cut. */
  cut: number;
  /** Enough kept to send (MODEL_LINES.min); otherwise the template is used. */
  enough: boolean;
};

export const LINE_MAX = 300;

const CLOSING =
  /^(?:dear\b|hi\b|hello\b|respected\b|regards\b|warm regards\b|best regards\b|sincerely\b|yours\b|thanks\s*(?:and|&)\s*regards\b)|\b(?:resume|cv|résumé)\s+(?:is\s+)?attached\b|\battached\s+(?:is\s+)?(?:my\s+)?(?:resume|cv|résumé)\b|\bfind\s+(?:my\s+)?(?:resume|cv|résumé)?\s*attached\b|\bplease\s+find\s+attached\b/i;
const CONTACT = /\S+@\S+\.\S+|\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]+\.(?:com|in|io|dev|org|net|co)\b(?:\/\S*)?|(?:\+?\d[\d\s-]{8,}\d)/i;

/** Words the email may use beyond the resume: the job's role and place. Company names are checked separately. Never numbers. */
function allowedWords(extraction: JobExtraction | null): string {
  const words = [extraction?.role, extraction?.location].filter(Boolean).join(" ");
  return words ? ` ${normalizeDashes(words).toLowerCase().replace(/\d+/g, " ")} ` : "";
}

const unhyphen = (s: string) => s.replace(/-/g, " ");
function clichesIn(text: string, corpus: string): string[] {
  const lower = ` ${unhyphen(text.toLowerCase())} `;
  const known = unhyphen(corpus);
  return CLICHE_TERMS.filter((term) => corpusHas(lower, unhyphen(term)) && !corpusHas(known, unhyphen(term)));
}

// Match the qualified phrase within one resume field. A modifier elsewhere
// (e.g. "strong SQL") is not evidence for the same claim about Java.
export function unsupportedIntensity(text: string, corpus: string): string[] {
  const claim = text.toLowerCase().replace(/[.!?]+$/, "");
  const unsupported: string[] = [];
  for (const match of claim.matchAll(/\b(?:extensive|regularly|deep|strong|expert|highly)\b/g)) {
    const after = claim.slice(match.index);
    // A final modifier or predicate ("my Java skills are strong") needs its subject.
    const phrase = after === match[0] || (match[0] === "regularly" && match.index > 2) || /\b(?:is|are|was|were)\s+$/.test(claim.slice(0, match.index))
      ? claim.replace(/^(?:my|the)\s+/, "") : after;
    if (!corpusHas(corpus, phrase)) unsupported.push(match[0]);
  }
  return unsupported;
}

/** One sentence: null when it passes (possibly with an outcome clause cut), or why it fails. */
function checkLine(resume: Resume, corpus: string, allowed: string, extraction: JobExtraction | null, line: string): { text: string; cut: boolean } | EmailLineDrop {
  let text = plainVerbs(normalizeDashes(line).replace(/\s+/g, " ").trim(), null);
  if (CLOSING.test(text)) return { reason: "closing", terms: [] };
  const blanks = text.match(PLACEHOLDER);
  if (blanks) return { reason: "placeholder", terms: blanks };
  const contact = CONTACT.exec(text);
  if (contact) return { reason: "contact", terms: [contact[0]] };
  if (text.length > LINE_MAX) return { reason: "tooLong", terms: [] };

  // Cut an outcome the resume doesn't state, then check what's left (as the suggestion filter does).
  const edit: Extract<TextEditCore, { op: "replace" }> = { op: "replace", target: { section: "summary", field: "summary" }, before: "", after: text, reason: "email" };
  const trim = trimUnverifiedOutcome(resume, edit);
  if (trim.status === "empty") return { reason: "outcome", terms: [] };
  const cut = trim.status === "cut";
  text = trim.edit.after;

  const cliches = clichesIn(text, corpus);
  if (cliches.length) return { reason: "cliche", terms: cliches };
  const company = companyMention(text, extraction?.company);
  if (company.partial) return { reason: "neverInvent", terms: ["partial company name"] };
  const invented = inventedFindings(text, corpus + allowed + " " + company.name.toLowerCase().replace(/\d/g, " "));
  if (invented.length) return { reason: "neverInvent", terms: invented.map((f) => f.value) };
  const praise = unverifiedClaims(text, corpus);
  if (praise.length) return { reason: "praise", terms: praise };
  const inflation = [...unsupportedInflation(text, corpus), ...unsupportedIntensity(text, corpus)];
  if (inflation.length) return { reason: "inflation", terms: inflation };
  const jdSkills = extraction ? jdSkillsNotInResume(resume, text, extraction) : [];
  if (jdSkills.length) return { reason: "jdSkill", terms: jdSkills };
  return { text, cut };
}

/**
 * Filters the model's body sentences. A failing sentence is dropped (never
 * rewritten); at most MODEL_LINES.max are kept, and fewer than
 * MODEL_LINES.min kept means the template is used instead.
 */
export function filterEmailLines(resume: Resume, lines: readonly string[], extraction: JobExtraction | null): FilteredLines {
  const corpus = resumeCorpus(resume);
  const allowed = allowedWords(extraction);
  const kept: string[] = [];
  const dropped: EmailLineDrop[] = [];
  let cut = 0;
  for (const line of lines) {
    if (!line.trim()) continue;
    const result = checkLine(resume, corpus, allowed, extraction, line);
    if ("reason" in result) dropped.push(result);
    else if (!kept.includes(result.text)) {
      kept.push(result.text);
      if (result.cut) cut++;
    }
  }
  const shown = kept.slice(0, MODEL_LINES.max);
  return { lines: shown, dropped, cut, enough: shown.length >= MODEL_LINES.min };
}
