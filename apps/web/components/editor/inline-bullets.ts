import type { EntryField } from "./inline-text";

export const caps = { experience: 8, projects: 6, education: 5 };
export type Bullet = EntryField & {
  field: "bullets" | "highlights";
  index: number;
  snapshot: string[];
  draft: boolean;
};

export function isBullet(target: unknown): target is Bullet {
  return !!target && typeof target === "object" && "snapshot" in target;
}

export const printedLines = (lines: string[]) => lines.filter(line => line.trim());

export function bulletAt(entry: EntryField, lines: string[], index: number, draft = false): Bullet {
  const position = (JSON.parse(entry.order) as string[]).indexOf(entry.itemId) + 1;
  const section = {experience:"Experience", projects:"Project", education:"Education"}[entry.section];
  const field = entry.section === "education" ? "highlights" : "bullets";
  return {
    ...entry, field, index, draft, snapshot: [...lines], max: 300, required: !draft,
    label: (field === "highlights" ? "highlight " : "bullet ") + (index + 1) + ", " + section + " " + position,
    key: [entry.section, encodeURIComponent(entry.itemId), field, index].join(":"),
  };
}

export const emptyBullet = "Bullet is empty — type or remove it";
export function bulletError(target: Bullet, text: string) {
  if (!target.draft && !text.trim()) return emptyBullet;
  if (/[\r\n]/.test(text)) return "Use one line for this field.";
  if (text.length > 300) return "Use at most 300 characters.";
  return "";
}

// A null value is an explicit removal. Blank strings never remove or insert.
// Keep any unprinted blank form controls in their original relative order.
export function editLines(target: Bullet, current: string[], value: string | null) {
  const { section, index, snapshot, draft } = target;
  if (target.field !== (section === "education" ? "highlights" : "bullets") ||
      current.length !== snapshot.length || current.some((s,i) => s !== snapshot[i])) return;
  const visible = current.flatMap((s,i) => s.trim() ? [i] : []);
  if (!Number.isInteger(index) || index < 0 || index > visible.length) return;
  if (draft ? visible.length >= caps[section] || value === null : index === visible.length) return;
  if (value !== null && (!value.trim() || bulletError(target,value))) return;
  const next = [...current];
  next.splice(visible[index] ?? current.length, draft ? 0 : 1, ...(value === null ? [] : [value]));
  return next;
}
