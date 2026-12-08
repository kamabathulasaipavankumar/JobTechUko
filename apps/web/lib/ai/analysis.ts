import {
  applyResumeEdits,
  checkNeverDrop,
  checkNeverInvent,
  checkUnverifiedClaims,
  diagnoseEdit,
  editStatus,
  isAddedItem,
  isBadRewrite,
  emptyDropReasons,
  emptyInvalidTargetCounts,
  emptyNeverInventCounts,
  resolveEditItem,
  trimUnverifiedOutcome,
  type AnalysisSuggestion,
  type DropReason,
  type DropReasons,
  type InvalidTargetCounts,
  type NeverInventCheck,
  type NeverInventCounts,
  type Resume,
  type ResumeEdit,
  type StoredSuggestion,
} from "@resumora/shared";

/**
 * Server-side post-filter for AI change proposals (pure, unit-tested). First
 * repairs a wrong item id where the text proves which item is meant
 * (resolveEditItem), then drops proposals with an invalid target, that add a
 * line / item / section the resume doesn't have (addedItem: "Relevant
 * coursework") or whose text rewrite is one word (badRewrite), then cuts a
 * trailing outcome clause the entry doesn't
 * state (trimUnverifiedOutcome: ", improving dashboard responsiveness"; counted
 * as unverifiedOutcome, dropped only when nothing meaningful is left), then
 * keeps a proposal only if:
 * - its target exists, is editable and still holds the expected text,
 * - applying it alone yields a valid resume,
 * - it passes the never-invent check (no new numbers or facts),
 * - it adds no unverifiable praise ("proven ability", "expert", "high-traffic"),
 * - it passes the never-drop check (no skill, technology, organization or
 *   number removed from the entry),
 * - it isn't a duplicate of an earlier proposal for the same target.
 * Returns the kept proposals (with stable ids), how many were dropped (removed
 * suggestions only; a cut that keeps the suggestion isn't a drop), the
 * count per reason, the invalid-target drops split by why (diagnoseEdit) and
 * the never-invent drops split by sub-check (each sub-check once per proposal).
 * Counts only: the dropped content is never logged.
 */
export function filterSuggestions(resume: Resume, suggestions: readonly AnalysisSuggestion[]) {
  const kept: StoredSuggestion[] = [];
  const seen = new Set<string>();
  const reasons = emptyDropReasons();
  const invalidTargets = emptyInvalidTargetCounts();
  const neverInventChecks = emptyNeverInventCounts();
  suggestions.forEach((suggestion, i) => {
    // Repair a wrong item id when the expected text pins down exactly one item (never a guess).
    const resolved = resolveEditItem(resume, { ...suggestion, id: `s${i + 1}` } as StoredSuggestion & ResumeEdit);
    const count = (reason: DropReason, edit: ResumeEdit, checks: readonly NeverInventCheck[] = []) => {
      reasons[reason]++;
      if (reason === "invalidTarget") invalidTargets[diagnoseEdit(resume, edit) ?? "invalidResult"]++;
      for (const check of checks) neverInventChecks[check]++;
    };
    // Target and shape first: these are counted under their real problem, before any text check.
    const shape = shapeReason(resume, resolved);
    if (shape) return count(shape, resolved);
    const outcome = trimUnverifiedOutcome(resume, resolved);
    // Nothing but an outcome clause.
    if (outcome.status === "empty") return count("unverifiedOutcome", resolved);
    const edit = outcome.status === "cut" ? outcome.edit : resolved;
    const key = JSON.stringify([edit.op, edit.target.section, edit.target.itemId, edit.target.field, edit.before ?? edit.after]);
    const { reason, checks } = dropReason(resume, edit, seen.has(key));
    if (reason) return count(reason, edit, checks);
    if (outcome.status === "cut") reasons.unverifiedOutcome++;
    seen.add(key);
    kept.push(edit);
  });
  return { kept, dropped: suggestions.length - kept.length, reasons, invalidTargets, neverInventChecks };
}

type Drop = { reason: DropReason | null; checks: readonly NeverInventCheck[] };

function dropReason(resume: Resume, edit: ResumeEdit, duplicate: boolean): Drop {
  const drop = (reason: DropReason | null, checks: readonly NeverInventCheck[] = []): Drop => ({ reason, checks });
  const shape = shapeReason(resume, edit);
  if (shape) return drop(shape);
  const invent = checkNeverInvent(resume, edit);
  if (!invent.ok) return drop(invent.reason === "number" ? "neverInventNumber" : "neverInventTerm", invent.checks);
  if (!checkUnverifiedClaims(resume, edit).ok) return drop("unverifiedClaim");
  if (!checkNeverDrop(resume, edit).ok) return drop("neverDrop");
  // Last, so a bad proposal is counted under its real problem, not as a repeat.
  return drop(duplicate ? "duplicate" : null);
}

/** Target, then shape: an invalid target, an added line / item / section, a one-word rewrite. */
function shapeReason(resume: Resume, edit: ResumeEdit): DropReason | null {
  if (editStatus(resume, edit) !== "pending" || !applyResumeEdits(resume, [edit]).ok) return "invalidTarget";
  if (isAddedItem(edit)) return "addedItem";
  if (isBadRewrite(edit)) return "badRewrite";
  return null;
}

export function totalDropped(reasons: DropReasons | InvalidTargetCounts | NeverInventCounts): number {
  return Object.values(reasons).reduce((sum, n) => sum + n, 0);
}

/** Adds two sets of invalid-target counts. */
export function addInvalidTargets(a: InvalidTargetCounts, b: InvalidTargetCounts): InvalidTargetCounts {
  return Object.fromEntries(Object.entries(a).map(([k, n]) => [k, n + b[k as keyof InvalidTargetCounts]])) as InvalidTargetCounts;
}
