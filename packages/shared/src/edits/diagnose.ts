import type { Resume } from "../schemas/resume";
import { applyResumeEdits, editStatus, sameText } from "./apply";
import { checkRename, isRenameTarget } from "./rename";
import { isPermutation, isReorderable, reorderList, sameSequence } from "./reorder";
import { ADD_ONLY_FIELDS, EDITABLE_FIELDS, SINGLE_VALUE_SECTIONS, type ResumeEdit } from "./schema";

/**
 * Why a proposal's target is invalid, as a code (never content), for tuning
 * the prompt. Counted per analysis (`invalidTargets`) and logged.
 * - sectionNotEditable: a section suggestions may not change (certifications, languages, …)
 * - fieldNotEditable:   a field that isn't editable in that section, or the wrong op
 *                       for it (e.g. "remove" on a text field, rewriting a tech stack)
 * - itemNotFound:       the item id doesn't exist in that section (or was missing)
 * - indexOutOfRange:    a list position past the end, and the text isn't elsewhere in the list
 * - beforeMismatch:     the expected current text doesn't match the resume
 * - alreadyApplied:     the resume already says that (adding a skill that's listed, …)
 * - invalidShape:       not a valid edit as returned (unknown op, missing text, too long, …)
 * - invalidResult:      applying it would make the resume invalid (e.g. a too-long bullet)
 */
export const INVALID_TARGET_REASONS = [
  "sectionNotEditable",
  "fieldNotEditable",
  "itemNotFound",
  "indexOutOfRange",
  "beforeMismatch",
  "alreadyApplied",
  "invalidShape",
  "invalidResult",
] as const;
export type InvalidTargetReason = (typeof INVALID_TARGET_REASONS)[number];
export type InvalidTargetCounts = Record<InvalidTargetReason, number>;

export const emptyInvalidTargetCounts = (): InvalidTargetCounts =>
  Object.fromEntries(INVALID_TARGET_REASONS.map((r) => [r, 0])) as InvalidTargetCounts;

/** Section and field check only (usable before the edit is fully parsed). */
export function diagnoseSectionField(section: string, field: string, op?: string): InvalidTargetReason | null {
  // Own keys only: a section like "toString" must not find Object.prototype.
  if (!Object.hasOwn(EDITABLE_FIELDS, section)) return "sectionNotEditable";
  const fields = (EDITABLE_FIELDS as Record<string, Record<string, "text" | "list">>)[section]!;
  const kind = Object.hasOwn(fields, field) ? fields[field] : undefined;
  if (!kind) return "fieldNotEditable";
  if (op && kind === "text" && op !== "replace") return "fieldNotEditable";
  if (op && op !== "add" && (ADD_ONLY_FIELDS[section] ?? []).includes(field)) return "fieldNotEditable";
  return null;
}

type Plain = Record<string, unknown>;

/**
 * Why `edit` can't be applied to `resume` as proposed, or null if it can.
 * Order: section/field, item, list position, current text, already applied, result.
 */
export function diagnoseEdit(resume: Resume, edit: ResumeEdit): InvalidTargetReason | null {
  if (edit.op === "rename") {
    if (!isRenameTarget(edit.target)) return "fieldNotEditable";
    const status = editStatus(resume, edit);
    if (status === "applied") return "alreadyApplied";
    const check = checkRename(resume as unknown as Plain, edit.target, edit.before, edit.after);
    if (check === "invalid") return "invalidShape";
    if (check !== "ok") return "beforeMismatch";
    return applyResumeEdits(resume, [edit]).ok ? null : "invalidResult";
  }
  if (edit.op === "reorder") {
    if (!isReorderable(edit.target.section, edit.target.field)) return "fieldNotEditable";
    const list = reorderList(resume as unknown as Plain, edit.target);
    if (!list) return "itemNotFound";
    if (sameSequence(list.values, edit.after)) return "alreadyApplied";
    if (!isPermutation(list.values, edit.before)) return "beforeMismatch";
    if (!isPermutation(edit.before, edit.after)) return "invalidShape";
    return applyResumeEdits(resume, [edit]).ok ? null : "invalidResult";
  }
  const { section, itemId, field, index } = edit.target;
  const sectionField = diagnoseSectionField(section, field, edit.op);
  if (sectionField) return sectionField;

  const doc = resume as unknown as Plain;
  let holder: Plain | null;
  if (SINGLE_VALUE_SECTIONS.includes(section)) {
    holder = itemId ? null : section === "summary" ? doc : ((doc.personal as Plain | undefined) ?? null);
  } else {
    const list = doc[section];
    holder = itemId && Array.isArray(list) ? ((list.find((i) => (i as Plain)?.id === itemId) as Plain | undefined) ?? null) : null;
  }
  if (!holder) return "itemNotFound";

  const kind = (EDITABLE_FIELDS as Record<string, Record<string, "text" | "list">>)[section]![field];
  const status = editStatus(resume, edit);
  if (status === "applied") return "alreadyApplied";
  if (kind === "list" && edit.op !== "add") {
    const values = (holder[field] as string[] | undefined) ?? [];
    const found = values.some((v) => sameText(v, edit.before));
    if (!found) return index !== undefined && index >= values.length ? "indexOutOfRange" : "beforeMismatch";
  } else if (kind === "text" && !sameText((holder[field] as string | undefined) ?? "", edit.before)) {
    return "beforeMismatch";
  }
  if (status !== "pending") return "beforeMismatch";
  return applyResumeEdits(resume, [edit]).ok ? null : "invalidResult";
}

/**
 * Repairs a proposal's item when the model got the id wrong, without guessing:
 * - single-value sections (Basics, summary) have no items: an id there is dropped
 * - a list section whose id is missing or unknown: if the expected current text
 *   (`before`) matches that field in exactly ONE item, the edit points at that
 *   item (and, for list fields, the matching position). No match, or several:
 *   unchanged (it then fails as itemNotFound).
 * `add` has no `before`, so it can't be resolved this way.
 */
export function resolveEditItem<E extends ResumeEdit>(resume: Resume, edit: E): E {
  if (edit.op === "reorder" || edit.op === "rename") return edit;
  const { section, itemId, field } = edit.target;
  if (SINGLE_VALUE_SECTIONS.includes(section)) {
    if (!itemId) return edit;
    const { itemId: _dropped, ...target } = edit.target;
    return { ...edit, target };
  }
  const items = (resume as unknown as Plain)[section];
  if (!Array.isArray(items) || !edit.before?.trim()) return edit;
  if (itemId && items.some((i) => (i as Plain)?.id === itemId)) return edit;
  const kind = diagnoseSectionField(section, field) === null
    ? (EDITABLE_FIELDS as Record<string, Record<string, "text" | "list">>)[section]![field]
    : undefined;
  if (!kind) return edit;
  const matches: Array<{ id: string; index?: number }> = [];
  for (const item of items as Plain[]) {
    const value = item[field];
    if (kind === "text" && typeof value === "string" && sameText(value, edit.before)) matches.push({ id: String(item.id) });
    if (kind === "list" && Array.isArray(value)) {
      value.forEach((v, index) => {
        if (typeof v === "string" && sameText(v, edit.before)) matches.push({ id: String(item.id), index });
      });
    }
  }
  if (matches.length !== 1) return edit;
  const match = matches[0]!;
  return { ...edit, target: { ...edit.target, itemId: match.id, ...(match.index !== undefined ? { index: match.index } : {}) } };
}
