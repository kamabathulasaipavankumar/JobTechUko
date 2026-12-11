import { normalizeDashes } from "../edits/dashes";
import { PLACEHOLDER } from "../edits/placeholders";
import { wordStem } from "./terms";

/**
 * JD-responsibility leak: a rewrite that writes what the JOB asks for as if
 * the student did it ("Integrated REST APIs, handling loading and error
 * states" when the JD says "handle loading and error states" and the resume
 * never mentions them). Caught by phrase, not by term: three consecutive
 * content words of a responsibility (stopwords skipped, light stemming:
 * "handle" = "handling", "built" = "build") that appear in the same order in
 * the new text, at least one of them added by the rewrite, and two or more of
 * them missing from the source (the entry for a bullet, the whole resume for
 * the summary and headline). One missing word is allowed: "writing unit
 * tests" is what "Unit tested UI flows" says.
 */

export const RESPONSIBILITY_PHRASE_WORDS = 3;

const STOP = new Set(
  (
    "a an the and or but nor of to in on at by for with from as into onto via across within over under about " +
    "using use used is are be been being was were will would can could should may must shall do does did " +
    "its it this that these those their them they our we us you your his her he she who which what when where " +
    "all any each every both some such other more most also etc e.g. i.e. so than then very well new"
  ).split(" "),
);

/** Irregular past forms a JD's base verb should still match ("build" / "built"). */
const IRREGULAR: Readonly<Record<string, string>> = Object.freeze({
  built: "build",
  wrote: "write",
  written: "write",
  led: "lead",
  drove: "drive",
  driven: "drive",
  made: "make",
  ran: "run",
  took: "take",
  taken: "take",
  gave: "give",
  given: "give",
  kept: "keep",
  held: "hold",
  set: "set",
  began: "begin",
  begun: "begin",
  grew: "grow",
  grown: "grow",
  sent: "send",
  spent: "spend",
  understood: "understand",
});

/** A word's key for the phrase check: irregular past -> base, then wordStem ("handling" -> "handl", "handle" -> "handl"). */
function key(word: string): string {
  const w = IRREGULAR[word] ?? word;
  // "handle"/"handles"/"handled"/"handling" and "integrate"/"integrated" share a key: drop a final "e" after stemming.
  return wordStem(w).replace(/e$/, "");
}

/** The content words of `text`, as keys, in order. */
export function contentKeys(text: string): string[] {
  const words = normalizeDashes(text.replace(PLACEHOLDER, " ")).toLowerCase().match(/[a-z][a-z0-9+#]*(?:\.[a-z0-9]+)*/g) ?? [];
  return words.filter((w) => !STOP.has(w)).map(key);
}

function phrases(keys: readonly string[], n: number): string[][] {
  const out: string[][] = [];
  for (let i = 0; i + n <= keys.length; i++) out.push(keys.slice(i, i + n));
  return out;
}

const containsRun = (keys: readonly string[], run: readonly string[]) =>
  phrases(keys, run.length).some((p) => p.every((k, i) => k === run[i]));

/**
 * The responsibility phrases `after` takes from the JD with no support: each
 * as the responsibility's words, e.g. "handle loading and error states" ->
 * "loading error states". Empty when nothing leaks.
 */
export function responsibilityLeaks(
  after: string,
  before: string,
  source: string,
  responsibilities: readonly string[],
): string[] {
  const afterKeys = contentKeys(after);
  if (afterKeys.length < RESPONSIBILITY_PHRASE_WORDS) return [];
  const beforeKeys = new Set(contentKeys(before));
  const sourceKeys = new Set(contentKeys(source));
  const leaks = new Set<string>();
  for (const responsibility of responsibilities) {
    const words = normalizeDashes(responsibility).toLowerCase().match(/[a-z][a-z0-9+#]*(?:\.[a-z0-9]+)*/g) ?? [];
    const content = words.filter((w) => !STOP.has(w));
    content.forEach((_, i) => {
      if (i + RESPONSIBILITY_PHRASE_WORDS > content.length) return;
      const shown = content.slice(i, i + RESPONSIBILITY_PHRASE_WORDS);
      const run = shown.map(key);
      if (!containsRun(afterKeys, run)) return;
      if (run.every((k) => beforeKeys.has(k))) return; // the rewrite added none of it
      // The resume already says it: every word but at most one (the verb, usually: "writing unit tests" for "Unit tested").
      if (run.filter((k) => !sourceKeys.has(k)).length <= 1) return;
      leaks.add(shown.join(" "));
    });
  }
  return [...leaks];
}
