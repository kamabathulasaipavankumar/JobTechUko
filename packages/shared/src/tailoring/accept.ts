import type { StoredSuggestion } from "../ai/analysis";
import { applyResumeEdits } from "../edits/apply";
import { reorderList } from "../edits/reorder";
import type { ResumeEdit } from "../edits/schema";
import type { Resume } from "../schemas/resume";

/**
 * The Tailor step keeps the base resume as it is and builds the tailored
 * document from it: the base plus each proposal the student accepted, in the
 * order they accepted them, with the text they chose (the AI's, filled in or
 * edited). Pure, so the page can rebuild it on every change, after a reload
 * and after an Undo, and the mobile app can do the same.
 */

/** One accepted proposal: its id and, for a text change, the student's version of the text. */
export type AcceptedChange = { id: string; text?: string };

/** The edit to apply for an accepted proposal (the student's text replaces the AI's). */
export function acceptedEdit(suggestion: StoredSuggestion, text?: string): ResumeEdit {
  if (suggestion.op === "reorder" || suggestion.op === "rename" || suggestion.op === "remove" || text === undefined) return suggestion;
  return { ...suggestion, after: text };
}

export type TailoredDocument = {
  resume: Resume;
  /** Accepted changes that applied, in order. */
  applied: AcceptedChange[];
  /** Accepted ids that no longer apply (their text changed, or they clash with an earlier change). */
  skipped: string[];
};

/**
 * The base with the accepted changes applied one by one. Reorders go first:
 * they're computed from the base, so their order still matches it, and a text
 * change finds its bullet by its text wherever it moved (rewording a bullet
 * and moving it are both kept). Then the text changes, in the order accepted.
 * A change that no longer applies is skipped (never half-applied) and
 * reported, so the page can show it as "This part changed" instead of failing
 * everything. Renames ("Use the job's wording") go last: a reorder of the
 * skills compares their text with the base's.
 */
export function buildTailored(base: Resume, suggestions: readonly StoredSuggestion[], accepted: readonly AcceptedChange[]): TailoredDocument {
  const byId = new Map(suggestions.map((s) => [s.id, s]));
  const isReorder = (c: AcceptedChange) => byId.get(c.id)?.op === "reorder";
  const isRename = (c: AcceptedChange) => byId.get(c.id)?.op === "rename";
  const isText = (c: AcceptedChange) => !isReorder(c) && !isRename(c);
  let resume = base;
  const applied: AcceptedChange[] = [];
  const skipped: string[] = [];
  for (const change of [...accepted.filter(isReorder), ...accepted.filter(isText), ...accepted.filter(isRename)]) {
    const suggestion = byId.get(change.id);
    if (!suggestion) {
      skipped.push(change.id);
      continue;
    }
    const result = applyResumeEdits(resume, [acceptedEdit(suggestion, change.text)]);
    if (result.ok) {
      resume = result.resume;
      applied.push(change);
    } else {
      skipped.push(change.id);
    }
  }
  return { resume, applied, skipped };
}

export type ReorderPreview = {
  status: "pending" | "accepted" | "stale";
  /** The list in the tailored copy without this reorder (the student's current text). */
  now: string[];
  /** The same list with it: item ids for projects and skill groups, else the strings. */
  after: string[];
};

/**
 * A reorder card against the tailored copy. A reorder is a permutation of the
 * base's elements and buildTailored applies it before any text change, so
 * rewording a bullet of that list never makes it stale; Now / After show the
 * current (reworded) text. Stale only when it really can't apply.
 */
export function reorderPreview(
  base: Resume,
  suggestions: readonly StoredSuggestion[],
  accepted: readonly AcceptedChange[],
  id: string,
): ReorderPreview | null {
  const suggestion = suggestions.find((s) => s.id === id);
  if (suggestion?.op !== "reorder") return null;
  const without = accepted.filter((c) => c.id !== id);
  const values = (r: Resume) => reorderList(r as unknown as Record<string, unknown>, suggestion.target)?.values ?? [];
  const now = values(buildTailored(base, suggestions, without).resume);
  const withIt = buildTailored(base, suggestions, [...without, { id }]);
  if (withIt.skipped.includes(id)) return { status: "stale", now, after: [...suggestion.after] };
  return { status: without.length < accepted.length ? "accepted" : "pending", now, after: values(withIt.resume) };
}
