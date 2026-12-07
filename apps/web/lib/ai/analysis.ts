import {
  applyResumeEdits,
  checkNeverDrop,
  checkNeverInvent,
  diagnoseEdit,
  editStatus,
  emptyDropReasons,
  emptyInvalidTargetCounts,
  resolveEditItem,
  type AnalysisSuggestion,
  type DropReason,
  type DropReasons,
  type InvalidTargetCounts,
  type Resume,
  type ResumeEdit,
  type StoredSuggestion,
} from "@resumora/shared";

/**
 * Server-side post-filter for AI change proposals (pure, unit-tested). First
 * repairs a wrong item id where the text proves which item is meant
 * (resolveEditItem), then keeps a proposal only if:
 * - its target exists, is editable and still holds the expected text,
 * - applying it alone yields a valid resume,
 * - it passes the never-invent check (no new numbers or facts),
 * - it passes the never-drop check (no skill, technology, organization or
 *   number removed from the entry),
 * - it isn't a duplicate of an earlier proposal for the same target.
 * Returns the kept proposals (with stable ids), how many were dropped, the
 * count per reason, and the invalid-target drops split by why (diagnoseEdit).
 * Counts only: the dropped content is never logged.
 */
export function filterSuggestions(resume: Resume, suggestions: readonly AnalysisSuggestion[]) {
  const kept: StoredSuggestion[] = [];
  const seen = new Set<string>();
  const reasons = emptyDropReasons();
  const invalidTargets = emptyInvalidTargetCounts();
  suggestions.forEach((suggestion, i) => {
    // Repair a wrong item id when the expected text pins down exactly one item (never a guess).
    const edit = resolveEditItem(resume, { ...suggestion, id: `s${i + 1}` } as StoredSuggestion & ResumeEdit);
    const key = JSON.stringify([edit.op, edit.target.section, edit.target.itemId, edit.target.field, edit.before ?? edit.after]);
    const reason = dropReason(resume, edit, seen.has(key));
    if (reason) {
      reasons[reason]++;
      if (reason === "invalidTarget") invalidTargets[diagnoseEdit(resume, edit) ?? "invalidResult"]++;
      return;
    }
    seen.add(key);
    kept.push(edit);
  });
  return { kept, dropped: totalDropped(reasons), reasons, invalidTargets };
}

function dropReason(resume: Resume, edit: ResumeEdit, duplicate: boolean): DropReason | null {
  if (editStatus(resume, edit) !== "pending" || !applyResumeEdits(resume, [edit]).ok) return "invalidTarget";
  const invent = checkNeverInvent(resume, edit);
  if (!invent.ok) return invent.reason === "number" ? "neverInventNumber" : "neverInventTerm";
  if (!checkNeverDrop(resume, edit).ok) return "neverDrop";
  // Last, so a bad proposal is counted under its real problem, not as a repeat.
  return duplicate ? "duplicate" : null;
}

export function totalDropped(reasons: DropReasons | InvalidTargetCounts): number {
  return Object.values(reasons).reduce((sum, n) => sum + n, 0);
}

/** Adds two sets of invalid-target counts. */
export function addInvalidTargets(a: InvalidTargetCounts, b: InvalidTargetCounts): InvalidTargetCounts {
  return Object.fromEntries(Object.entries(a).map(([k, n]) => [k, n + b[k as keyof InvalidTargetCounts]])) as InvalidTargetCounts;
}
