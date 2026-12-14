import { applyResumeEdits, editStatus } from "../edits/apply";
import { diagnoseEdit, emptyInvalidTargetCounts, resolveEditItem, type InvalidTargetCounts } from "../edits/diagnose";
import { normalizeDashes, plainVerbs } from "../edits/dashes";
import { sameText } from "../edits/same-text";
import { checkNeverDrop } from "../edits/never-drop";
import { checkNeverInvent, emptyNeverInventCounts, type NeverInventCheck, type NeverInventCounts } from "../edits/never-invent";
import { isAddedItem, isBadRewrite } from "../edits/rewrite-rules";
import type { EditTarget, TextResumeEdit } from "../edits/schema";
import { allFidelityFailures, checkRewriteFidelity } from "../edits/rewrite-fidelity";
import { checkUnverifiedClaims } from "../edits/unverified-claims";
import { trimUnverifiedOutcome } from "../edits/unverified-outcomes";
import type { Resume } from "../schemas/resume";
import {
  MAX_SUGGESTIONS,
  emptyDropReasons,
  type AnalysisSuggestion,
  type DropReason,
  type DropReasons,
  type StoredSuggestion,
  type SuggestionPriority,
} from "./analysis";

/** A text proposal with its id and priority (what the post-filter keeps). */
type TextSuggestion = TextResumeEdit & { priority?: SuggestionPriority };

/**
 * Feature-specific additions to the post-filter (tailoring):
 * - `extraCheck` runs after the target / shape checks and the outcome cut, and
 *   before never-invent (so its drops are counted under its own reason)
 * - `allow` gives text never-invent should accept in one proposal (the job's
 *   role title in a headline or summary); numbers in it are never accepted
 * - `sameTerm` lets never-drop accept another spelling of a kept term
 */
export type FilterOptions = {
  /** A reason, or a reason with the terms that caused it (for the rejected list). */
  extraCheck?: (resume: Resume, edit: TextResumeEdit) => DropReason | ExtraDrop | null;
  /** Every failing extra check (for the rejected list); defaults to extraCheck's one. */
  extraChecks?: (resume: Resume, edit: TextResumeEdit) => ExtraDrop[];
  allow?: (edit: TextResumeEdit) => string | undefined;
  /** never-drop: another spelling of a term counts as keeping it (tailoring: TERM_ALIASES). */
  sameTerm?: (term: string, entry: string) => boolean;
  /**
   * Also return every rejected proposal with its reason and the terms that
   * caused it (`rejected`). CONTENT: only for the dev server's debug list and
   * the eval report, never for logs, storage or production responses.
   */
  collectRejected?: boolean;
};

export type ExtraDrop = { reason: DropReason; terms: string[] };

/** A proposal the filter removed, with why (collectRejected only). */
export type RejectedProposal = {
  /** The first check that failed: the one the counts record. */
  reason: DropReason;
  /** Every check that fails on this proposal (the first included), so a false class shows up even behind another. */
  checks: ExtraDrop[];
  /** What the check found: the invented or dropped terms, the praise word, the JD skill, the invalid-target kind. */
  terms: string[];
  op: string;
  target: EditTarget;
  before: string | null;
  after: string | null;
};

/**
 * Server-side post-filter for AI change proposals (pure, unit-tested). First
 * repairs a wrong item id where the text proves which item is meant
 * (resolveEditItem), then drops proposals with an invalid target, that add a
 * line / item / section the resume doesn't have (addedItem: "Relevant
 * coursework") or whose text rewrite is one word (badRewrite), then cuts a
 * trailing outcome clause the entry doesn't
 * state (trimUnverifiedOutcome: ", improving dashboard responsiveness"; counted
 * as unverifiedOutcome, dropped only when nothing meaningful is left), then
 * keeps a proposal only if:
 * - its target exists, is editable and still holds the expected text,
 * - applying it alone yields a valid resume,
 * - it passes the never-invent check (no new numbers or facts),
 * - it adds no unverifiable praise ("proven ability", "expert", "high-traffic"),
 * - it passes the never-drop check (no skill, technology, organization or
 *   number removed from the entry),
 * - it stays faithful to what it rewrites (checkRewriteFidelity): no tool from
 *   another entry, the same activity, ownership ("worked on" stays modest)
 *   and tense (no "Build …" for a past bullet),
 * - it isn't a duplicate of an earlier proposal for the same target.
 * Returns the kept proposals (with stable ids), how many were dropped (removed
 * suggestions only; a cut that keeps the suggestion isn't a drop), the
 * count per reason, the invalid-target drops split by why (diagnoseEdit) and
 * the never-invent drops split by sub-check (each sub-check once per proposal).
 * Dashes (U+2010–U+2015, U+2212) become "-" before any check, so the kept
 * text uses "-" too. At most MAX_SUGGESTIONS survive, highest priority first;
 * the rest count as overLimit (capped AFTER filtering, so a dropped proposal
 * never takes a slot).
 * Counts only: the dropped content is never logged.
 */
