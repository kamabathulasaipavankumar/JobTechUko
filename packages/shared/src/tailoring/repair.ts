import type { DropReason } from "../ai/analysis";
import type { ExtraDrop, RejectedProposal } from "../ai/suggestion-filter";
import type { EditTarget } from "../edits/schema";

/**
 * The repair round (tailoring): after filtering, the proposals the filter
 * rejected go back to the model ONCE with their exact reasons, asking for a
 * corrected version or to skip it. Repaired proposals then go through every
 * filter again. Pure helpers: which proposals to send and what to tell the
 * model; the call itself is the caller's (same request, same reservation).
 */

/** Reasons a corrected rewrite can fix. Not: an invalid target, an added line, a one-word or no-change rewrite, a repeat, the cap. */
const REPAIRABLE: ReadonlySet<DropReason> = new Set<DropReason>([
  "neverInventNumber",
  "neverInventTerm",
  "unverifiedClaim",
  "unverifiedOutcome",
  "neverDrop",
  "toolNotInEntry",
  "activityChanged",
  "ownershipInflated",
  "tenseChanged",
  "jdSkillNotInResume",
  "jdStuffing",
  "jdResponsibility",
]);

/** At most this many proposals go back (the prompt stays small: Groq's free tier is ~8k tokens a minute). */
export const MAX_REPAIRS = 6;

export type RepairRequest = {
  target: EditTarget;
  /** The current text (what the proposal must keep rewriting). */
  before: string;
  /** What the model proposed and the filter rejected. */
  rejected: string;
  /** Why, in words the model can act on ("dropped: TypeScript, Next.js"). */
  reasons: string[];
};

const list = (terms: readonly string[]) => terms.slice(0, 8).join(", ");

/** One failing check as an instruction the model can act on. */
export function repairReason({ reason, terms }: ExtraDrop): string {
  switch (reason) {
    case "neverDrop":
      return `dropped: ${list(terms)} (keep every one of them)`;
    case "neverInventTerm":
    case "jdSkillNotInResume":
      return `added: ${list(terms)} not in your resume`;
    case "toolNotInEntry":
      return `added: ${list(terms)}, which this entry never mentions (only tools this entry already names)`;
    case "neverInventNumber":
      return `added a number or years the resume doesn't state: ${list(terms)}`;
    case "unverifiedClaim":
      return `added a claim the resume doesn't support: ${list(terms)}`;
    case "unverifiedOutcome":
      return "added an outcome or result the resume doesn't state (describe what was done, not what it achieved)";
    case "activityChanged":
      return "changed the activity: say what the original says, in better words";
    case "ownershipInflated":
      return terms.some((t) => t.endsWith("->"))
        ? `made the claim stronger: keep a modest verb like the original's "${terms[0]!.replace(/\s*->$/, "")}"`
        : `made the claim stronger: don't add ${list(terms)}`;
    case "tenseChanged":
      return "changed the tense: keep the original's past tense (no \"Build …\" or \"Write …\")";
    case "jdResponsibility":
      return `copied the job's responsibility: ${list(terms)} (the resume doesn't say this)`;
    case "jdStuffing":
      return "too many job keywords: name fewer, in natural sentences";
    default:
      return reason;
  }
}

/**
 * The rejected proposals worth one repair: rewrites (replace with text)
 * whose failing checks are all fixable by rewording. A proposal with a
 * shape problem (invalid target, added line, one-word or no-change rewrite,
 * duplicate, over the cap) is never sent back.
 */
export function repairRequests(rejected: readonly RejectedProposal[]): RepairRequest[] {
  return rejected
    .filter((r) => r.op === "replace" && r.before !== null && r.after !== null && r.checks.length > 0)
    .filter((r) => r.checks.every((c) => REPAIRABLE.has(c.reason)))
    .slice(0, MAX_REPAIRS)
    .map((r) => ({ target: r.target, before: r.before!, rejected: r.after!, reasons: r.checks.map(repairReason) }));
}
