"use client";

import {
  type AcceptedChange,
  editStatus,
  reorderPreview,
  type Resume,
  type StoredSuggestion,
  type TargetLike,
} from "@jobtechuko/shared";
import { useMemo, useState } from "react";
import { locationLabel } from "@/components/editor/analysis/locations";
import { ProposalDiff } from "@/components/proposals/proposal-diff";
import { SuggestionCard, type SuggestionStatus } from "@/components/proposals/suggestion-card";
import { RenameList, ReorderLists, reorderLabels } from "@/components/tailor/reorder-card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 } as const;
const LABELS = Object.freeze({ what: "Proposed change", why: "Why it helps for this job", preview: "Preview", fixed: "Accepted" });

type Card =
  | { kind: "text"; s: Exclude<StoredSuggestion, { op: "reorder" | "rename" }>; status: SuggestionStatus; declined: boolean }
  | { kind: "rename"; s: Extract<StoredSuggestion, { op: "rename" }>; status: SuggestionStatus; declined: boolean }
  | { kind: "reorder"; s: Extract<StoredSuggestion, { op: "reorder" }>; status: SuggestionStatus; now: string[]; after: string[]; declined: boolean };

/**
 * The AI's proposals for this job (text changes, re-checked against the
 * resume by the post-filter) and the reorders computed in code, as
 * SuggestionCards. Accepting only records the choice: nothing is written
 * until "Save as new resume". A card whose part of the base changed since
 * (the student edited it) reads "This part changed".
 */
export function TailorCards({
  base,
  tailored,
  skipped,
  suggestions,
  dropped,
  accepted,
  declined,
  draftId,
  onDraft,
  onAccept,
  onUndo,
  onDecline,
  onRestore,
  onHighlight,
  onShowInPreview,
}: {
  base: Resume;
  tailored: Resume;
  skipped: readonly string[];
  suggestions: readonly StoredSuggestion[];
  dropped: number;
  accepted: readonly AcceptedChange[];
  declined: readonly string[];
  /** The card shown in the preview before it's accepted ("Preview"). */
  draftId: string | null;
  onDraft: (change: AcceptedChange | null) => void;
  onAccept: (change: AcceptedChange) => void;
  onUndo: (id: string) => void;
  onDecline: (id: string) => void;
  onRestore: (id: string) => void;
  onHighlight: (target: TargetLike | null, from: HTMLElement | null) => void;
  onShowInPreview: (target: TargetLike) => void;
}) {
  const [showDeclined, setShowDeclined] = useState(false);
  const acceptedIds = useMemo(() => new Set(accepted.map((c) => c.id)), [accepted]);
  const declinedIds = useMemo(() => new Set(declined), [declined]);
  const skippedIds = useMemo(() => new Set(skipped), [skipped]);

  const cards = useMemo<Card[]>(() => {
    const list = suggestions.map((s): Card => {
      const isDeclined = declinedIds.has(s.id);
      if (s.op === "reorder") {
        // Judged by rebuilding from the base: rewording a bullet never makes its list's reorder stale.
        const preview = reorderPreview(base, suggestions, accepted, s.id)!;
        const status: SuggestionStatus = preview.status === "accepted" ? "fixed" : preview.status;
        return { kind: "reorder", s, status, now: preview.now, after: preview.after, declined: isDeclined };
      }
      if (s.op === "rename") {
        const status: SuggestionStatus = acceptedIds.has(s.id)
          ? skippedIds.has(s.id)
            ? "stale"
            : "fixed"
          : editStatus(tailored, s) === "stale"
            ? "stale"
            : "pending";
        return { kind: "rename", s, status, declined: isDeclined };
      }
      const status: SuggestionStatus = acceptedIds.has(s.id)
        ? skippedIds.has(s.id)
          ? "stale"
          : "fixed"
        : draftId === s.id
          ? "draft"
          : editStatus(tailored, s) === "stale"
            ? "stale"
            : "pending";
      return { kind: "text", s, status, declined: isDeclined };
    });
    // Rewrites before reorders and the job's wording, each by priority.
    const kindRank = (c: (typeof list)[number]) => (c.kind === "text" ? 0 : 1);
    return list.sort((a, b) => kindRank(a) - kindRank(b) || PRIORITY_ORDER[a.s.priority ?? "medium"] - PRIORITY_ORDER[b.s.priority ?? "medium"]);
  }, [base, suggestions, accepted, acceptedIds, declinedIds, skippedIds, tailored, draftId]);

  const visible = cards.filter((c) => !c.declined || showDeclined);

  const accept = (change: AcceptedChange) => {
    if (draftId === change.id) onDraft(null);
    onAccept(change);
  };

  return (
    // A focused or scrolled-to control clears the sticky Save bar (plus the bottom tabs on phones).
    <div className="flex flex-col gap-4 [&_:is(button,textarea,input)]:scroll-mb-[calc(8rem+env(safe-area-inset-bottom))] md:[&_:is(button,textarea,input)]:scroll-mb-24">
      {cards.length === 0 ? (
        <p className="rounded-xl border bg-card p-4 text-sm">
          The AI found nothing to change that your resume can back up. You can still add a skill you really have in Edit, then check
          your match again.
        </p>
      ) : null}
      {visible.map((card) => {
        const shared = {
          id: card.s.id,
          location: locationLabel(base, card.s.target),
          priority: card.s.priority ?? "medium",
          status: card.status,
          labels: LABELS,
          why: card.s.reason,
          onUndo: () => onUndo(card.s.id),
          onShowInPreview: () => onShowInPreview(card.s.target),
          onHighlight: (el: HTMLElement | null) => onHighlight(el ? card.s.target : null, el),
        } as const;
        return (
          <div key={card.s.id} className={cn(card.declined && "opacity-60")}>
            {card.kind === "rename" ? (
              <SuggestionCard
                {...shared}
                whatToImprove={<RenameList before={card.s.before} after={card.s.after} />}
                actions={{
                  kind: "reorder",
                  onAccept: () => {
                    if (card.declined) onRestore(card.s.id);
                    accept({ id: card.s.id });
                  },
                  onDecline: () => onDecline(card.s.id),
                }}
              />
            ) : card.kind === "reorder" ? (
              <SuggestionCard
                {...shared}
                whatToImprove={<ReorderLists now={reorderLabels(base, card.s, card.now)} after={reorderLabels(base, card.s, card.after)} />}
                actions={{
                  kind: "reorder",
                  onAccept: () => {
                    if (card.declined) onRestore(card.s.id);
                    accept({ id: card.s.id });
                  },
                  onDecline: () => onDecline(card.s.id),
                }}
              />
            ) : (
              <SuggestionCard
                {...shared}
                whatToImprove={<ProposalDiff op={card.s.op} before={card.s.before ?? ""} after={card.s.after ?? ""} />}
                actions={{
                  kind: "ai",
                  op: card.s.op,
                  before: card.s.before,
                  after: card.s.after,
                  onFixWithAi: (text) => {
                    onDraft({ id: card.s.id, text });
                    onShowInPreview(card.s.target);
                  },
                  onAccept: (text) => {
                    if (card.declined) onRestore(card.s.id);
                    accept({ id: card.s.id, text: card.s.op === "remove" ? undefined : text });
                  },
                  onDecline: () => {
                    if (draftId === card.s.id) onDraft(null);
                    onDecline(card.s.id);
                  },
                }}
              />
            )}
          </div>
        );
      })}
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
    </div>
  );
}
