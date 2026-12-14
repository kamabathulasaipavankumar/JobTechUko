import { ResumeSchema, type Resume } from "../schemas/resume";
import { applyRename, renameStatus } from "./rename";
import { isPermutation, reorderList, sameSequence } from "./reorder";
import { sameText } from "./same-text";
import {
  ADD_ONLY_FIELDS,
  EDITABLE_FIELDS,
  SINGLE_VALUE_SECTIONS,
  type EditCore,
  type EditTarget,
  type ResumeEdit,
} from "./schema";

/**
 * Applying change proposals to a resume: pure, all-or-nothing, re-validated
 * with ResumeSchema. The editor applies accepted proposals with this and then
 * pushes the result into the affected section forms (never the server).
 */

export type EditFailureReason = "stale" | "not_found" | "not_editable" | "invalid";
export type ApplyResult =
  | { ok: true; resume: Resume }
  | { ok: false; failures: Array<{ id: string; reason: EditFailureReason }> };

export type EditStatus = "pending" | "applied" | "stale";

type Plain = Record<string, unknown>;

export { sameText };

function fieldKind(target: EditTarget): "text" | "list" | null {
  const fields = EDITABLE_FIELDS[target.section] as Record<string, "text" | "list">;
  return fields[target.field] ?? null;
}

/** The object that holds the target field, or null. */
function container(doc: Plain, target: EditTarget): Plain | null {
  if (target.section === "summary") return target.itemId ? null : doc;
  if (target.section === "personal") return target.itemId ? null : ((doc.personal as Plain | undefined) ?? null);
  if (SINGLE_VALUE_SECTIONS.includes(target.section) || !target.itemId) return null;
  const list = doc[target.section];
  if (!Array.isArray(list)) return null;
  return (list.find((item) => (item as Plain)?.id === target.itemId) as Plain | undefined) ?? null;
}

/** Index of the list element the edit points at: the given position if its text matches, else the unique match. */
function findIndex(list: string[], index: number | undefined, text: string): number {
  if (index !== undefined && sameText(list[index], text)) return index;
  const matches = list.map((v, i) => (sameText(v, text) ? i : -1)).filter((i) => i >= 0);
  return matches.length === 1 ? matches[0]! : -1;
}

/** Current text at a target (text field or list element), or undefined. */
export function textAt(resume: Resume, target: EditTarget, hint?: string): string | undefined {
  const holder = container(resume as unknown as Plain, target);
  if (!holder) return undefined;
  const kind = fieldKind(target);
  if (kind === "text") return (holder[target.field] as string | undefined) ?? "";
  if (kind === "list") {
    const list = (holder[target.field] as string[] | undefined) ?? [];
    if (hint !== undefined) {
      const i = findIndex(list, target.index, hint);
      if (i >= 0) return list[i];
    }
    return target.index !== undefined ? list[target.index] : undefined;
  }
  return undefined;
}

/**
 * A whole skills group added or removed (`add` / `remove` on `skills.items`,
 * `itemId` = the group's id, `after` / `before` = its name). Code-made only
 * ("I know this" adds a "Familiar" or "Other" group); a model's proposal never
 * gets here (`items` isn't in EDITABLE_FIELDS, so diagnoseEdit refuses it).
 * A group is added empty: the skill edit that follows fills it in the same
 * applyResumeEdits call (the result is validated once, at the end). Only an
 * empty group is removed (the undo of that pair, skill first).
 */
function isSkillGroupEdit(edit: EditCore): boolean {
  return edit.target.section === "skills" && edit.target.field === "items" && Boolean(edit.target.itemId) && (edit.op === "add" || edit.op === "remove");
}

function applySkillGroup(doc: Plain, edit: EditCore): EditFailureReason | null {
  const groups = doc.skills;
  if (!Array.isArray(groups)) return "not_editable";
  const list = groups as Plain[];
  const id = edit.target.itemId!;
  if (edit.op === "add") {
    if (list.some((g) => g.id === id || sameText(String(g.category), edit.after))) return "stale";
    doc.skills = [...list, { id, category: edit.after, skills: [] }];
    return null;
  }
  if (edit.op !== "remove") return "not_editable";
  const at = list.findIndex((g) => g.id === id && sameText(String(g.category), edit.before));
  if (at < 0 || (list[at]!.skills as unknown[]).length > 0) return "stale";
  doc.skills = list.filter((_, i) => i !== at);
  return null;
}

