import { normalizeTerm, termAlternatives, termKey } from "../tailoring/terms";
import { sameText } from "./same-text";
import type { EditTarget } from "./schema";

/**
 * The `rename` edit (code-made by tailoring): skills written the job's way
 * ("HTML" -> "HTML5", "ReactJS" -> "React"). Only two spellings of the SAME
 * skill (one TERM_ALIASES group), never a different or bigger claim: Java is
 * not JavaScript, SQL is not MySQL, "Excel" never becomes "Advanced Excel".
 */

type Plain = Record<string, unknown>;

/**
 * Spellings in an alias group that say more than the plain skill, or are a
 * different thing: never renamed to or from (the matcher may still treat them
 * as one requirement).
 */
const NOT_A_SPELLING: ReadonlySet<string> = new Set([
  "advanced excel",
  "ci/cd",
  "cicd",
  "ci cd",
  "continuous integration",
  "responsive",
  "accessible",
  "a11y",
  "ai",
  "ml",
  "ui",
  "ux",
  "testing library",
]);

/** Is `to` another spelling of the same skill as `from` (not the same text, nor only another case)? */
/**
 * "React / Angular", "Python | Java", "React or Angular": a JD's list of
 * alternatives, never ONE skill. A rename to (or from) one would claim the
 * others ("React" becoming "React / Angular" adds Angular).
 */
export function isAlternativesList(term: string): boolean {
  return termAlternatives(term).length > 1 || /[|,;&]|\s(?:or|and)\s/i.test(term.replace(/\s+/g, " "));
}

export function isSameSkillSpelling(from: string, to: string): boolean {
  if (sameText(from, to) || isAlternativesList(from) || isAlternativesList(to)) return false;
  const a = normalizeTerm(from);
  const b = normalizeTerm(to);
  if (!a || !b || a === b || NOT_A_SPELLING.has(a) || NOT_A_SPELLING.has(b)) return false;
  return termKey(a) === termKey(b);
}

/** A rename targets every skills group's skills: `skills.skills`, no item. */
export function isRenameTarget(target: EditTarget): boolean {
  return target.section === "skills" && target.field === "skills" && !target.itemId;
}

function groups(doc: Plain): Plain[] | null {
  const list = doc.skills;
  if (!Array.isArray(list) || list.some((g) => !Array.isArray((g as Plain)?.skills))) return null;
  return list as Plain[];
}

const has = (gs: Plain[], text: string) => gs.some((g) => (g.skills as string[]).some((s) => sameText(s, text)));

export type RenameCheck = "ok" | "not_editable" | "invalid" | "stale";

/** Can these pairs be applied to `doc`? */
export function checkRename(doc: Plain, target: EditTarget, before: readonly string[], after: readonly string[]): RenameCheck {
  if (!isRenameTarget(target)) return "not_editable";
  const gs = groups(doc);
  if (!gs) return "not_editable";
  if (before.length !== after.length || before.some((b, i) => !isSameSkillSpelling(b, after[i]!))) return "invalid";
  return before.every((b) => has(gs, b)) ? "ok" : "stale";
}

/** Applies the pairs in place: each `before` (first match, any group) becomes its `after`. */
export function applyRename(doc: Plain, target: EditTarget, before: readonly string[], after: readonly string[]): RenameCheck {
  const check = checkRename(doc, target, before, after);
  if (check !== "ok") return check;
  const gs = groups(doc)!;
  before.forEach((b, i) => {
    for (const g of gs) {
      const skills = g.skills as string[];
      const at = skills.findIndex((s) => sameText(s, b));
      if (at >= 0) {
        g.skills = skills.map((s, j) => (j === at ? after[i]! : s));
        return;
      }
    }
  });
  return "ok";
}

/** applied: every `after` there and no `before`; pending: every `before` there; else stale. */
export function renameStatus(doc: Plain, target: EditTarget, before: readonly string[], after: readonly string[]): "pending" | "applied" | "stale" {
  const gs = isRenameTarget(target) ? groups(doc) : null;
  if (!gs) return "stale";
  if (after.every((a) => has(gs, a)) && !before.some((b) => has(gs, b))) return "applied";
  return before.every((b) => has(gs, b)) ? "pending" : "stale";
}
