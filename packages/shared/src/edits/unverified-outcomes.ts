import type { Resume } from "../schemas/resume";
import { entryOf } from "./never-drop";
import { NUMBER, corpusNumbers, corpusOf, resumeCorpus } from "./never-invent";
import { PLACEHOLDER } from "./placeholders";
import type { TextEditCore } from "./schema";

/**
 * "No unverified outcomes": an AI rewrite may describe what the student did,
 * but not claim a result the resume doesn't state. Models like to append one
 * (", enabling real-time transaction matching", ", improving dashboard
 * responsiveness"). Such a TRAILING clause is cut, and the rest of the
 * suggestion is kept. Only a clause that starts after a boundary counts:
 * - a comma, semicolon or dash + an -ing outcome verb (enabling, improving,
 *   increasing, ensuring, streamlining, reducing, boosting, enhancing,
 *   driving, optimizing/optimising, adhering, applying, delivering,
 *   demonstrating, showcasing) or "resulting in" / "leading to"
 *   (optionally after "thereby" / "thus" / "in turn")
 * - "to" + the base form ("to improve"; a short ", designed to improve …"
 *   goes with it), "which" + a finite form ("which enabled")
 * - "and" + an -ing outcome verb, after an earlier comma in the sentence
 *   (", supporting ~300 orders and improving reliability")
 * The same verbs elsewhere ("Improved X by caching" at the start) are the
 * student's own action and are never touched.
 * A clause is kept when the source already states that outcome: a verb of the
 * same family appears in it, every key content word of the clause does too
 * ("reduced load time" supports ", reducing load time by [X]%"), and so does
 * every number; or it restates a measured change of the source with a verb
 * of the same family (", reducing execution time from 4 s to 300 ms" from
 * "Cut a slow report query from 4s to 300ms"; number and unit compare with
 * or without a space). A number alone never supports a clause: ", enhancing
 * accessibility for 40 agents" is cut from "… used by 40 agents". The source
 * is the text being rewritten (one bullet or description, not the other
 * bullets of the entry); for the summary and headline, which sum up the whole
 * resume, it is the whole resume.
 * Placeholders don't make a clause verified: "[X]%" on an outcome the resume
 * never mentions still invites a made-up number.
 */

const ING =
  "enabling|improving|increasing|ensuring|streamlining|reducing|boosting|enhancing|driving|optimi[sz]ing|adhering|applying|delivering|demonstrating|showcasing";
const BASE = "enable|improve|increase|ensure|streamline|reduce|boost|enhance|drive|optimi[sz]e";
const FINITE =
  "enable[sd]|improve[sd]|increase[sd]|ensure[sd]|streamline[sd]|reduce[sd]|boost(?:s|ed)|enhance[sd]|drives|drove|optimi[sz]e[sd]|resulted in|results in|leads to|led to";
const LINK = "(?:resulting in|leading to)";
const ADVERB = "(?:(?:thereby|thus|in turn|while|so)\\s+)?";

/** Where an outcome clause starts; group 1 is the verb phrase. */
const OUTCOME_CLAUSE = new RegExp(
  [
    `(?:,|;|\\s[-–—]|—)\\s*${ADVERB}(${ING}|${LINK})\\b`,
    `\\s(?:in order\\s+)?to\\s+(${BASE})\\b`,
    `,?\\s+which\\s+(${FINITE})\\b`,
    `\\s+and\\s+(${ING})\\b`,
  ].join("|"),
  "gi",
);

/** Outcome verbs by meaning: a clause is supported only if the entry uses a verb of the same family. */
const VERB_FAMILIES: readonly RegExp[] = [
  /\b(?:reduc|cut|lower|decreas|minimi[sz]|shorten|improv|enhanc|boost|increas|rais|optimi[sz]|faster|quicker|speed)/,
  /\b(?:enabl|allow|support|power)/,
  /\b(?:ensur|guarante|maintain|keep|kept)/,
  /\b(?:streamlin|simplif|automat)/,
  /\b(?:driv|drove)/,
  /\b(?:adher|complie|comply|follow)/,
  /\b(?:appl)/,
  /\b(?:deliver)/,
  /\b(?:demonstrat|showcas)/,
];

