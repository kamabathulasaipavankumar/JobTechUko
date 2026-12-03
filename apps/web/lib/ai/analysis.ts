import {
  applyResumeEdits,
  checkNeverInvent,
  editStatus,
  type EditCore,
  type Resume,
  type ResumeEdit,
} from "@resumora/shared";

/**
 * Server-side post-filter for AI change proposals (pure, unit-tested). Keeps a
 * proposal only if:
 * - its target exists, is editable and still holds the expected text,
 * - applying it alone yields a valid resume,
 * - it passes the never-invent validator,
 * - it isn't a duplicate of an earlier proposal for the same target.
 * Returns the kept proposals (with stable ids) and how many were dropped:
 * a number only, recorded for tuning; the dropped content is never logged.
 */
export function filterSuggestions(resume: Resume, suggestions: readonly EditCore[]) {
  const kept: ResumeEdit[] = [];
  const seen = new Set<string>();
  let dropped = 0;
  suggestions.forEach((suggestion, i) => {
    const edit = { ...suggestion, id: `s${i + 1}` } as ResumeEdit;
    const key = JSON.stringify([edit.op, edit.target.section, edit.target.itemId, edit.target.field, edit.before ?? edit.after]);
    const ok =
      !seen.has(key) &&
      editStatus(resume, edit) === "pending" &&
      applyResumeEdits(resume, [edit]).ok &&
      checkNeverInvent(resume, edit).ok;
    if (ok) {
      seen.add(key);
      kept.push(edit);
    } else {
      dropped++;
    }
  });
  return { kept, dropped };
}