export function filterSuggestions(resume: Resume, suggestions: readonly AnalysisSuggestion[], options: FilterOptions = {}) {
  const kept: TextSuggestion[] = [];
  const seen = new Set<string>();
  const reasons = emptyDropReasons();
  const invalidTargets = emptyInvalidTargetCounts();
  const neverInventChecks = emptyNeverInventCounts();
  const rejected: RejectedProposal[] = [];
  suggestions.forEach((suggestion, i) => {
    // Dashes first: models write U+2011 "real‑time" and U+2013/U+2212 for "-"; every check and the kept text use "-".
    const normalized = withPlainDashes(suggestion);
    // Repair a wrong item id when the expected text pins down exactly one item (never a guess).
    const resolved = resolveEditItem(resume, { ...normalized, id: `s${i + 1}` } as TextSuggestion);
    const count = (reason: DropReason, edit: TextResumeEdit, checks: readonly NeverInventCheck[] = [], terms: readonly string[] = []) => {
      reasons[reason]++;
      const invalid = reason === "invalidTarget" ? (diagnoseEdit(resume, edit) ?? "invalidResult") : null;
      if (invalid) invalidTargets[invalid]++;
      for (const check of checks) neverInventChecks[check]++;
      if (options.collectRejected) {
        const first = { reason, terms: invalid ? [invalid] : [...terms] };
        const others = reason === "invalidTarget" || reason === "duplicate" ? [] : failingChecks(resume, edit, options).filter((c) => c.reason !== reason);
        rejected.push({
          reason,
          checks: [first, ...others],
          terms: first.terms,
          op: edit.op,
          target: edit.target,
          before: typeof edit.before === "string" ? edit.before : null,
          after: typeof edit.after === "string" ? edit.after : null,
        });
      }
    };
    // Target and shape first: these are counted under their real problem, before any text check.
    const shape = shapeReason(resume, resolved);
    if (shape) return count(shape, resolved);
    const outcome = trimUnverifiedOutcome(resume, resolved);
    // Nothing but an outcome clause.
    if (outcome.status === "empty") return count("unverifiedOutcome", resolved, [], ["only an outcome the resume doesn't state"]);
    const edit = outcome.status === "cut" ? outcome.edit : resolved;
    const key = JSON.stringify([edit.op, edit.target.section, edit.target.itemId, edit.target.field, edit.before ?? edit.after]);
    const { reason, checks, terms } = dropReason(resume, edit, seen.has(key), options);
    if (reason) return count(reason, edit, checks, terms);
    if (outcome.status === "cut") reasons.unverifiedOutcome++;
    seen.add(key);
    kept.push(edit);
  });
  // At most MAX_SUGGESTIONS survivors, highest priority first (stable): the rest count as overLimit.
  const capped = [...kept].sort((a, b) => PRIORITY_RANK[a.priority ?? "medium"] - PRIORITY_RANK[b.priority ?? "medium"]);
  const shown = new Set(capped.slice(0, MAX_SUGGESTIONS));
  reasons.overLimit += capped.length - shown.size;
  const final: StoredSuggestion[] = kept.filter((k) => shown.has(k));
  if (options.collectRejected) {
    for (const k of kept) if (!shown.has(k)) rejected.push({ reason: "overLimit", checks: [{ reason: "overLimit", terms: [] }], terms: [], op: k.op, target: k.target, before: k.before ?? null, after: k.after ?? null });
  }
  return { kept: final, dropped: suggestions.length - final.length, reasons, invalidTargets, neverInventChecks, rejected };
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

function withPlainDashes(s: AnalysisSuggestion): AnalysisSuggestion {
  const out: Record<string, unknown> = { ...s };
  if (typeof s.before === "string") out.before = normalizeDashes(s.before);
  if (typeof s.after === "string") out.after = plainVerbs(normalizeDashes(s.after), s.before);
  return out as AnalysisSuggestion;
}

type Drop = { reason: DropReason | null; checks: readonly NeverInventCheck[]; terms: readonly string[] };

function dropReason(resume: Resume, edit: TextResumeEdit, duplicate: boolean, options: FilterOptions): Drop {
  const drop = (reason: DropReason | null, checks: readonly NeverInventCheck[] = [], terms: readonly string[] = []): Drop => ({ reason, checks, terms });
  const shape = shapeReason(resume, edit);
  if (shape) return drop(shape);
  const extra = options.extraCheck?.(resume, edit);
  if (extra) return typeof extra === "string" ? drop(extra) : drop(extra.reason, [], extra.terms);
  const invent = checkNeverInvent(resume, edit, { allow: options.allow?.(edit) });
  if (!invent.ok) return drop(invent.reason === "number" ? "neverInventNumber" : "neverInventTerm", invent.checks, invent.found);
  const claims = checkUnverifiedClaims(resume, edit);
  if (!claims.ok) return drop("unverifiedClaim", [], claims.found);
  const kept = checkNeverDrop(resume, edit, { sameTerm: options.sameTerm });
  if (!kept.ok) return drop("neverDrop", [], kept.dropped);
  // The rewrite still says what the student wrote: same tools, activity, ownership and tense.
  const fidelity = checkRewriteFidelity(resume, edit);
  if (!fidelity.ok) return drop(fidelity.check, [], fidelity.found);
  // Last, so a bad proposal is counted under its real problem, not as a repeat.
  return drop(duplicate ? "duplicate" : null);
}

/**
 * Every check that fails on one proposal, each run on its own (the filter
 * itself stops at the first). For the rejected list only (dev server, eval).
 */
export function failingChecks(resume: Resume, edit: TextResumeEdit, options: FilterOptions = {}): ExtraDrop[] {
  const out: ExtraDrop[] = [];
  const shape = shapeReason(resume, edit);
  if (shape) return [{ reason: shape, terms: [] }];
  const outcome = trimUnverifiedOutcome(resume, edit);
  if (outcome.status !== "unchanged") out.push({ reason: "unverifiedOutcome", terms: [] });
  const text = outcome.status === "cut" ? outcome.edit : edit;
  const extras = options.extraChecks?.(resume, text) ?? [];
  if (!options.extraChecks) {
    const extra = options.extraCheck?.(resume, text);
    if (extra) extras.push(typeof extra === "string" ? { reason: extra, terms: [] } : extra);
  }
  out.push(...extras);
  const invent = checkNeverInvent(resume, text, { allow: options.allow?.(text) });
  if (!invent.ok) out.push({ reason: invent.reason === "number" ? "neverInventNumber" : "neverInventTerm", terms: invent.found });
  const claims = checkUnverifiedClaims(resume, text);
  if (!claims.ok) out.push({ reason: "unverifiedClaim", terms: claims.found });
  const kept = checkNeverDrop(resume, text, { sameTerm: options.sameTerm });
  if (!kept.ok) out.push({ reason: "neverDrop", terms: kept.dropped });
  out.push(...allFidelityFailures(resume, text).map((f) => ({ reason: f.check, terms: f.found })));
  return out;
}

/** Target, then shape: an invalid target, an added line / item / section, a one-word rewrite. */
function shapeReason(resume: Resume, edit: TextResumeEdit): DropReason | null {
  if (editStatus(resume, edit) !== "pending" || !applyResumeEdits(resume, [edit]).ok) return "invalidTarget";
  if (isAddedItem(edit)) return "addedItem";
  // "Jest" -> "Jest": nothing changes.
  if (edit.op === "replace" && sameText(edit.before, edit.after)) return "badRewrite";
  if (isBadRewrite(edit)) return "badRewrite";
  return null;
}

export function totalDropped(reasons: DropReasons | InvalidTargetCounts | NeverInventCounts): number {
  return Object.values(reasons).reduce((sum, n) => sum + n, 0);
}

/** Adds two sets of invalid-target counts. */
export function addInvalidTargets(a: InvalidTargetCounts, b: InvalidTargetCounts): InvalidTargetCounts {
  return Object.fromEntries(Object.entries(a).map(([k, n]) => [k, n + b[k as keyof InvalidTargetCounts]])) as InvalidTargetCounts;
}

/** What the analysis task returns besides the result: proposals unusable as returned, by why (counts only). */
export type AnalysisWireDrops = {
  /** Not a valid edit as returned (non-editable section/field, bad shape), by reason. */
  discarded: InvalidTargetCounts;
  /** Adds where nothing can be added (a new achievement, a coursework line). */
  addedItems: number;
  /** Beyond the wire's hard cap of returned proposals. */
  overLimit: number;
};

/**
 * The whole post-filter for one analysis: filterSuggestions plus the drops the
 * wire parser already counted. Used by the analysis route and the eval harness,
 * so both measure the same thing. `droppedSuggestions` counts removed
 * suggestions only (a cut outcome clause keeps its suggestion).
 */
export function postFilterAnalysis(
  resume: Resume,
  suggestions: readonly AnalysisSuggestion[],
  wire: AnalysisWireDrops,
  options: FilterOptions = {},
) {
  const filtered = filterSuggestions(resume, suggestions, options);
  const dropReasons: DropReasons = {
    ...filtered.reasons,
    invalidTarget: filtered.reasons.invalidTarget + totalDropped(wire.discarded),
    addedItem: filtered.reasons.addedItem + wire.addedItems,
    overLimit: filtered.reasons.overLimit + wire.overLimit,
  };
  return {
    suggestions: filtered.kept,
    dropReasons,
    invalidTargets: addInvalidTargets(filtered.invalidTargets, wire.discarded),
    neverInventChecks: filtered.neverInventChecks,
    /** Empty unless options.collectRejected (dev and eval only: content). */
    rejected: filtered.rejected,
    droppedSuggestions: filtered.dropped + totalDropped(wire.discarded) + wire.addedItems + wire.overLimit,
  };
}
