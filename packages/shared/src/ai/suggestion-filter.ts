import { applyResumeEdits, editStatus } from "../edits/apply";
import { diagnoseEdit, emptyInvalidTargetCounts, resolveEditItem, type InvalidTargetCounts } from "../edits/diagnose";
import { normalizeDashes } from "../edits/dashes";
import { checkNeverDrop } from "../edits/never-drop";
import { checkNeverInvent, emptyNeverInventCounts, type NeverInventCheck, type NeverInventCounts } from "../edits/never-invent";
import { isAddedItem, isBadRewrite } from "../edits/rewrite-rules";
import type { TextResumeEdit } from "../edits/schema";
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
  extraCheck?: (resume: Resume, edit: TextResumeEdit) => DropReason | null;
  allow?: (edit: TextResumeEdit) => string | undefined;
  /** never-drop: another spelling of a term counts as keeping it (tailoring: TERM_ALIASES). */
  sameTerm?: (term: string, entry: string) => boolean;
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
  suggestions.forEach((suggestion, i) => {
    // Dashes first: models write U+2011 "real‑time" and U+2013/U+2212 for "-"; every check and the kept text use "-".
    const normalized = withPlainDashes(suggestion);
    // Repair a wrong item id when the expected text pins down exactly one item (never a guess).
    const resolved = resolveEditItem(resume, { ...normalized, id: `s${i + 1}` } as TextSuggestion);
    const count = (reason: DropReason, edit: TextResumeEdit, checks: readonly NeverInventCheck[] = []) => {
      reasons[reason]++;
      if (reason === "invalidTarget") invalidTargets[diagnoseEdit(resume, edit) ?? "invalidResult"]++;
      for (const check of checks) neverInventChecks[check]++;
    };
    // Target and shape first: these are counted under their real problem, before any text check.
    const shape = shapeReason(resume, resolved);
    if (shape) return count(shape, resolved);
    const outcome = trimUnverifiedOutcome(resume, resolved);
    // Nothing but an outcome clause.
    if (outcome.status === "empty") return count("unverifiedOutcome", resolved);
    const edit = outcome.status === "cut" ? outcome.edit : resolved;
    const key = JSON.stringify([edit.op, edit.target.section, edit.target.itemId, edit.target.field, edit.before ?? edit.after]);
    const { reason, checks } = dropReason(resume, edit, seen.has(key), options);
    if (reason) return count(reason, edit, checks);
    if (outcome.status === "cut") reasons.unverifiedOutcome++;
    seen.add(key);
    kept.push(edit);
  });
  // At most MAX_SUGGESTIONS survivors, highest priority first (stable): the rest count as overLimit.
  const capped = [...kept].sort((a, b) => PRIORITY_RANK[a.priority ?? "medium"] - PRIORITY_RANK[b.priority ?? "medium"]);
  const shown = new Set(capped.slice(0, MAX_SUGGESTIONS));
  reasons.overLimit += capped.length - shown.size;
  const final: StoredSuggestion[] = kept.filter((k) => shown.has(k));
  return { kept: final, dropped: suggestions.length - final.length, reasons, invalidTargets, neverInventChecks };
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

function withPlainDashes(s: AnalysisSuggestion): AnalysisSuggestion {
  const out: Record<string, unknown> = { ...s };
  if (typeof s.before === "string") out.before = normalizeDashes(s.before);
  if (typeof s.after === "string") out.after = normalizeDashes(s.after);
  return out as AnalysisSuggestion;
}

type Drop = { reason: DropReason | null; checks: readonly NeverInventCheck[] };

function dropReason(resume: Resume, edit: TextResumeEdit, duplicate: boolean, options: FilterOptions): Drop {
  const drop = (reason: DropReason | null, checks: readonly NeverInventCheck[] = []): Drop => ({ reason, checks });
  const shape = shapeReason(resume, edit);
  if (shape) return drop(shape);
  const extra = options.extraCheck?.(resume, edit);
  if (extra) return drop(extra);
  const invent = checkNeverInvent(resume, edit, { allow: options.allow?.(edit) });
  if (!invent.ok) return drop(invent.reason === "number" ? "neverInventNumber" : "neverInventTerm", invent.checks);
  if (!checkUnverifiedClaims(resume, edit).ok) return drop("unverifiedClaim");
  if (!checkNeverDrop(resume, edit, { sameTerm: options.sameTerm }).ok) return drop("neverDrop");
  // Last, so a bad proposal is counted under its real problem, not as a repeat.
  return drop(duplicate ? "duplicate" : null);
}

/** Target, then shape: an invalid target, an added line / item / section, a one-word rewrite. */
function shapeReason(resume: Resume, edit: TextResumeEdit): DropReason | null {
  if (editStatus(resume, edit) !== "pending" || !applyResumeEdits(resume, [edit]).ok) return "invalidTarget";
  if (isAddedItem(edit)) return "addedItem";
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
    droppedSuggestions: filtered.dropped + totalDropped(wire.discarded) + wire.addedItems + wire.overLimit,
  };
}