const STOPWORDS = new Set(
  ("a an the and or of for to in on by with at from into onto over across per via as its it their our his her this that these those " +
    "more most less all each every overall new them they which who whose while so thus thereby turn")
    .split(" "),
);

/** A word's comparison key: lowercase, singular ("queries" ~ "query"), first 6 letters ("responsiveness" ~ "responsive"). */
const wordKey = (word: string) =>
  word.toLowerCase().replace(/'s$/, "").replace(/ies$/, "y").replace(/s$/, "").slice(0, 6);

function contentWords(text: string): string[] {
  return text
    .replace(PLACEHOLDER, " ")
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((w) => w.length > 1 && !STOPWORDS.has(w) && !/^\d/.test(w));
}

/** "4 s" -> "4s", "300 ms" -> "300ms", "40 %" -> "40%": a number and its unit compare the same either way. */
export function joinNumberUnits(text: string): string {
  return text
    .replace(/(\d)\s+(%)/g, "$1$2")
    .replace(/(\d)\s+(ms|s|secs?|seconds?|mins?|minutes?|h|hrs?|hours?|days?|x|kb|mb|gb|tb|k)\b/gi, "$1$2");
}

const QUANTITY = String.raw`\d+(?:[.,]\d+)*[a-z%]*`;
const CHANGE = new RegExp(`from\\s+(${QUANTITY})\\s+to\\s+(${QUANTITY})`, "gi");

/** The "from X to Y" measurements in `text`, units joined ("from 4 s to 300 ms" -> "4s>300ms"). */
function changes(text: string): Set<string> {
  return new Set([...joinNumberUnits(text).toLowerCase().matchAll(CHANGE)].map((m) => `${m[1]}>${m[2]}`));
}

/**
 * The clause restates a measured change the source gives, with a verb of the
 * same family: ", reducing execution time from 4 s to 300 ms" from "Cut a
 * slow report query from 4s to 300ms". The same numbers in the same order;
 * a bare number ("for 40 agents") is never a measurement.
 */
function restatesChange(clause: string, source: string): boolean {
  const own = changes(clause);
  if (own.size === 0) return false;
  const stated = changes(source);
  return [...own].every((c) => stated.has(c));
}

/** Does `source` (the original entry, lowercased) already state this clause's outcome? */
function isStated(verb: string, clause: string, source: string): boolean {
  const family = VERB_FAMILIES.find((re) => re.test(verb.toLowerCase()));
  if (family && family.test(source) && restatesChange(clause, source)) return true;
  const known = new Set(contentWords(source).map(wordKey));
  const words = contentWords(clause);
  const numbers = (clause.replace(PLACEHOLDER, " ").match(NUMBER) ?? []).map((n) => n.replace(/,/g, ""));
  const sourceNumbers = corpusNumbers(source);
  // The clause's own words must be in the source; its numbers too. A number alone never states an outcome
  // (", enhancing accessibility for 40 agents" from "… used by 40 agents").
  if (!numbers.every((n) => sourceNumbers.has(n))) return false;
  if (words.length > 0 ? !words.every((w) => known.has(wordKey(w))) : numbers.length === 0) return false;
  if (/^(?:resulting in|leading to|resulted in|results in|leads to|led to)$/i.test(verb)) return true;
  return family ? family.test(source) : false;
}

/** Cuts the trailing unverified outcome clause of one sentence (its end punctuation is kept). */
function cutSentence(sentence: string, source: string): { text: string; cut: boolean } {
  const end = sentence.match(/[.!?]+\s*$/)?.[0] ?? "";
  const body = sentence.slice(0, sentence.length - end.length);
  const matches = [...body.matchAll(OUTCOME_CLAUSE)];
  for (const [i, match] of matches.entries()) {
    if (match.index === 0) continue; // a leading verb is the student's action
    const before = body.slice(0, match.index);
    if (match[4] && !before.includes(",")) continue; // "and improving" only inside a trailing clause
    const verb = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? "").replace(/\s+/g, " ");
    // Up to the next outcome clause: ", optimizing X, improving Y" is judged one clause at a time.
    const clause = body.slice(match.index + match[0].length, matches[i + 1]?.index ?? body.length);
    if (isStated(verb, clause, source)) continue;
    // ", designed to streamline …": the short lead-in goes with the cut clause.
    const start = match[2] ? before.replace(/,\s*[\w‐‑-]+(?:\s+[\w‐‑-]+)?$/, "") : before;
    const kept = start.replace(/[\s,;:–—-]+$/, "");
    return { text: `${kept}${end.trim()}`, cut: true };
  }
  return { text: sentence, cut: false };
}

