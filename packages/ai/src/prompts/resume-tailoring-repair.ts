import {
  emptyInvalidTargetCounts,
  postFilterTailoring,
  repairRequests,
  untrusted,
  untrustedDataRule,
  type AnalysisSuggestion,
  type JobExtraction,
  type RepairRequest,
  type Resume,
} from "@jobtechuko/shared";
import { defineTask } from "../task";
import { editableTargets } from "./editable-targets";
import { slimResumeForAi } from "./resume-analysis";
import { RESUME_TAILORING_INSTRUCTIONS, TailoringTaskOutputSchema, jobForAi, tailoringWire, type TailoringTaskOutput } from "./resume-tailoring";

/**
 * Tailoring's repair round: the proposals the filter rejected go back to the
 * model ONCE, each with its exact reasons ("dropped: TypeScript, Next.js"),
 * asking for a corrected version of the same target or to skip it. Only
 * targets that were sent back are accepted from the answer; every repaired
 * proposal goes through all the filters again. It runs as a follow-up inside
 * the tailoring's own reservation (runMeteredTask), so it is never metered as
 * a tailoring of its own.
 */

export type TailoringRepairInput = { resume: Resume; extraction: JobExtraction; requests: RepairRequest[] };

export const RESUME_TAILORING_REPAIR_INSTRUCTIONS = [
  RESUME_TAILORING_INSTRUCTIONS,
  untrustedDataRule(["rejected"]),
  "REPAIR ROUND. <rejected> lists proposals you made that were rejected, each with its `target`, the current text (`before`), your rejected text and the `reasons` it was rejected.",
  "For each one, either return ONE corrected proposal for the SAME target with the SAME `before` that fixes EVERY reason, or leave it out. Never return a proposal for any other target.",
  'Fix exactly what each reason says: "dropped: X" -> keep X; "added: X not in your resume" -> remove X; "changed the activity" -> say what the original says, in better words; "made the claim stronger" -> keep the original\'s modest wording; "changed the tense" -> keep past tense.',
  "If the only fix is to repeat the current text, leave it out.",
].join("\n");

export const resumeTailoringRepairTask = defineTask<TailoringRepairInput, TailoringTaskOutput>({
  name: "resume-tailoring-repair",
  version: 1,
  feature: "tailoring",
  schema: TailoringTaskOutputSchema,
  wire: tailoringWire,
  strictSchema: true,
  maxOutputTokens: 1_500,
  instructions: RESUME_TAILORING_REPAIR_INSTRUCTIONS,
  prompt: ({ resume, extraction, requests }) =>
    [
      untrusted("resume", JSON.stringify(slimResumeForAi(resume)), 30_000),
      untrusted("editable_targets", editableTargets(resume), 10_000),
      untrusted("job", JSON.stringify(jobForAi(resume, extraction)), 6_000),
      untrusted("rejected", JSON.stringify(requests), 8_000),
    ].join("\n"),
  // The fake provider never repairs: e2e and CI see the first answer only.
  fake: () => ({ suggestions: [], discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 }),
});

/* --------------------------------------------------------- the round */

type Filtered = ReturnType<typeof postFilterTailoring>;

export type RepairStats = {
  /** Rejected proposals sent back. */
  sent: number;
  /** Repaired proposals the filters then kept. */
  kept: number;
  /** Why the round didn't run or failed: "none" (nothing to repair), an error code. */
  skipped?: string;
};

export type TailoringWithRepair = {
  /** What the first answer gave, filtered (kept before repair). */
  first: Filtered;
  /** The final proposals: first-pass survivors plus repaired ones that pass every filter. */
  final: Filtered;
  repair: RepairStats;
  /** Repaired proposals the filters rejected again (dev list and eval only: content). */
  rejectedRepairs: Filtered["rejected"];
};

/** One call that may fail: the repair follow-up (runMeteredTask's `followUp`, or a direct call in the eval). */
export type RepairCall = (task: typeof resumeTailoringRepairTask, input: TailoringRepairInput) => Promise<TailoringTaskOutput>;

const sameTarget = (s: AnalysisSuggestion, r: RepairRequest) =>
  s.target.section === r.target.section &&
  (s.target.itemId ?? null) === (r.target.itemId ?? null) &&
  s.target.field === r.target.field &&
  (s.target.index ?? null) === (r.target.index ?? null) &&
  s.op === "replace" &&
  s.before === r.before;

/**
 * Filters the first answer, sends what the filter rejected back ONCE
 * (repairRequests: fixable rewrites only), and filters the survivors plus the
 * repairs again. A failed or cancelled repair keeps the first result. The
 * answer may only touch targets that were sent back.
 */
export async function tailorWithRepair(
  resume: Resume,
  extraction: JobExtraction,
  answer: TailoringTaskOutput,
  call: RepairCall,
  { collectRejected = false }: { collectRejected?: boolean } = {},
): Promise<TailoringWithRepair> {
  const { suggestions, ...wire } = answer;
  const first = postFilterTailoring(resume, suggestions, wire, extraction, { collectRejected: true });
  const firstOut = collectRejected ? first : { ...first, rejected: [] };
  const requests = repairRequests(first.rejected);
  if (requests.length === 0) return { first: firstOut, final: firstOut, repair: { sent: 0, kept: 0, skipped: "none" }, rejectedRepairs: [] };
  let repaired: AnalysisSuggestion[];
  try {
    const out = await call(resumeTailoringRepairTask, { resume, extraction, requests });
    repaired = out.suggestions.filter((s) => requests.some((r) => sameTarget(s, r)));
  } catch (error) {
    const code = error instanceof Error && "code" in error ? String((error as { code: unknown }).code) : "failed";
    return { first: firstOut, final: firstOut, repair: { sent: requests.length, kept: 0, skipped: code }, rejectedRepairs: [] };
  }
  const second = postFilterTailoring(resume, repaired, { discarded: emptyInvalidTargetCounts(), addedItems: 0, overLimit: 0 }, extraction, { collectRejected });
  // The survivors first (they keep their place), then the repairs; one more pass applies the cap and drops repeats.
  const merged = postFilterTailoring(resume, [...first.suggestions, ...second.suggestions] as AnalysisSuggestion[], wire, extraction);
  const kept = merged.suggestions.filter((s) => s.op !== "reorder" && requests.some((r) => sameTarget(s as AnalysisSuggestion, r))).length;
  const final: Filtered = {
    ...merged,
    // What the model's answers lost in the end: the first pass's drops, less the ones repaired.
    dropReasons: first.dropReasons,
    invalidTargets: first.invalidTargets,
    neverInventChecks: first.neverInventChecks,
    droppedSuggestions: Math.max(0, first.droppedSuggestions - kept),
    rejected: collectRejected ? first.rejected : [],
  };
  return { first: firstOut, final, repair: { sent: requests.length, kept }, rejectedRepairs: collectRejected ? second.rejected : [] };
}
