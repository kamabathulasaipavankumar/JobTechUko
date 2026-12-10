import { z } from "zod";
import { DropReasonsSchema, StoredSuggestionSchema } from "../ai/analysis";
import { AnalysisStepSchema } from "../ai/analysis-stream";
import { ResumeIdSchema } from "../schemas/resume-record";
import { JobExtractionSchema, JobInputSchema } from "./job";

/**
 * The Tailor page's two routes answer with NDJSON, like the analysis route:
 * real progress steps, then exactly one `done` or `error` (a friendly message;
 * `code` is a machine-readable reason, never content). Read them with
 * createLineSplitter + parseMatchEvent / parseProposalsEvent. Shared so the
 * mobile app can call the same routes.
 *
 * Steps: started (quota reserved), answered (the AI answered; a Cancel no
 * longer refunds), checked (validated / post-filtered), stored (the job is
 * saved: Match only).
 */

/** POST /api/tailor/match */
export const TailorMatchRequestSchema = JobInputSchema.extend({ resumeId: ResumeIdSchema });
export type TailorMatchRequest = z.input<typeof TailorMatchRequestSchema>;

/** POST /api/tailor/proposals */
export const TailorProposalsRequestSchema = z.object({ resumeId: ResumeIdSchema, jobId: z.uuid() });
export type TailorProposalsRequest = z.input<typeof TailorProposalsRequestSchema>;

/** The job as the Tailor page shows it. */
export const TailorJobSchema = z.object({
  id: z.uuid(),
  title: z.string().min(1).max(200),
  company: z.string().max(150).nullable(),
});
export type TailorJob = z.infer<typeof TailorJobSchema>;

const ErrorEvent = z.object({ type: z.literal("error"), error: z.string().min(1).max(300), code: z.string().max(40).optional() });
const ProgressEvent = z.object({ type: z.literal("progress"), step: AnalysisStepSchema });

export const MatchStreamEventSchema = z.discriminatedUnion("type", [
  ProgressEvent,
  z.object({
    type: z.literal("done"),
    job: TailorJobSchema,
    extraction: JobExtractionSchema,
    /** True when this JD was already extracted for the user (same JD = same job): no AI call, nothing counted. */
    reused: z.boolean(),
  }),
  ErrorEvent,
]);
export type MatchStreamEvent = z.infer<typeof MatchStreamEventSchema>;

/** AI proposals (at most MAX_SUGGESTIONS) plus the reorders computed in code. */
export const TAILOR_MAX_PROPOSALS = 30;

export const ProposalsStreamEventSchema = z.discriminatedUnion("type", [
  ProgressEvent,
  z.object({
    type: z.literal("done"),
    suggestions: z.array(StoredSuggestionSchema).max(TAILOR_MAX_PROPOSALS),
    /** Proposals the post-filter removed (counts only), for "N suggestions were left out". */
    dropped: z.number().int().min(0),
    dropReasons: DropReasonsSchema,
  }),
  ErrorEvent,
]);
export type ProposalsStreamEvent = z.infer<typeof ProposalsStreamEventSchema>;

function parseWith<T>(schema: z.ZodType<T>, line: string): T | null {
  try {
    const parsed = schema.safeParse(JSON.parse(line));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

/** One NDJSON line -> a validated event, or null when it isn't one (ignored by readers). */
export const parseMatchEvent = (line: string) => parseWith(MatchStreamEventSchema, line);
export const parseProposalsEvent = (line: string) => parseWith(ProposalsStreamEventSchema, line);
