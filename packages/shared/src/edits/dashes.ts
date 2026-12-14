/**
 * Hyphen and dash look-alikes (U+2010–U+2015: hyphen, non-breaking hyphen,
 * figure dash, en dash, em dash, horizontal bar; U+2212 minus) as a plain
 * "-". Models often write "real‑time" with U+2011; the post-filter normalises
 * every proposal first, and text comparisons and the resume corpus ignore the
 * difference, so a check never fails (or passes) on a dash look-alike.
 */
const DASHES = /[\u2010-\u2015\u2212]/g;

export function normalizeDashes(text: string): string {
  return text.replace(DASHES, "-");
}

/** "leverage" in any form (filler the student's own text doesn't use) → the plain verb. */
const LEVERAGE: ReadonlyArray<[RegExp, string]> = Object.freeze([
  [/\bleveraging\b/gi, "using"],
  [/\bleveraged\b/gi, "used"],
  [/\bleverages\b/gi, "uses"],
  [/\bleverage\b/gi, "use"],
]) as ReadonlyArray<[RegExp, string]>;

/**
 * A rewrite says "using", not "leveraging" (filler that reads as AI-written).
 * Left alone when the text being rewritten already says "leverage" (the
 * student's own word). The first letter's case is kept.
 */
export function plainVerbs(after: string, before: string | null | undefined): string {
  if (/\bleverag/i.test(before ?? "")) return after;
  let out = after;
  for (const [re, plain] of LEVERAGE) {
    out = out.replace(re, (m) => (m[0] === m[0]!.toUpperCase() ? plain[0]!.toUpperCase() + plain.slice(1) : plain));
  }
  return out;
}
