import { z } from "zod";
import { INVALID_TARGET_REASONS, type InvalidTargetReason } from "../edits/diagnose";
import { NEVER_INVENT_CHECKS, type NeverInventCheck } from "../edits/never-invent";
import { ResumeEditSchema, TextEditCoreSchema } from "../edits/schema";
import { SectionKeySchema } from "../schemas/resume";

/** "personal" (Basics) plus every resume section. */
export const AnalysisSectionSchema = z.union([z.literal("personal"), SectionKeySchema]);

const line = z.string().trim().min(1).max(300);

/**
 * How much a suggestion is likely to help an application, rated by the model
 * (Step 2.4b). Optional: analyses stored before it show as "medium".
 */
export const SUGGESTION_PRIORITIES = ["high", "medium", "low"] as const;
export const SuggestionPrioritySchema = z.enum(SUGGESTION_PRIORITIES);
export type SuggestionPriority = z.infer<typeof SuggestionPrioritySchema>;
const prioritized = z.object({ priority: SuggestionPrioritySchema.optional() });

/** Suggestions shown per analysis. The post-filter keeps at most this many (highest priority first). */
export const MAX_SUGGESTIONS = 8;

/** An AI suggestion: a change proposal plus its priority. */
export const AnalysisSuggestionSchema = z.intersection(TextEditCoreSchema, prioritized);
export type AnalysisSuggestion = z.infer<typeof AnalysisSuggestionSchema>;
/** A stored suggestion: with its id (a ResumeEdit) and priority. */
export const StoredSuggestionSchema = z.intersection(ResumeEditSchema, prioritized);
export type StoredSuggestion = z.infer<typeof StoredSuggestionSchema>;
/** A stored text suggestion (replace / add / remove): what "Get AI feedback" stores; never a reorder or rename. */
export type TextSuggestion = Exclude<StoredSuggestion, { op: "reorder" | "rename" }>;

/** What the model must return for "Get AI feedback" (validated with zod). */
export const AnalysisResultSchema = z.object({
  summary: z.string().trim().min(1).max(600),
  strengths: z.array(line).max(5),
  gaps: z.array(line).max(5),
  sections: z.array(z.object({ section: AnalysisSectionSchema, feedback: z.string().trim().min(1).max(400) })).max(11),
  suggestions: z.array(AnalysisSuggestionSchema).max(MAX_SUGGESTIONS),
});
export type AnalysisResult = z.infer<typeof AnalysisResultSchema>;

/**
 * Why AI proposals were dropped, as counts only (never the text). Logged on
 * the server and stored with the analysis, so the rules can be tuned.
 * - neverInventNumber / neverInventTerm: the new text adds a number, or a
 *   skill / organization / degree / tool the resume doesn't have
 * - unverifiedClaim: the new text adds unverifiable praise (PRAISE_TERMS:
 *   "proven ability", "expert", "high-traffic", ...) the resume doesn't use
 * - unverifiedOutcome: the new text ended in an outcome clause the entry
 *   doesn't state (", improving dashboard responsiveness"). The clause is CUT
 *   and the suggestion kept; it's dropped only when nothing meaningful is left.
 *   So this counts cuts, kept or not, and the reasons can add up to more than
 *   `dropped` (which counts removed suggestions only).
 * - neverDrop: the new text removes a skill, technology, organization or
 *   number that the entry no longer has anywhere
 * - invalidTarget: not a valid edit as returned, an unknown or non-editable
 *   target, stale `before` text, or a result that fails the resume schema
 * - addedItem: adds a line, item or section the resume doesn't have
 *   ("Relevant coursework", a new achievement, a new bullet); only a skill
 *   (skills list, tech stack) or an empty headline / summary may be added
 * - badRewrite: a text rewrite that is a single word ("Express" as a bullet)
 * - toolNotInEntry: a bullet or description gains a tool its entry never names
 *   (TypeScript moved onto an internship that didn't use it)
 * - ownershipInflated: "worked on / helped / supported …" turned into a
 *   stronger claim, or "designed / architected / from scratch …" added
 * - tenseChanged: a past bullet made imperative ("Build …") or present on an
 *   entry that has ended
 * - activityChanged: the rewrite describes a different activity (under 60% of
 *   the original's content words kept, or 3+ new words the entry doesn't have)
 * - jdSkillNotInResume (tailoring): the new text names a skill or tool from the
 *   job description that the resume doesn't mention anywhere (any spelling)
 * - jdStuffing (tailoring): a headline with more than 3, or a summary with more
 *   than 10, of the job description's terms (keyword stuffing)
 * - jdResponsibility (tailoring): the new text adds a phrase from the job's
 *   responsibilities the resume doesn't support ("handling loading and error
 *   states")
 * - duplicate: the same change proposed twice
 * - overLimit: a usable proposal beyond MAX_SUGGESTIONS (lowest priority
 *   first), or beyond the wire's hard cap of returned proposals
 */
