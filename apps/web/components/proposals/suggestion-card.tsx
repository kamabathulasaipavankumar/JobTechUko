"use client";

import type { SuggestionPriority } from "@resumora/shared";
import { CheckIcon, CircleAlertIcon, EyeIcon, PencilIcon, SparklesIcon, WrenchIcon, XIcon } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/**
 * - pending: can be acted on
 * - draft:   its change is shown as a draft in the preview (accept or decline it there)
 * - fixed:   applied (AI) or no longer flagged (rule tip)
 * - stale:   the text it was made for has changed (AI only)
 */
export type SuggestionStatus = "pending" | "draft" | "fixed" | "stale";

const PRIORITY_LABEL: Record<SuggestionPriority, string> = { high: "High priority", medium: "Medium priority", low: "Low priority" };
const PRIORITY_CLASS: Record<SuggestionPriority, string> = {
  high: "bg-highlight text-highlight-foreground",
  medium: "bg-muted text-foreground",
  low: "border border-input text-muted-foreground",
};

type Actions =
  | { kind: "rule"; onFix: () => void }
  | {
      kind: "ai";
      op: "replace" | "add" | "remove";
      after: string | null | undefined;
      /** Shows the change as a draft in the preview (optionally with the student's own text). */
      onFixWithAi: (text: string) => void;
      onDecline: () => void;
    };

/**
 * One suggestion in the Analysis mode, the same card for rule-based tips and
 * AI suggestions: where it applies (a button that shows the place in the
 * preview), its priority, "+N pts" when re-scoring proves it, "What to
 * improve", "Why and how to fix" and its actions. Hovering, focusing or
 * tapping it highlights the exact place in the preview (`onHighlight`).
 * Knows nothing about resumes, so tailoring and chat can reuse it.
 */
export function SuggestionCard({
  id,
  location,
  priority,
  points,
  status,
  whatToImprove,
  why,
  blockedReason,
  actions,
  onShowInPreview,
  onHighlight,
  tour,
}: {
  id: string;
  /** "Experience · R&D Software Engineer, Ninestars · bullet 1" */
  location: string;
  priority: SuggestionPriority;
  /** Score gain from re-scoring with the change applied; shown only when > 0. */
  points?: number;
  status: SuggestionStatus;
  whatToImprove: ReactNode;
  why: string;
  blockedReason?: string;
  actions: Actions;
  onShowInPreview: () => void;
  onHighlight: (element: HTMLElement | null) => void;
  /** Marks this card (and its main button) for the guided tour. */
  tour?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(actions.kind === "ai" ? (actions.after ?? "") : "");
  const editId = useId();
  const canAct = status === "pending" && !blockedReason;
  const isAi = actions.kind === "ai";

  return (
    <section
      ref={ref}
      role="group"
      aria-label={`${isAi ? "Suggested change" : "Tip"}: ${location}`}
      data-suggestion-id={id}
      data-tour={tour ? "suggestion-card" : undefined}
      onPointerEnter={() => onHighlight(ref.current)}
      onPointerLeave={() => onHighlight(null)}
      onFocus={() => onHighlight(ref.current)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) onHighlight(null);
      }}
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs transition-colors",
        status === "draft" && "border-ring",
        status === "fixed" && "border-success/40",
        status === "stale" && "bg-muted",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", PRIORITY_CLASS[priority])}>{PRIORITY_LABEL[priority]}</span>
        {points && points > 0 && status === "pending" ? (
          <span className="rounded-full bg-success px-2 py-0.5 text-xs font-semibold text-success-foreground tabular-nums">
            +{points} pts
          </span>
        ) : null}
        {isAi ? (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <SparklesIcon className="size-3.5" aria-hidden />
            AI
          </span>
        ) : null}
        {status === "fixed" ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-success">
            <CheckIcon className="size-3.5" aria-hidden />
            Fixed
          </span>
        ) : status === "draft" ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold">
            <EyeIcon className="size-3.5" aria-hidden />
            In the preview
          </span>
        ) : null}
      </div>

      {/* The location: a button that shows the exact place in the preview (the Preview tab on phones). */}
      <button
        type="button"
        onClick={onShowInPreview}
        className="-mx-1 -my-1 inline-flex min-h-11 cursor-pointer items-center gap-1.5 self-start rounded-md px-1 text-left text-xs font-semibold tracking-wide text-muted-foreground uppercase hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:min-h-8"
        aria-label={`Show in preview: ${location}`}
      >
        <EyeIcon className="size-3.5 shrink-0" aria-hidden />
        {location}
      </button>

      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold">
          What to improve
        </h4>
        {editing && isAi ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={editId} className="text-sm font-medium">
              Your version
            </label>
            <Textarea id={editId} value={text} onChange={(e) => setText(e.target.value)} rows={3} maxLength={600} autoFocus />
            <p className="text-xs text-muted-foreground">Fill in any placeholder like [X] with your real number.</p>
          </div>
        ) : (
          <div className="text-sm">{whatToImprove}</div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold">Why and how to fix</h4>
        <p className="text-sm text-muted-foreground">{why}</p>
      </div>

      {status === "stale" ? (
        <p className="flex items-start gap-2 text-sm font-medium text-foreground" role="note">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          This part changed since the suggestion.
        </p>
      ) : null}
      {status === "pending" && blockedReason ? (
        <p className="flex items-start gap-2 text-sm font-medium text-destructive" role="note">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          {blockedReason}
        </p>
      ) : null}

      {status === "fixed" ? null : status === "draft" ? (
        <p className="text-sm text-muted-foreground">Shown in the preview as a draft. Accept or decline it there.</p>
      ) : actions.kind === "rule" ? (
        <Button variant="outline" className="w-full sm:w-auto sm:self-start" onClick={actions.onFix} aria-label={`Fix: ${location}`}>
          <WrenchIcon data-icon="inline-start" aria-hidden />
          Fix
        </Button>
      ) : editing ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            disabled={!canAct || !text.trim()}
            onClick={() => {
              actions.onFixWithAi(text.trim());
              setEditing(false);
            }}
          >
            <EyeIcon data-icon="inline-start" aria-hidden />
            Preview my version
          </Button>
          <Button variant="ghost" className="w-full sm:w-auto" onClick={() => setEditing(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            disabled={!canAct}
            aria-label={`Fix with AI: ${location}`}
            data-tour={tour ? "fix-with-ai" : undefined}
            onClick={() => actions.onFixWithAi(actions.after ?? "")}
          >
            <SparklesIcon data-icon="inline-start" aria-hidden />
            Fix with AI
          </Button>
          {actions.op !== "remove" ? (
            <Button
              variant="ghost"
              className="w-full sm:w-auto"
              disabled={!canAct}
              aria-label={`Edit, then preview: ${location}`}
              onClick={() => {
                setText(actions.after ?? "");
                setEditing(true);
              }}
            >
              <PencilIcon data-icon="inline-start" aria-hidden />
              Edit
            </Button>
          ) : null}
          <Button variant="ghost" className="w-full sm:w-auto" aria-label={`Decline suggestion: ${location}`} onClick={actions.onDecline}>
            <XIcon data-icon="inline-start" aria-hidden />
            Decline
          </Button>
        </div>
      )}
    </section>
  );
}
