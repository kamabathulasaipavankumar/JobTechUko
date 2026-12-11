"use client";

import {
  acceptedEdit,
  applyResumeEdits,
  editStatus,
  targetFallbacks,
  type AcceptedChange,
  type JobMatch,
  type Resume,
  type StoredSuggestion,
  type TailorJob,
  type TargetLike,
  type TermGain,
} from "@jobtechuko/shared";
import { ArrowRightIcon, ChevronDownIcon, TrendingDownIcon, TrendingUpIcon } from "lucide-react";
import { useMemo, useState, type RefObject } from "react";
import { locationLabel } from "@/components/editor/analysis/locations";
import { ResumePreviewPane } from "@/components/editor/resume-preview-pane";
import { ProposalDiff } from "@/components/proposals/proposal-diff";
import { SuggestionCard, type SuggestionStatus } from "@/components/proposals/suggestion-card";
import { Button } from "@/components/ui/button";
import { useMediaQuery } from "@/lib/use-media-query";
import { cn } from "@/lib/utils";
import { MatchResult } from "./match-result";
import { ReorderCard, type ReorderStatus } from "./reorder-card";

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;
const LABELS = Object.freeze({ what: "Proposed change", why: "Why it helps for this job", preview: "Preview", fixed: "Accepted" });

type Card =
  | { kind: "text"; s: Exclude<StoredSuggestion, { op: "reorder" }>; status: SuggestionStatus; declined: boolean }
  | { kind: "reorder"; s: Extract<StoredSuggestion, { op: "reorder" }>; status: ReorderStatus; declined: boolean };

/** "54 → 62 (+8)" with an icon and words, never colour alone. */
export function MatchDelta({ before, after }: { before: number | null; after: number | null }) {
  if (before === null || after === null) return <span>Not enough technical terms to score this job.</span>;
  const diff = after - before;
  const Icon = diff >= 0 ? TrendingUpIcon : TrendingDownIcon;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-2">
      <span>
        Match with this job: <span className="tabular-nums">{before}</span>
      </span>
      <ArrowRightIcon className="size-4" aria-label="to" />
      <span className="font-semibold tabular-nums">{after}</span>
      {diff !== 0 ? (
        <span className="inline-flex items-center gap-1 text-sm">
          <Icon className="size-4" aria-hidden />
          {diff > 0 ? `up ${diff}` : `down ${-diff}`}
        </span>
      ) : (
        <span className="text-sm text-muted-foreground">(no change yet)</span>
      )}
    </span>
  );
}

/**
 * Step 2: the AI's proposals for this job (text changes, re-checked against
 * the resume by the post-filter) and the reorders computed in code. Each is
 * accepted, edited or declined here; nothing is written until Save. The
 * preview shows the tailored copy with the accepted changes marked, and a
 * card's "Preview" shows its change there before accepting it.
 */
