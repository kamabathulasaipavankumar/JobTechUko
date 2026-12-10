import { sameText } from "./same-text";
import { REORDERABLE_FIELDS, type EditTarget } from "./schema";

/**
 * Reordering one list of a resume (the `reorder` edit, Step 2.5). Pure helpers
 * used by applyResumeEdits / editStatus / diagnoseEdit. A target is either a
 * section's entries (`field: "items"`, no itemId; values are item ids) or a
 * list field inside one entry (values are the strings).
 */

type Plain = Record<string, unknown>;

export function isReorderable(section: string, field: string): boolean {
  return Object.hasOwn(REORDERABLE_FIELDS, section) && REORDERABLE_FIELDS[section]!.includes(field);
}

/** The list a reorder points at: its current values and a setter, or null. */
export function reorderList(doc: Plain, target: EditTarget): { values: string[]; set: (order: readonly string[]) => void } | null {
  if (!isReorderable(target.section, target.field)) return null;
  const entries = doc[target.section];
  if (!Array.isArray(entries)) return null;
  if (target.field === "items") {
    if (target.itemId) return null;
    const items = entries as Plain[];
    return {
      values: items.map((i) => String(i.id)),
      set: (order) => {
        const byId = new Map(items.map((i) => [String(i.id), i]));
        doc[target.section] = order.map((id) => byId.get(id)!);
      },
    };
  }
  if (!target.itemId) return null;
  const holder = (entries as Plain[]).find((i) => i?.id === target.itemId);
  const list = holder?.[target.field];
  if (!holder || !Array.isArray(list)) return null;
  return {
    values: list as string[],
    set: (order) => {
      holder[target.field] = [...order];
    },
  };
}

/** Same elements in the same order (whitespace- and dash-insensitive). */
export function sameSequence(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => sameText(v, b[i]));
}

/** `after` holds exactly the elements of `before`, nothing added, dropped or rewritten. */
export function isPermutation(before: readonly string[], after: readonly string[]): boolean {
  if (before.length !== after.length) return false;
  const left = [...after];
  for (const v of before) {
    const i = left.findIndex((w) => sameText(v, w));
    if (i < 0) return false;
    left.splice(i, 1);
  }
  return true;
}