/**
 * `text` without the outcome clauses its source states (", reducing execution
 * time from 4 s to 300 ms"): what is left is the rewrite's own wording, for
 * the activity check, which shouldn't count a restated result as new words.
 */
export function withoutStatedOutcomes(text: string, source: string): string {
  const lowerSource = source.toLowerCase();
  return text
    .split(/(?<=[.!?])\s+(?=[A-Z[])/)
    .map((sentence) => {
      const end = sentence.match(/[.!?]+\s*$/)?.[0] ?? "";
      let body = sentence.slice(0, sentence.length - end.length);
      const matches = [...body.matchAll(OUTCOME_CLAUSE)].filter((m) => m.index > 0);
      // Last first, so earlier indexes stay valid.
      for (const [i, match] of [...matches.entries()].reverse()) {
        const verb = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? "").replace(/\s+/g, " ");
        const stop = matches[i + 1]?.index ?? body.length;
        const clause = body.slice(match.index + match[0].length, stop);
        if (isStated(verb, clause, lowerSource)) body = body.slice(0, match.index) + body.slice(stop);
      }
      return body + end;
    })
    .join(" ");
}

/** Cuts every unverified trailing outcome clause in `text`, sentence by sentence. `source` is the original entry. */
export function cutUnverifiedOutcomes(text: string, source: string): { text: string; cut: number } {
  const lowerSource = source.toLowerCase();
  let cut = 0;
  const sentences = text.split(/(?<=[.!?])\s+(?=[A-Z[])/).map((sentence) => {
    const result = cutSentence(sentence, lowerSource);
    if (result.cut) cut++;
    return result.text;
  });
  return { text: sentences.join(" ").trim(), cut };
}

const normalized = (s: string) => s.toLowerCase().replace(/[^a-z0-9[\]%]+/g, " ").trim();

export type OutcomeTrim<E> =
  | { status: "unchanged"; edit: E }
  | { status: "cut"; edit: E }
  /** Nothing meaningful remains once the clause is cut: the suggestion was only an outcome. */
  | { status: "empty"; edit: E };

/**
 * Applies the outcome rule to one proposal's new text, against the entry it
 * rewrites. Skills / tech-stack entries are single terms and are left alone.
 * Returns the trimmed edit, or "empty" when what remains is under 3 words or
 * the same as the current text.
 */
export function trimUnverifiedOutcome<E extends TextEditCore>(resume: Resume, edit: E): OutcomeTrim<E> {
  if (edit.op === "remove" || edit.target.field === "skills" || edit.target.field === "techStack") {
    return { status: "unchanged", edit };
  }
  const wholeResume = edit.target.section === "summary" || edit.target.section === "personal";
  // A bullet or description: the text it rewrites (another bullet of the same job doesn't state this one's outcome).
  const source = wholeResume ? resumeCorpus(resume) : edit.op === "replace" ? edit.before : corpusOf(entryOf(resume, edit));
  const { text, cut } = cutUnverifiedOutcomes(edit.after, source);
  if (cut === 0) return { status: "unchanged", edit };
  const trimmed = { ...edit, after: text };
  const meaningful = normalized(text).split(" ").filter(Boolean).length >= 3;
  const noOp = edit.op === "replace" && normalized(text) === normalized(edit.before);
  return { status: meaningful && !noOp ? "cut" : "empty", edit: trimmed };
}