export function TailorStep({
  base,
  tailored,
  skipped,
  suggestions,
  dropped,
  accepted,
  declined,
  job,
  baseMatch,
  tailoredMatch,
  gains,
  headingRef,
  addHref,
  onAccept,
  onUndo,
  onDecline,
  onRestore,
  onBack,
  onContinue,
}: {
  base: Resume;
  tailored: Resume;
  skipped: readonly string[];
  suggestions: readonly StoredSuggestion[];
  dropped: number;
  accepted: readonly AcceptedChange[];
  declined: readonly string[];
  job: TailorJob;
  baseMatch: JobMatch;
  tailoredMatch: JobMatch;
  gains: readonly TermGain[];
  headingRef: RefObject<HTMLHeadingElement | null>;
  addHref: string;
  onAccept: (change: AcceptedChange) => void;
  onUndo: (id: string) => void;
  onDecline: (id: string) => void;
  onRestore: (id: string) => void;
  onBack: () => void;
  onContinue: () => void;
}) {
  const wide = useMediaQuery("(min-width: 64rem)");
  const [draft, setDraft] = useState<AcceptedChange | null>(null);
  const [highlight, setHighlight] = useState<TargetLike | null>(null);
  const [showDeclined, setShowDeclined] = useState(false);
  const [showMatch, setShowMatch] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);

  /** Phones: open the preview below the cards and scroll to it. */
  const revealPreview = () => {
    if (wide) return;
    setPreviewOpen(true);
    requestAnimationFrame(() => document.getElementById("tailor-preview")?.scrollIntoView({ block: "start" }));
  };

  const acceptedIds = useMemo(() => new Set(accepted.map((c) => c.id)), [accepted]);
  const declinedIds = useMemo(() => new Set(declined), [declined]);
  const skippedIds = useMemo(() => new Set(skipped), [skipped]);
  const byId = useMemo(() => new Map(suggestions.map((s) => [s.id, s])), [suggestions]);

  const cards = useMemo<Card[]>(() => {
    const list = suggestions.map((s): Card => {
      const isDeclined = declinedIds.has(s.id);
      if (s.op === "reorder") {
        const status: ReorderStatus = acceptedIds.has(s.id)
          ? skippedIds.has(s.id)
            ? "stale"
            : "accepted"
          : editStatus(tailored, s) === "stale"
            ? "stale"
            : "pending";
        return { kind: "reorder", s, status, declined: isDeclined };
      }
      const status: SuggestionStatus = acceptedIds.has(s.id)
        ? skippedIds.has(s.id)
          ? "stale"
          : "fixed"
        : draft?.id === s.id
          ? "draft"
          : editStatus(tailored, s) === "stale"
            ? "stale"
            : "pending";
      return { kind: "text", s, status, declined: isDeclined };
    });
    return list.sort((a, b) => PRIORITY_ORDER[a.s.priority ?? "medium"] - PRIORITY_ORDER[b.s.priority ?? "medium"]);
  }, [suggestions, acceptedIds, declinedIds, skippedIds, tailored, draft]);

  const visible = cards.filter((c) => !c.declined || showDeclined);
  const appliedCount = accepted.length - skipped.length;

  // The preview: the tailored copy, plus the card being previewed (not accepted yet).
  const draftSuggestion = draft ? byId.get(draft.id) : undefined;
  const previewDoc = useMemo(() => {
    if (!draft || !draftSuggestion) return tailored;
    const result = applyResumeEdits(tailored, [acceptedEdit(draftSuggestion, draft.text)]);
    return result.ok ? result.resume : tailored;
  }, [tailored, draft, draftSuggestion]);
  const marks = useMemo(() => {
    const targets = accepted.filter((c) => !skippedIds.has(c.id)).map((c) => byId.get(c.id)?.target);
    if (draftSuggestion) targets.push(draftSuggestion.target);
    return targets.filter((t): t is NonNullable<typeof t> => Boolean(t)).map((t) => targetFallbacks(t));
  }, [accepted, skippedIds, byId, draftSuggestion]);
  const highlightKeys = useMemo(() => (highlight ? targetFallbacks(highlight) : null), [highlight]);

  const accept = (change: AcceptedChange) => {
    if (draft?.id === change.id) setDraft(null);
    onAccept(change);
  };

  const preview = (
    <ResumePreviewPane
      resume={previewDoc}
      highlight={highlightKeys}
      draftTargets={marks}
      className="lg:sticky lg:top-20"
      banner={
        draft ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card px-3 py-2 text-sm">
            <span>Showing a change you haven&apos;t accepted yet.</span>
            <Button variant="ghost" size="sm" onClick={() => setDraft(null)}>
              Hide it
            </Button>
          </div>
        ) : null
      }
    />
  );

  return (
    <section aria-labelledby="tailor-step-heading" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 id="tailor-step-heading" ref={headingRef} tabIndex={-1} className="font-heading text-xl font-bold outline-none">
          Review the changes
        </h2>
        <p className="text-sm text-muted-foreground">
          Accept only what&apos;s true for you, or edit it first. Your base resume isn&apos;t changed: you&apos;ll save a new copy for{" "}
          {job.title}
          {job.company ? ` at ${job.company}` : ""}.
        </p>
        <p role="status" aria-live="polite" aria-atomic="true" className="rounded-xl bg-muted px-4 py-3 text-sm">
          <MatchDelta before={baseMatch.score} after={tailoredMatch.score} />
          <span className="sr-only">. {appliedCount === 1 ? "1 change accepted." : `${appliedCount} changes accepted.`}</span>
        </p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-4">
          {cards.length === 0 ? (
            <p className="rounded-xl border bg-card p-4 text-sm">
              The AI found nothing to change that your resume can back up. You can still add a skill you really have in the editor,
              then check your match again.
            </p>
          ) : null}
          {visible.map((card) =>
            card.kind === "reorder" ? (
              <div key={card.s.id} className={cn(card.declined && "opacity-60")}>
                <ReorderCard
                  edit={card.s}
                  base={base}
                  location={locationLabel(base, card.s.target)}
                  status={card.status}
                  onAccept={() => (card.declined ? (onRestore(card.s.id), accept({ id: card.s.id })) : accept({ id: card.s.id }))}
                  onDecline={() => onDecline(card.s.id)}
                  onUndo={() => onUndo(card.s.id)}
                />
              </div>
            ) : (
              <div key={card.s.id} className={cn(card.declined && "opacity-60")}>
                <SuggestionCard
                  id={card.s.id}
                  location={locationLabel(base, card.s.target)}
                  priority={card.s.priority ?? "medium"}
                  status={card.status}
                  labels={LABELS}
                  whatToImprove={<ProposalDiff op={card.s.op} before={card.s.before ?? ""} after={card.s.after ?? ""} />}
                  why={card.s.reason}
                  actions={{
                    kind: "ai",
                    op: card.s.op,
                    before: card.s.before,
                    after: card.s.after,
                    onFixWithAi: (text) => {
                      setDraft({ id: card.s.id, text });
                      revealPreview();
                    },
                    onAccept: (text) => {
                      if (card.declined) onRestore(card.s.id);
                      accept({ id: card.s.id, text: card.s.op === "remove" ? undefined : text });
                    },
                    onDecline: () => {
                      if (draft?.id === card.s.id) setDraft(null);
                      onDecline(card.s.id);
                    },
                  }}
                  onUndo={() => onUndo(card.s.id)}
                  onShowInPreview={() => {
                    setHighlight(card.s.target);
                    revealPreview();
                  }}
                  onHighlight={(el) => setHighlight(el ? card.s.target : null)}
                />
              </div>
            ),
          )}
          {declined.length > 0 ? (
            <Button variant="ghost" size="sm" className="self-start" onClick={() => setShowDeclined((v) => !v)}>
              {showDeclined ? "Hide declined" : `Show declined (${declined.length})`}
            </Button>
          ) : null}
          {dropped > 0 ? (
            <p className="text-sm text-muted-foreground">
              {dropped === 1 ? "1 suggestion was" : `${dropped} suggestions were`} left out because they added something your resume
              doesn&apos;t say.
            </p>
          ) : null}

          <div className="flex flex-col gap-2 rounded-xl border bg-card">
            <button
              type="button"
              aria-expanded={showMatch}
              onClick={() => setShowMatch((v) => !v)}
              className="flex min-h-11 items-center justify-between gap-2 rounded-xl px-4 text-left text-sm font-medium focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-none"
            >
              See the full match
              <ChevronDownIcon className={cn("size-4 transition-transform", showMatch && "rotate-180")} aria-hidden />
            </button>
            {showMatch ? (
              <MatchResult
                match={tailoredMatch}
                before={baseMatch}
                gains={gains}
                job={job}
                headingLevel={3}
                addHref={addHref}
                className="border-0 shadow-none"
              />
            ) : null}
          </div>
        </div>

        <div id="tailor-preview" className="scroll-mt-20">
          {wide ? (
            preview
          ) : (
            <details
              className="group rounded-xl border bg-card"
              open={previewOpen}
              onToggle={(e) => setPreviewOpen(e.currentTarget.open)}
            >
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-2 px-4 text-sm font-medium">
                Preview your tailored resume
                <ChevronDownIcon className="size-4 transition-transform group-open:rotate-180" aria-hidden />
              </summary>
              {previewOpen ? <div className="p-2">{preview}</div> : null}
            </details>
          )}
        </div>
      </div>

      <div className="flex flex-col-reverse gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
        <Button variant="ghost" onClick={onBack}>
          Back to match
        </Button>
        <div className="flex flex-col gap-1 sm:items-end">
          <Button onClick={onContinue} disabled={appliedCount === 0}>
            Continue to save
          </Button>
          {appliedCount === 0 ? <p className="text-sm text-muted-foreground">Accept at least one change to continue.</p> : null}
        </div>
      </div>
    </section>
  );
}
