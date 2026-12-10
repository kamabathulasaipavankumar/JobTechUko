import type { StoredSuggestion } from "../ai/analysis";
import { applyResumeEdits } from "../edits/apply";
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
  if (suggestion.op === "reorder" || suggestion.op === "remove" || text === undefined) return suggestion;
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
 * everything.
 */
export function buildTailored(base: Resume, suggestions: readonly StoredSuggestion[], accepted: readonly AcceptedChange[]): TailoredDocument {
  const byId = new Map(suggestions.map((s) => [s.id, s]));
  const isReorder = (c: AcceptedChange) => byId.get(c.id)?.op === "reorder";
  let resume = base;
  const applied: AcceptedChange[] = [];
  const skipped: string[] = [];
  for (const change of [...accepted.filter(isReorder), ...accepted.filter((c) => !isReorder(c))]) {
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