export const DROP_REASONS = [
  "neverInventNumber",
  "neverInventTerm",
  "unverifiedClaim",
  "unverifiedOutcome",
  "neverDrop",
  "invalidTarget",
  "addedItem",
  "badRewrite",
  "toolNotInEntry",
  "activityChanged",
  "ownershipInflated",
  "tenseChanged",
  "jdSkillNotInResume",
  "jdStuffing",
  "jdResponsibility",
  "duplicate",
  "overLimit",
] as const;
export type DropReason = (typeof DROP_REASONS)[number];
/** A count; 0 when missing, so analyses stored before a reason existed still parse. */
const count = () => z.number().int().min(0).default(0);
export const DropReasonsSchema = z.object(
  Object.fromEntries(DROP_REASONS.map((r) => [r, count()])) as Record<DropReason, ReturnType<typeof count>>,
);
export type DropReasons = Record<DropReason, number>;
export const emptyDropReasons = (): DropReasons =>
  Object.fromEntries(DROP_REASONS.map((r) => [r, 0])) as DropReasons;

/** The `invalidTarget` drops split by why (see INVALID_TARGET_REASONS). Counts only. */
export const InvalidTargetsSchema = z.object(
  Object.fromEntries(INVALID_TARGET_REASONS.map((r) => [r, z.number().int().min(0)])) as Record<InvalidTargetReason, z.ZodNumber>,
);

/**
 * Which never-invent sub-checks fired on the dropped proposals (one count per
 * sub-check per proposal, so a proposal with a new number AND a new tool counts
 * twice; the sum can exceed neverInventNumber + neverInventTerm). Counts only.
 */
export const NeverInventChecksSchema = z.object(
  Object.fromEntries(NEVER_INVENT_CHECKS.map((c) => [c, count()])) as Record<NeverInventCheck, ReturnType<typeof count>>,
);

/**
 * Stored in resumes.analysis: the result after the server's post-filter, with
 * proposal ids, how many suggestions were dropped (a number only), and the
 * content hash it was made from (outdated when the resume's hash differs).
 */
export const StoredAnalysisSchema = AnalysisResultSchema.omit({ suggestions: true }).extend({
  version: z.literal(1),
  suggestions: z.array(StoredSuggestionSchema).max(MAX_SUGGESTIONS),
  dropped: z.number().int().min(0),
  /** Per-reason counts (analyses stored before this field have only `dropped`). */
  dropReasons: DropReasonsSchema.optional(),
  /** Why `invalidTarget` drops happened (analyses stored before this field don't have it). */
  invalidTargets: InvalidTargetsSchema.optional(),
  /** Which never-invent sub-checks fired (analyses stored before this field don't have it). */
  neverInventChecks: NeverInventChecksSchema.optional(),
  hash: z.string().min(1).max(64),
  model: z.string().max(100),
  createdAt: z.iso.datetime(),
});
export type StoredAnalysis = z.infer<typeof StoredAnalysisSchema>;
