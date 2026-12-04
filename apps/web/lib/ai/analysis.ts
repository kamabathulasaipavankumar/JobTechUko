import {
  applyResumeEdits,
  checkNeverDrop,
  checkNeverInvent,
  editStatus,
  emptyDropReasons,
  type AnalysisSuggestion,
  type DropReason,
  type DropReasons,
  type Resume,
  type ResumeEdit,
  type StoredSuggestion,
} from "@resumora/shared";

/**
 * Server-side post-filter for AI change proposals (pure, unit-tested). Keeps a
 * proposal only if:
 * - its target exists, is editable and still holds the expected text,
 * - applying it alone yields a valid resume,
 * - it passes the never-invent check (no new numbers or facts),
 * - it passes the never-drop check (no skill, technology, organization or
 *   number removed from the entry),
 * - it isn't a duplicate of an earlier proposal for the same target.
 * Returns the kept proposals (with stable ids), how many were dropped, and the
 * count per reason. Counts only: the dropped content is never logged.
 */
export function filterSuggestions(resume: Resume, suggestions: readonly AnalysisSuggestion[]) {
  const kept: StoredSuggestion[] = [];
  const seen = new Set<string>();
  const reasons = emptyDropReasons();
  suggestions.forEach((suggestion, i) => {
    const edit = { ...suggestion, id: `s${i + 1}` } as StoredSuggestion & ResumeEdit;
    const key = JSON.stringify([edit.op, edit.target.section, edit.target.itemId, edit.target.field, edit.before ?? edit.after]);
    const reason = dropReason(resume, edit, seen.has(key));
    if (reason) {
      reasons[reason]++;
      return;
    }
    seen.add(key);
    kept.push(edit);
  });
  return { kept, dropped: totalDropped(reasons), reasons };
}

function dropReason(resume: Resume, edit: ResumeEdit, duplicate: boolean): DropReason | null {
  if (editStatus(resume, edit) !== "pending" || !applyResumeEdits(resume, [edit]).ok) return "invalidTarget";
  const invent = checkNeverInvent(resume, edit);
  if (!invent.ok) return invent.reason === "number" ? "neverInventNumber" : "neverInventTerm";
  if (!checkNeverDrop(resume, edit).ok) return "neverDrop";
  // Last, so a bad proposal is counted under its real problem, not as a repeat.
  return duplicate ? "duplicate" : null;
}

export function totalDropped(reasons: DropReasons): number {
  return Object.values(reasons).reduce((sum, n) => sum + n, 0);
}
