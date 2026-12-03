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
 * Stored in resumes.analysis: the result after the server's post-filter, with
 * proposal ids, how many suggestions were dropped (a number only), and the
 * content hash it was made from (outdated when the resume's hash differs).
 */
export const StoredAnalysisSchema = AnalysisResultSchema.omit({ suggestions: true }).extend({
  version: z.literal(1),
  suggestions: z.array(ResumeEditSchema).max(8),
  dropped: z.number().int().min(0),
  hash: z.string().min(1).max(64),
  model: z.string().max(100),
  createdAt: z.iso.datetime(),
});
export type StoredAnalysis = z.infer<typeof StoredAnalysisSchema>;