function applyOne(doc: Plain, edit: EditCore): EditFailureReason | null {
  if (isSkillGroupEdit(edit)) return applySkillGroup(doc, edit);
  if (edit.op === "rename") {
    const result = applyRename(doc, edit.target, edit.before, edit.after);
    return result === "ok" ? null : result;
  }
  if (edit.op === "reorder") {
    const list = reorderList(doc, edit.target);
    if (!list) return "not_editable";
    // Same elements, in any order: an earlier reorder of this list doesn't make it stale.
    if (!isPermutation(list.values, edit.before)) return "stale";
    if (!isPermutation(edit.before, edit.after)) return "invalid";
    // Keep the stored strings (or ids) exactly as they are, in the new order.
    const taken = new Set<number>();
    const order = edit.after.map((v) => {
      const i = list.values.findIndex((w, j) => !taken.has(j) && sameText(v, w));
      taken.add(i);
      return list.values[i]!;
    });
    list.set(order);
    return null;
  }
  const kind = fieldKind(edit.target);
  if (!kind) return "not_editable";
  if ((ADD_ONLY_FIELDS[edit.target.section] ?? []).includes(edit.target.field) && edit.op !== "add") return "not_editable";
  const holder = container(doc, edit.target);
  if (!holder) return "not_found";

  if (kind === "text") {
    if (edit.op !== "replace") return "not_editable";
    const current = (holder[edit.target.field] as string | undefined) ?? "";
    if (!sameText(current, edit.before)) return "stale";
    holder[edit.target.field] = edit.after;
    return null;
  }

  const list = [...((holder[edit.target.field] as string[] | undefined) ?? [])];
  if (edit.op === "add") {
    if (list.some((v) => sameText(v, edit.after))) return "stale"; // already there
    const at = edit.target.index !== undefined ? Math.min(edit.target.index, list.length) : list.length;
    list.splice(at, 0, edit.after);
  } else {
    const i = findIndex(list, edit.target.index, edit.before);
    if (i < 0) return "stale";
    if (edit.op === "replace") list[i] = edit.after;
    else list.splice(i, 1);
  }
  holder[edit.target.field] = list;
  return null;
}

/** Applies every edit, or none: returns the new resume or the failures. */
export function applyResumeEdits(resume: Resume, edits: readonly ResumeEdit[]): ApplyResult {
  const doc = JSON.parse(JSON.stringify(resume)) as Plain;
  const failures: Array<{ id: string; reason: EditFailureReason }> = [];
  for (const edit of edits) {
    const reason = applyOne(doc, edit);
    if (reason) failures.push({ id: edit.id, reason });
  }
  if (failures.length > 0) return { ok: false, failures };
  const parsed = ResumeSchema.safeParse(doc);
  if (!parsed.success) return { ok: false, failures: edits.map((e) => ({ id: e.id, reason: "invalid" as const })) };
  return { ok: true, resume: parsed.data };
}

/** Where a proposal stands against the current document (no stored state needed). */
export function editStatus(resume: Resume, edit: ResumeEdit): EditStatus {
  if (isSkillGroupEdit(edit)) {
    const exists = resume.skills.some((g) => g.id === edit.target.itemId);
    return edit.op === "add" ? (exists ? "applied" : "pending") : exists ? "pending" : "applied";
  }
  if (edit.op === "rename") return renameStatus(resume as unknown as Plain, edit.target, edit.before, edit.after);
  if (edit.op === "reorder") {
    const list = reorderList(resume as unknown as Plain, edit.target);
    if (!list) return "stale";
    if (sameSequence(list.values, edit.after)) return "applied";
    return isPermutation(list.values, edit.before) ? "pending" : "stale";
  }
  const kind = fieldKind(edit.target);
  const holder = container(resume as unknown as Plain, edit.target);
  if (!kind || !holder) return "stale";
  if (kind === "text") {
    const current = (holder[edit.target.field] as string | undefined) ?? "";
    if (edit.op === "replace" && sameText(current, edit.after)) return "applied";
    return edit.op === "replace" && sameText(current, edit.before) ? "pending" : "stale";
  }
  const list = (holder[edit.target.field] as string[] | undefined) ?? [];
  const has = (text: string) => list.some((v) => sameText(v, text));
  if (edit.op === "add") return has(edit.after) ? "applied" : "pending";
  if (edit.op === "remove") return has(edit.before) ? "pending" : "applied";
  if (findIndex(list, edit.target.index, edit.before) >= 0) return "pending";
  return has(edit.after) ? "applied" : "stale";
}

/** The edit that undoes `edit` (for Undo after accepting). */
export function invertEdit(edit: ResumeEdit): ResumeEdit {
  if (edit.op === "reorder" || edit.op === "rename") return { ...edit, id: `${edit.id}-undo`, before: edit.after, after: edit.before };
  if (edit.op === "replace") return { ...edit, id: `${edit.id}-undo`, before: edit.after, after: edit.before || "" } as ResumeEdit;
  if (edit.op === "add") return { id: `${edit.id}-undo`, op: "remove", target: edit.target, before: edit.after, reason: edit.reason };
  return { id: `${edit.id}-undo`, op: "add", target: edit.target, after: edit.before, reason: edit.reason };
}

/** Which editor section an edit changes ("personal" for the headline). */
export function editSection(edit: EditCore): EditTarget["section"] {
  return edit.target.section;
}
