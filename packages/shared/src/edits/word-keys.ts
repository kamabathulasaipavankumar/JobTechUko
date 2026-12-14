import { wordStem } from "../tailoring/terms";
import { normalizeDashes } from "./dashes";
import { PLACEHOLDER } from "./placeholders";

/**
 * Word keys for comparing a rewrite with what it rewrites: lowercase content
 * words (stopwords skipped), irregular pasts to their base ("built" = "build",
 * "drew" = "draw"), then light stemming ("handling" = "handle", "drawings" =
 * "draw"). Shared by the JD-responsibility check and the rewrite-fidelity
 * checks.
 */

export const STOPWORDS: ReadonlySet<string> = new Set(
  (
    "a an the and or but nor of to in on at by for with from as into onto via across within over under about " +
    "using use used is are be been being was were will would can could should may must shall do does did " +
    "its it this that these those their them they our we us you your his her he she who which what when where " +
    "all any each every both some such other more most also etc e.g. i.e. so than then very well new"
  ).split(" "),
);

/** Irregular past forms and their base ("build" / "built"). */
export const IRREGULAR: Readonly<Record<string, string>> = Object.freeze({
  built: "build",
  wrote: "write",
  written: "write",
  led: "lead",
  drove: "drive",
  driven: "drive",
  drew: "draw",
  drawn: "draw",
  made: "make",
  did: "do",
  done: "do",
  ran: "run",
  took: "take",
  taken: "take",
  gave: "give",
  given: "give",
  kept: "keep",
  held: "hold",
  set: "set",
  put: "put",
  read: "read",
  began: "begin",
  begun: "begin",
  grew: "grow",
  grown: "grow",
  sent: "send",
  spent: "spend",
  understood: "understand",
  won: "win",
  taught: "teach",
  brought: "bring",
  thought: "think",
  found: "find",
  got: "get",
  met: "meet",
  saw: "see",
  told: "tell",
  chose: "choose",
  became: "become",
  came: "come",
  went: "go",
  fought: "fight",
  sold: "sell",
});

/** A word's comparison key ("handling" / "handle" / "handled" -> "handl"). */
export function wordKey(word: string): string {
  const w = word.toLowerCase();
  return wordStem(IRREGULAR[w] ?? w).replace(/e$/, "");
}

/** The lowercase words of `text` (placeholders and dash look-alikes removed), "Chart.js" kept whole; a unit after a number ("4s", "300ms") isn't a word. */
export function words(text: string): string[] {
  return normalizeDashes(text.replace(PLACEHOLDER, " ")).toLowerCase().match(/(?<![a-z0-9])[a-z][a-z0-9+#]*(?:\.[a-z0-9]+)*/g) ?? [];
}

/** The content words of `text`, as keys, in order. */
export function contentKeys(text: string): string[] {
  return words(text)
    .filter((w) => !STOPWORDS.has(w))
    .map(wordKey);
}
