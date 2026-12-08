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
