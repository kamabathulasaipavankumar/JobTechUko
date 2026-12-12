/**
 * Years-of-experience claims ("3 years", "about 3 years", "3+ yrs", "over
 * three years"): a proposal may only repeat a claim the resume makes in the
 * same form. The number alone being in the resume isn't enough (a CGPA out of
 * 10 puts "10" there), and neither is the number with "years" when the
 * qualifier changes: "about 3 years" -> "3 years" or "3+ years" overstates it.
 *
 * Qualifiers come in three kinds, and a claim must keep its kind:
 * - approximate: about, around, approximately, roughly, nearly, almost, close to, ~
 * - at least: over, more than, at least, "3+"
 * - exact: none
 * Within a kind the words are interchangeable ("about" = "around").
 */

const WORD_NUMBERS: Readonly<Record<string, string>> = Object.freeze({
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
  ten: "10",
  eleven: "11",
  twelve: "12",
});

const APPROX = String.raw`about|around|approximately|approx\.?|roughly|nearly|almost|close\s+to|~`;
const AT_LEAST = String.raw`over|more\s+than|at\s+least|upwards\s+of`;
const NUMBER = String.raw`\d{1,2}(?:\.\d)?|${Object.keys(WORD_NUMBERS).join("|")}`;

const CLAIM = new RegExp(
  String.raw`(?:(?<qual>${APPROX}|${AT_LEAST})\s*)?(?<![\w.])(?<n>${NUMBER})\s*(?<plus>\+)?\s*(?:-\s*)?(?:years?|yrs?)\b`,
  "gi",
);

type Kind = "approx" | "atLeast" | "exact";
export type YearsClaim = { text: string; n: string; kind: Kind };

function kindOf(qual: string | undefined, plus: string | undefined): Kind {
  if (plus) return "atLeast";
  if (!qual) return "exact";
  return new RegExp(`^(?:${APPROX})$`, "i").test(qual.replace(/\s+/g, " ").trim()) ? "approx" : "atLeast";
}

/** Every years claim in `text`, with its number (digits) and qualifier kind. */
export function yearsClaims(text: string): YearsClaim[] {
  return [...text.matchAll(CLAIM)].map((m) => {
    const raw = m.groups!.n!.toLowerCase();
    return { text: m[0].trim(), n: WORD_NUMBERS[raw] ?? raw, kind: kindOf(m.groups!.qual, m.groups!.plus) };
  });
}

/** Claims in `text` that `source` doesn't make with the same number and the same kind of qualifier. */
export function unstatedYears(text: string, source: string): string[] {
  const known = yearsClaims(source);
  return yearsClaims(text)
    .filter((c) => !known.some((k) => k.n === c.n && k.kind === c.kind))
    .map((c) => c.text);
}
