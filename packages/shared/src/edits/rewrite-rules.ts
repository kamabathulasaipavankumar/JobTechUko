import type { TextEditCore } from "./schema";

/**
 * Shape rules for AI proposals, checked right after the target checks and
 * before never-invent: the analysis rewrites what the resume already says.
 *
 * addedItem: a proposal that adds a line, item or section the resume doesn't
 * have ("Relevant coursework: …" as a new education highlight, a new bullet, a
 * new achievement, text in an empty description). Only these may grow:
 * - a skills list or a project's tech stack (a skill already elsewhere in the resume)
 * - an empty headline or summary (filled from what the resume says)
 *
 * badRewrite: a rewrite of text (a bullet, summary, headline or description)
 * that is a single word, like "Express". Single entries in a skills list or
 * tech stack are fine.
 */

/** List fields where adding an entry is allowed: section -> fields. */
export const ADDABLE_LIST_FIELDS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  skills: ["skills"],
  projects: ["techStack"],
});

/** Text fields that may be filled when empty. */
const FILLABLE_WHEN_EMPTY: Readonly<Record<string, readonly string[]>> = Object.freeze({
  personal: ["headline"],
  summary: ["summary"],
});

const isIn = (map: Readonly<Record<string, readonly string[]>>, section: string, field: string) =>
  Object.hasOwn(map, section) && map[section]!.includes(field);

/** Can this section/field take an `add`? (Used on the wire too, before the edit is parsed.) */
export function isAddableField(section: string, field: string): boolean {
  return isIn(ADDABLE_LIST_FIELDS, section, field);
}

/** True when the proposal adds a line, item or section instead of rewriting existing text. */
export function isAddedItem(edit: TextEditCore): boolean {
  const { section, field } = edit.target;
  if (edit.op === "add") return !isAddableField(section, field);
  if (edit.op === "replace" && edit.before.trim() === "") return !isIn(FILLABLE_WHEN_EMPTY, section, field);
  return false;
}

/** True when a text rewrite is a single word (skills / tech-stack entries excepted). */
export function isBadRewrite(edit: TextEditCore): boolean {
  if (edit.op === "remove" || isAddableField(edit.target.section, edit.target.field)) return false;
  return edit.after.trim().split(/\s+/).filter(Boolean).length <= 1;
}
