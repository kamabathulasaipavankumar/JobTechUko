import { z } from "zod";
import { DROP_REASONS, DropReasonsSchema, StoredSuggestionSchema } from "../ai/analysis";
import { EditTargetSchema } from "../edits/schema";
import { AnalysisStepSchema } from "../ai/analysis-stream";
import { ResumeIdSchema } from "../schemas/resume-record";
import { JobExtractionSchema, JobInputSchema } from "./job";
import { UserSkillsSchema } from "./user-skills";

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
export const TailorProposalsRequestSchema = z.object({
  resumeId: ResumeIdSchema,
  jobId: z.uuid(),
  /** "I know this": the student's own skills, treated as resume text for this tailoring (session only). */
  userSkills: UserSkillsSchema.optional(),
});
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

/**
 * DEV SERVER ONLY (the route sends it when NODE_ENV isn't "production"): each
 * proposal the filter removed, with the check and the terms that caused it,
 * so a too-strict filter can be seen. Content: never logged or stored.
 */
const FailedCheckSchema = z.object({
  reason: z.enum(DROP_REASONS),
  terms: z.array(z.string().max(600)).max(20),
});
export const RejectedProposalSchema = z.object({
  /** The first check that failed (what the counts record). */
  reason: z.enum(DROP_REASONS),
  terms: z.array(z.string().max(600)).max(20),
  /** Every check that fails on this proposal, the first one included. */
  checks: z.array(FailedCheckSchema).max(20).default([]),
  /** 1: the model's first answer; 2: its repair, rejected again. */
  round: z.union([z.literal(1), z.literal(2)]).default(1),
  op: z.string().max(20),
  target: EditTargetSchema,
  before: z.string().max(600).nullable(),
  after: z.string().max(600).nullable(),
});
export const ProposalsDebugSchema = z.object({
  rejected: z.array(RejectedProposalSchema).max(40),
  /** Unusable as returned (not a valid edit, an add where nothing can be added, past the wire cap): counts only. */
  wireDropped: z.number().int().min(0),
});
export type ProposalsDebug = z.infer<typeof ProposalsDebugSchema>;

export const ProposalsStreamEventSchema = z.discriminatedUnion("type", [
  ProgressEvent,
  z.object({
    type: z.literal("done"),
    suggestions: z.array(StoredSuggestionSchema).max(TAILOR_MAX_PROPOSALS),
    usageId: z.uuid().optional(),
    /** Proposals the post-filter removed (counts only), for "N suggestions were left out". */
    dropped: z.number().int().min(0),
    dropReasons: DropReasonsSchema,
    debug: ProposalsDebugSchema.optional(),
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
