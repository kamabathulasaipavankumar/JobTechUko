import { z } from "zod";
import { EditCoreSchema, ResumeEditSchema } from "../edits/schema";
import { SectionKeySchema } from "../schemas/resume";

/** "personal" (Basics) plus every resume section. */
export const AnalysisSectionSchema = z.union([z.literal("personal"), SectionKeySchema]);

const line = z.string().trim().min(1).max(300);

/** What the model must return for "Get AI feedback" (validated with zod). */
export const AnalysisResultSchema = z.object({
  summary: z.string().trim().min(1).max(600),
  strengths: z.array(line).max(5),
  gaps: z.array(line).max(5),
  sections: z.array(z.object({ section: AnalysisSectionSchema, feedback: z.string().trim().min(1).max(400) })).max(11),
  suggestions: z.array(EditCoreSchema).max(8),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

/**
 * Why AI proposals were dropped, as counts only (never the text). Logged on
 * the server and stored with the analysis, so the rules can be tuned.
 * - neverInventNumber / neverInventTerm: the new text adds a number, or a
 *   skill / organization / degree / tool the resume doesn't have
 * - neverDrop: the new text removes a skill, technology, organization or
 *   number that the entry no longer has anywhere
 * - invalidTarget: not a valid edit as returned, an unknown or non-editable
 *   target, stale `before` text, or a result that fails the resume schema
 * - duplicate: the same change proposed twice
 */
export const DROP_REASONS = ["neverInventNumber", "neverInventTerm", "neverDrop", "invalidTarget", "duplicate"] as const;
export type DropReason = (typeof DROP_REASONS)[number];
export const DropReasonsSchema = z.object(
  Object.fromEntries(DROP_REASONS.map((r) => [r, z.number().int().min(0)])) as Record<DropReason, z.ZodNumber>,
);
export type DropReasons = Record<DropReason, number>;
export const emptyDropReasons = (): DropReasons =>
  Object.fromEntries(DROP_REASONS.map((r) => [r, 0])) as DropReasons;

/**
 * Stored in resumes.analysis: the result after the server's post-filter, with
 * proposal ids, how many suggestions were dropped (a number only), and the
 * content hash it was made from (outdated when the resume's hash differs).
 */
export const StoredAnalysisSchema = AnalysisResultSchema.omit({ suggestions: true }).extend({
  version: z.literal(1),
  suggestions: z.array(ResumeEditSchema).max(8),
  dropped: z.number().int().min(0),
  /** Per-reason counts (analyses stored before this field have only `dropped`). */
  dropReasons: DropReasonsSchema.optional(),
  hash: z.string().min(1).max(64),
  model: z.string().max(100),
  createdAt: z.iso.datetime(),
});
export type StoredAnalysis = z.infer<typeof StoredAnalysisSchema>;
