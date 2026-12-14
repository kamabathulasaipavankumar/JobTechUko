import { z } from "zod";

/**
 * Change proposals ("edits") that AI features (analysis, tailoring, chat) may
 * suggest. They only touch text the user already wrote, in the fields listed
 * in EDITABLE_FIELDS: never names, organizations, roles, dates, degrees,
 * scores, contact details or links.
 *
 * A target is section + item id + field (+ list position), plus the text the
 * proposal expects to find there (`before`). If that text changed, the
 * proposal is stale and doesn't apply.
 */

/** Editable text per section: "text" = one string field, "list" = string[] field. */
export const EDITABLE_FIELDS = Object.freeze({
  personal: { headline: "text" },
  summary: { summary: "text" },
  experience: { bullets: "list" },
  projects: { description: "text", bullets: "list", techStack: "list" },
  education: { highlights: "list" },
  achievements: { description: "text" },
  positionsOfResponsibility: { description: "text" },
  extracurriculars: { description: "text" },
  skills: { skills: "list" },
} as const satisfies Record<string, Record<string, "text" | "list">>);

export type EditableSection = keyof typeof EDITABLE_FIELDS;
export const EDITABLE_SECTIONS = Object.keys(EDITABLE_FIELDS) as EditableSection[];

/** Sections without items (`itemId` must be absent). */
export const SINGLE_VALUE_SECTIONS: readonly EditableSection[] = ["personal", "summary"];

/** List fields where only `add` makes sense (an AI must not rewrite tech names). */
export const ADD_ONLY_FIELDS: Readonly<Record<string, readonly string[]>> = Object.freeze({ projects: ["techStack"] });

const text = z.string().trim().min(1).max(600);

export const EditTargetSchema = z.object({
  section: z.enum(EDITABLE_SECTIONS as [EditableSection, ...EditableSection[]]),
  itemId: z.string().min(1).max(100).optional(),
  field: z.string().min(1).max(40),
  /** Position in a list field (bullets, skills, …). */
  index: z.number().int().min(0).max(50).optional(),
});
export type EditTarget = z.infer<typeof EditTargetSchema>;

const reason = z.string().trim().min(1).max(300);

/**
 * Lists a `reorder` may reorder (Step 2.5; computed in code by tailoring,
 * never proposed by a model). `items` = the section's entries (before/after
 * hold item ids); any other field = that list inside one item (before/after
 * hold the strings); `skills.skills` without an itemId = every group's skills,
 * each reordered inside its own group. A reorder never adds, drops or rewrites anything: `after`
 * must be a permutation of `before`.
 */
export const REORDERABLE_FIELDS: Readonly<Record<string, readonly string[]>> = Object.freeze({
  projects: ["items", "bullets"],
  experience: ["bullets"],
  skills: ["items", "skills"],
});

const replaceEdit = z.object({ op: z.literal("replace"), target: EditTargetSchema, before: z.string().max(600), after: text, reason });
const addEdit = z.object({ op: z.literal("add"), target: EditTargetSchema, before: z.null().optional(), after: text, reason });
const removeEdit = z.object({ op: z.literal("remove"), target: EditTargetSchema, before: text, after: z.null().optional(), reason });
// 400: every skills group's skills in one reorder (14 groups of 25 is the schema's most).
const order = z.array(z.string().trim().min(1).max(600)).min(2).max(400);
const reorderEdit = z.object({ op: z.literal("reorder"), target: EditTargetSchema, before: order, after: order, reason });
/**
 * `rename` (code-made by tailoring, never by a model): skills spelled the
 * job's way ("HTML" -> "HTML5"). `before[i]` becomes `after[i]` wherever it
 * is in the skills groups (`skills.skills` without an itemId); each pair must
 * be the same skill (`isSameSkillSpelling`), checked on apply.
 */
const renames = z.array(z.string().trim().min(1).max(100)).min(1).max(50);
const renameEdit = z.object({ op: z.literal("rename"), target: EditTargetSchema, before: renames, after: renames, reason });

/**
 * The three text operations, without the proposal id (what a model may produce):
 * - replace: a text field, or one element of a list field (`before` = current text)
 * - add: an element to a list field (at `target.index`, or at the end)
 * - remove: one element of a list field (`before` = the element's text)
 */
export const TextEditCoreSchema = z.discriminatedUnion("op", [replaceEdit, addEdit, removeEdit]);
export type TextEditCore = z.infer<typeof TextEditCoreSchema>;

/** Every operation: the text ones plus `reorder` (code-made, see REORDERABLE_FIELDS) and `rename` (code-made). */
export const EditCoreSchema = z.discriminatedUnion("op", [replaceEdit, addEdit, removeEdit, reorderEdit, renameEdit]);
export type EditCore = z.infer<typeof EditCoreSchema>;
export type ReorderEdit = z.infer<typeof reorderEdit> & { id: string };
export type RenameEdit = z.infer<typeof renameEdit> & { id: string };

export const ResumeEditSchema = z.intersection(EditCoreSchema, z.object({ id: z.string().min(1).max(40) }));
export type ResumeEdit = z.infer<typeof ResumeEditSchema>;
export type TextResumeEdit = TextEditCore & { id: string };

/** Is this a text edit (not a reorder or rename)? */
export function isTextEdit<E extends { op: string }>(edit: E): edit is Exclude<E, { op: "reorder" | "rename" }> {
  return edit.op !== "reorder" && edit.op !== "rename";
}
