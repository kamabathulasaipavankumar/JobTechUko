import type { AtsTarget } from "../ats/score";
import type { Resume, SectionKey } from "../schemas/resume";

/**
 * Placeholders: "[X]", "[N]%", "[number]", "[role]". AI suggestions may use
 * them where only the student knows the real value (never-invent: the AI
 * never makes a number up). They must never reach a saved or downloaded
 * resume unnoticed: proposal cards ask for each value before Accept
 * (`fillPlaceholders`) or drop the part that needs it (`removePlaceholderParts`),
 * and the editor flags any that are left (`findResumePlaceholders`).
 */

/**
 * "[X]", "[N]%", "[number]", "[target role]" (a letter first, letters and
 * spaces, ≤ 15 characters), not glued to a word ("a[i]" is code, not a slot).
 */
export const PLACEHOLDER = /(?<![\w\]])\[[A-Za-z][A-Za-z ]{0,14}\]%?/g;

/** Names that stand for a number (as does any placeholder followed by %). */
const NUMERIC_NAMES = new Set(["x", "n", "y", "z", "number", "num", "count", "amount", "percent", "percentage", "value"]);

export type PlaceholderSlot = {
  /** As written: "[X]%". */
  token: string;
  /** Inside the brackets: "X". */
  name: string;
  /** Followed by "%": the value is a number and the "%" stays. */
  percent: boolean;
  /** The value must be a number. */
  numeric: boolean;
  start: number;
  end: number;
};

export function findPlaceholders(text: string): PlaceholderSlot[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => {
    const token = m[0];
    const percent = token.endsWith("%");
    const name = token.slice(1, token.indexOf("]"));
    return { token, name, percent, numeric: percent || NUMERIC_NAMES.has(name.toLowerCase()), start: m.index!, end: m.index! + token.length };
  });
}

export function hasPlaceholder(text: string | readonly string[] | null | undefined): boolean {
  // A reorder's lists hold the resume's own text: check each element anyway.
  if (Array.isArray(text)) return text.some((t) => hasPlaceholder(t));
  return !!text && findPlaceholders(text as string).length > 0;
}

/** A number: "40", "2.5", "1,200". */
const NUMBER_VALUE = /^\d{1,3}(,\d{3})*(\.\d+)?$|^\d+(\.\d+)?$/;

/** Why a value can't fill a slot, or null when it can. */
export function placeholderValueError(slot: PlaceholderSlot, value: string): string | null {
  const v = value.trim();
  if (!v) return "Fill this in";
  if (slot.numeric) return NUMBER_VALUE.test(v) ? null : "Numbers only";
  if (v.length > 60) return "Keep it under 60 characters";
  return /[[\]]/.test(v) ? "No square brackets" : null;
}

/** The text with slot i replaced by values[i] ("[X]%" + "40" → "40%"). Unfilled slots stay as they are. */
export function fillPlaceholders(text: string, values: readonly string[]): string {
  const slots = findPlaceholders(text);
  let out = text;
  for (let i = slots.length - 1; i >= 0; i--) {
    const slot = slots[i]!;
    const value = values[i]?.trim();
    if (!value || placeholderValueError(slot, value)) continue;
    out = out.slice(0, slot.start) + value + (slot.percent ? "%" : "") + out.slice(slot.end);
  }
  return out;
}

/** Clause separators: comma, semicolon, dashes and the middle dot / bar used in headlines. */
const SEPARATOR = /\s*(?:[,;]|\s[–—-]\s|\s[·|]\s)\s*/g;
/** Words that lead into a placeholder ("by [X]%", "to over [N]") and go with it. */
const LEAD_IN = /(?:\b(?:by|to|of|for|from|across|over|with|in|at|than|under|around|about|nearly|roughly|almost|up to|more than|some)\s+)*$/i;
/** Words after a placeholder that are NOT its unit ("[X]% by adding" keeps "by adding"). */
const NOT_A_UNIT = new Set(
  "by to with and or in on at for of from using via through across while after before per than into as the a an".split(" "),
);

