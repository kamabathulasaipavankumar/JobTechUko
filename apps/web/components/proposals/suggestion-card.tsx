"use client";

import {
  fillPlaceholders,
  findPlaceholders,
  placeholderValueError,
  removePlaceholderParts,
  type PlaceholderSlot,
  type SuggestionPriority,
} from "@jobtechuko/shared";
import { ArrowDownUpIcon, CheckIcon, CircleAlertIcon, EyeIcon, PencilIcon, ScissorsIcon, SparklesIcon, Undo2Icon, WrenchIcon, XIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

type CardLabels = {
  /** Heading of the change. */
  what: string;
  /** Heading of the reason. */
  why: string;
  /** The button that shows the change as a draft in the preview. */
  preview: string;
  /** The done state's label. */
  fixed: string;
};
const DEFAULT_LABELS: CardLabels = Object.freeze({
  what: "What to improve",
  why: "Why and how to fix",
  preview: "Fix with AI",
  fixed: "Fixed",
});

type Actions =
  | { kind: "rule"; onFix: () => void }
  | {
      kind: "ai";
      op: "replace" | "add" | "remove";
      /** The text it changes (a replace): "Accept without this part" isn't offered when it would leave that text as it is. */
      before?: string | null;
      after: string | null | undefined;
      /** Shows the change as a draft in the preview (with the student's text: placeholders filled, edits made). */
      onFixWithAi: (text: string) => void;
      /** Applies the change with this text straight away (one undo step). Never called with a placeholder left. */
      onAccept: (text: string) => void;
      onDecline: () => void;
    }
  | {
      /** A new order for a list (computed in code, not by the AI): nothing to edit or fill in. */
      kind: "reorder";
      onAccept: () => void;
      onDecline: () => void;
    };

/**
 * One suggestion in the Analysis mode, the same card for rule-based tips and
 * AI suggestions: where it applies (a button that shows the place in the
 * preview), its priority, "+N pts" when re-scoring proves it, "What to
 * improve", "Why and how to fix" and its actions. Hovering, focusing or
 * tapping it highlights the exact place in the preview (`onHighlight`).
 * Knows nothing about resumes, so tailoring and chat can reuse it; tailoring's
 * reorders use it too (`actions.kind: "reorder"`: Accept / Decline / Undo).
 *
 * The student is always in control of the text: "Edit" opens the AI's version
 * for editing (also while it's a draft in the preview), and every placeholder
 * ("[X]%", "[N]") gets its own input ("Fill in: [X]% → 40"). Accept and "Fix
 * with AI" stay disabled until each one is filled (numbers only where a number
 * goes); "Accept without this part" drops the clause that needs it instead.
 * A placeholder never reaches the resume from here.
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
  editRequest,
  labels,
  onUndo,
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
  /** Changes when something outside asks to edit this card (a click on its draft in the preview). */
  editRequest?: number;
  /** Wording for another context (tailoring): headings, the draft button and the done state. */
  labels?: Partial<CardLabels>;
  /** Shown while the card is done: takes the change back (tailoring has no document undo). */
  onUndo?: () => void;
}) {
  const label = { ...DEFAULT_LABELS, ...labels };
  const ref = useRef<HTMLElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const isAi = actions.kind === "ai";
  const isReorder = actions.kind === "reorder";
  const aiAfter = actions.kind === "ai" ? (actions.after ?? "") : "";
  const [editing, setEditing] = useState(false);
  // The student's version: the AI's text until they fill a placeholder or edit it.
  const [text, setText] = useState(aiAfter);
  const [values, setValues] = useState<string[]>([]);
  const editId = useId();
  const canAct = (status === "pending" || status === "draft") && !blockedReason;
  const takesText = actions.kind === "ai" && actions.op !== "remove";

  const slots = takesText ? findPlaceholders(text) : [];
  const filled = slots.length === 0 || slots.every((slot, i) => placeholderValueError(slot, values[i] ?? "") === null);
  const result = takesText ? fillPlaceholders(text, values).trim() : aiAfter;
  const ready = canAct && filled && (!takesText || result.length > 0);
  const trimmed = slots.length > 0 ? removePlaceholderParts(fillPlaceholders(text, values)) : null;
  const withoutPart = trimmed !== null && trimmed !== (actions.kind === "ai" ? actions.before?.trim() : undefined) ? trimmed : null;

  const startEditing = () => {
    // Values filled so far become part of the text being edited.
    setText(fillPlaceholders(text, values));
    setValues([]);
    setEditing(true);
  };
  // A new edit request (a click on this draft in the preview) opens the editor
  // (adjusted during render), then scrolls to it and focuses the text.
  const [seenRequest, setSeenRequest] = useState(editRequest);
  if (editRequest !== seenRequest) {
    setSeenRequest(editRequest);
    if (takesText && !editing) startEditing();
  }
  const focusedRequest = useRef(editRequest);
  useEffect(() => {
    if (editRequest === focusedRequest.current) return;
    focusedRequest.current = editRequest;
    ref.current?.scrollIntoView({ block: "nearest" });
    textareaRef.current?.focus();
  }, [editRequest]);

  const accept = (value: string) => {
    if (actions.kind !== "ai") return;
    actions.onAccept(value);
    setEditing(false);
  };

  return (
    <section
      ref={ref}
      role="group"
      aria-label={`${isReorder ? "New order" : isAi ? "Suggested change" : "Tip"}: ${location}`}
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
        ) : isReorder ? (
          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
            <ArrowDownUpIcon className="size-3.5" aria-hidden />
            New order
          </span>
        ) : null}
        {status === "fixed" ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-success">
            <CheckIcon className="size-3.5" aria-hidden />
            {label.fixed}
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
        <h4 className="text-sm font-semibold">{label.what}</h4>
        {editing && takesText ? (
          <div className="flex flex-col gap-2">
            <label htmlFor={editId} className="text-sm font-medium">
              Your version
            </label>
            <Textarea
              ref={textareaRef}
              id={editId}
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              maxLength={600}
              autoFocus
            />
            <p className="text-xs text-muted-foreground">Change anything you like. It goes into your resume exactly as you write it.</p>
          </div>
        ) : (
          <div className="text-sm">{whatToImprove}</div>
        )}
        {slots.length > 0 && status !== "fixed" && status !== "stale" ? (
          <PlaceholderInputs
            slots={slots}
            values={values}
            onChange={(i, v) => setValues((prev) => Object.assign([...prev], { [i]: v }))}
            disabled={!canAct}
          />
        ) : null}
        {slots.length > 0 && !editing && filled ? (
          <p className="text-sm">
            <span className="font-medium">Will read: </span>
            {result}
          </p>
        ) : null}
      </div>

      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold">{label.why}</h4>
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

      {/* Stale: the buttons stay (disabled) and Decline still works, so the card can be dismissed. */}
      {status === "fixed" ? (
        onUndo ? (
          <Button variant="ghost" className="w-full sm:w-auto sm:self-start" aria-label={`Undo: ${location}`} onClick={onUndo}>
            <Undo2Icon data-icon="inline-start" aria-hidden />
            Undo
          </Button>
        ) : null
      ) : actions.kind === "reorder" ? (
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            variant="outline"
            className="w-full sm:w-auto"
            disabled={!canAct}
            aria-label={`Accept new order: ${location}`}
            onClick={actions.onAccept}
          >
            <CheckIcon data-icon="inline-start" aria-hidden />
            Accept
          </Button>
          <Button variant="ghost" className="w-full sm:w-auto" aria-label={`Decline new order: ${location}`} onClick={actions.onDecline}>
            <XIcon data-icon="inline-start" aria-hidden />
            Decline
          </Button>
        </div>
      ) : actions.kind === "rule" ? (
        <Button variant="outline" className="w-full sm:w-auto sm:self-start" onClick={actions.onFix} aria-label={`Fix: ${location}`}>
          <WrenchIcon data-icon="inline-start" aria-hidden />
          Fix
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          {status === "draft" && !editing ? (
            <p className="text-sm text-muted-foreground">Shown in the preview as a draft. Accept or decline it there, or edit it here.</p>
          ) : null}
          {slots.length > 0 && !filled && canAct ? (
            <p className="text-xs text-muted-foreground" id={`${editId}-why-disabled`}>
              Fill in {slots.length === 1 ? "the blank" : "every blank"} to accept, or accept without that part.
            </p>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            {editing || status === "pending" || status === "stale" ? (
              <Button
                variant="outline"
                className="w-full sm:w-auto"
                disabled={!ready}
                aria-describedby={slots.length > 0 && !filled ? `${editId}-why-disabled` : undefined}
                aria-label={`Accept${editing ? " my version" : ""}: ${location}`}
                onClick={() => accept(result)}
              >
                <CheckIcon data-icon="inline-start" aria-hidden />
                {editing ? "Accept my version" : "Accept"}
              </Button>
            ) : null}
            {withoutPart && canAct ? (
              <Button
                variant="ghost"
                className="w-full sm:w-auto"
                aria-label={`Accept without this part: ${location}`}
                title={withoutPart}
                onClick={() => accept(withoutPart)}
              >
                <ScissorsIcon data-icon="inline-start" aria-hidden />
                Accept without this part
              </Button>
            ) : null}
            {editing ? (
              <>
                <Button
                  variant="ghost"
                  className="w-full sm:w-auto"
                  disabled={!ready}
                  onClick={() => {
                    actions.onFixWithAi(result);
                    setEditing(false);
                  }}
                >
                  <EyeIcon data-icon="inline-start" aria-hidden />
                  Preview my version
                </Button>
                <Button variant="ghost" className="w-full sm:w-auto" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <>
                {status === "pending" || status === "stale" ? (
                  <Button
                    variant="ghost"
                    className="w-full sm:w-auto"
                    disabled={!ready}
                    aria-label={`${label.preview}: ${location}`}
                    data-tour={tour ? "fix-with-ai" : undefined}
                    onClick={() => actions.onFixWithAi(result)}
                  >
                    {label.preview === DEFAULT_LABELS.preview ? <SparklesIcon data-icon="inline-start" aria-hidden /> : <EyeIcon data-icon="inline-start" aria-hidden />}
                    {label.preview}
                  </Button>
                ) : null}
                {takesText ? (
                  <Button
                    variant="ghost"
                    className="w-full sm:w-auto"
                    disabled={!canAct}
                    aria-label={`Edit: ${location}`}
                    onClick={startEditing}
                  >
                    <PencilIcon data-icon="inline-start" aria-hidden />
                    Edit
                  </Button>
                ) : null}
                {status === "pending" || status === "stale" ? (
                  <Button variant="ghost" className="w-full sm:w-auto" aria-label={`Decline suggestion: ${location}`} onClick={actions.onDecline}>
                    <XIcon data-icon="inline-start" aria-hidden />
                    Decline
                  </Button>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

/**
 * "Fill in: [X]% → [ 40 ]%": one input per placeholder. A number slot takes
 * numbers only (the error shows as soon as something else is typed).
 */
function PlaceholderInputs({
  slots,
  values,
  onChange,
  disabled,
}: {
  slots: PlaceholderSlot[];
  values: readonly string[];
  onChange: (index: number, value: string) => void;
  disabled: boolean;
}) {
  const id = useId();
  return (
    <fieldset className="mt-1 flex flex-col gap-2 rounded-lg border border-dashed p-3" disabled={disabled}>
      <legend className="px-1 text-sm font-medium">Fill in</legend>
      {slots.map((slot, i) => {
        const value = values[i] ?? "";
        const error = value.trim() ? placeholderValueError(slot, value) : null;
        const inputId = `${id}-${i}`;
        return (
          <div key={`${slot.start}-${slot.token}`} className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <label htmlFor={inputId} className="font-mono text-xs font-semibold">
                <span className="sr-only">Fill in </span>
                {slot.token}
              </label>
              <span aria-hidden className="text-muted-foreground">
                →
              </span>
              <Input
                id={inputId}
                value={value}
                onChange={(e) => onChange(i, e.target.value)}
                inputMode={slot.numeric ? "decimal" : "text"}
                placeholder={slot.numeric ? "Your number" : `Your ${slot.name.toLowerCase()}`}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${inputId}-error` : undefined}
                maxLength={60}
                className={cn("w-auto min-w-0 flex-1", slot.numeric && "max-w-40")}
              />
              {slot.percent ? (
                <span aria-hidden className="text-muted-foreground">
                  %
                </span>
              ) : null}
            </div>
            {error ? (
              <p id={`${inputId}-error`} className="text-xs font-medium text-destructive">
                {error}
              </p>
            ) : null}
          </div>
        );
      })}
    </fieldset>
  );
}