/**
 * "Accept without this part": the text without each placeholder's clause (or,
 * when the placeholder is in the only clause, without its phrase: "by [X]%",
 * "[N] students"). Null if nothing meaningful is left.
 *
 *   "Built X, improving results by [X]%."  → "Built X."
 *   "B.Tech student · open to [role] roles" → "B.Tech student"
 *   "Cut load time by [X]% by caching"      → "Cut load time by caching"
 */
export function removePlaceholderParts(text: string): string | null {
  let out = text;
  for (let guard = 0; guard < 20 && hasPlaceholder(out); guard++) out = removeFirst(out);
  out = tidy(out, /[.!?]\s*$/.test(text));
  return /[A-Za-z0-9]/.test(out) && !hasPlaceholder(out) ? out : null;
}

function removeFirst(text: string): string {
  const slot = findPlaceholders(text)[0]!;
  const separators = [...text.matchAll(SEPARATOR)].map((m) => ({ start: m.index!, end: m.index! + m[0].length }));
  if (separators.length > 0) {
    // The clause around the placeholder: from the separator before it to the separator after it.
    const before = separators.filter((s) => s.end <= slot.start).at(-1);
    const after = separators.find((s) => s.start >= slot.end);
    if (before) return text.slice(0, before.start) + (after ? text.slice(after.start) : terminal(text));
    if (after) return text.slice(after.end);
  }
  // One clause: drop the placeholder with its lead-in words and its unit.
  const lead = LEAD_IN.exec(text.slice(0, slot.start));
  const from = lead ? slot.start - lead[0].length : slot.start;
  let to = slot.end;
  const unit = /^\s+([A-Za-z]+)/.exec(text.slice(to));
  if (unit && !NOT_A_UNIT.has(unit[1]!.toLowerCase())) to += unit[0].length;
  return `${text.slice(0, from)} ${text.slice(to)}`;
}

const terminal = (text: string) => /[.!?]\s*$/.exec(text)?.[0].trim() ?? "";

function tidy(text: string, endsWithStop: boolean): string {
  let t = text
    .replace(/\s+/g, " ")
    .replace(/\s+([,.;:!?])/g, "$1")
    .replace(/([,;:])\s*([,.;:!?])/g, "$2")
    .replace(/^[\s,;:·|–—-]+/, "")
    .replace(/[\s,;:·|–—-]+$/, "")
    .trim();
  if (endsWithStop && t && !/[.!?]$/.test(t)) t += ".";
  return t;
}

export type ResumePlaceholder = { target: AtsTarget; token: string };

/**
 * Every placeholder left anywhere in the resume's text, with where it is
 * (for the editor's "1 placeholder to fill" chip and the download warning).
 */
export function findResumePlaceholders(resume: Resume): ResumePlaceholder[] {
  const found: ResumePlaceholder[] = [];
  const scan = (text: unknown, target: AtsTarget) => {
    if (typeof text !== "string") return;
    for (const slot of findPlaceholders(text)) found.push({ target, token: slot.token });
  };
  const { personal } = resume;
  for (const field of ["fullName", "headline", "city", "state"] as const) scan(personal[field], { section: "personal", field });
  personal.links.forEach((l, index) => scan(l.label, { section: "personal", field: "links", index }));
  scan(resume.summary, { section: "summary", field: "summary" });

  const lists: SectionKey[] = [
    "education",
    "experience",
    "projects",
    "skills",
    "certifications",
    "achievements",
    "positionsOfResponsibility",
    "extracurriculars",
    "languages",
  ];
  for (const section of lists) {
    for (const item of resume[section] as readonly Record<string, unknown>[]) {
      const itemId = typeof item.id === "string" ? item.id : undefined;
      for (const [field, value] of Object.entries(item)) {
        if (field === "id") continue;
        if (Array.isArray(value)) value.forEach((v, index) => scan(v, { section, itemId, field, index }));
        else scan(value, { section, itemId, field });
      }
    }
  }
  return found;
}
