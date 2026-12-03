"use client";

import { diffWords } from "@resumora/shared";
import { CheckIcon, CircleAlertIcon, PencilIcon, XIcon } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type ProposalStatus = "pending" | "applied" | "stale";

/**
 * One AI change proposal: where it applies, a before/after word diff, why,
 * and Accept / Decline / Edit-then-accept. Knows nothing about resumes, so
 * analysis, tailoring and chat all reuse it. The parent decides what accepting
 * means (and shows the Undo toast).
 *
 * Colour is never the only cue: removed words are struck through and added
 * words underlined, each with a screen-reader label.
 */
export function ChangeProposalCard({
  location,
  op,
  before,
  after,
  reason,
  status,
  blockedReason,
  onAccept,
  onDecline,
  className,
}: {
  /** "Projects · CampusConnect · bullet 1" */
  location: string;
  op: "replace" | "add" | "remove";
  before: string | null | undefined;
  after: string | null | undefined;
  reason: string;
  status: ProposalStatus;
  /** Why it can't be applied right now (e.g. the section has errors). */
  blockedReason?: string;
  onAccept: (text: string) => void;
  onDecline: () => void;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(after ?? "");
  const editId = useId();
  const verb = op === "add" ? "Add" : op === "remove" ? "Remove" : "Change";
  const canAct = status === "pending" && !blockedReason;

  return (
    <section
      role="group"
      aria-label={`Suggested change: ${location}`}
      data-proposal-card
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs",
        status === "applied" && "border-success/40",
        status === "stale" && "bg-muted",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{location}</p>
        {status === "applied" ? (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-success">
            <CheckIcon className="size-3.5" aria-hidden />
            Applied
          </span>
        ) : null}
      </div>

      {editing ? (
        <div className="flex flex-col gap-2">
          <label htmlFor={editId} className="text-sm font-medium">
            Your version
          </label>
          <Textarea id={editId} value={draft} onChange={(e) => setDraft(e.target.value)} rows={3} maxLength={600} autoFocus />
          <p className="text-xs text-muted-foreground">Fill in any placeholder like [X] with your real number.</p>
        </div>
      ) : (
        <ProposalDiff op={op} before={before ?? ""} after={after ?? ""} />
      )}

      <p className="text-sm text-muted-foreground">{reason}</p>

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

      {status !== "applied" ? (
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {editing ? (
            <>
              <Button
                className="w-full sm:w-auto"
                disabled={!canAct || !draft.trim()}
                onClick={() => {
                  onAccept(draft.trim());
                  setEditing(false);
                }}
              >
                <CheckIcon data-icon="inline-start" aria-hidden />
                Save and accept
              </Button>
              <Button variant="outline" className="w-full sm:w-auto" onClick={() => setEditing(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <>
              <Button
                className="w-full sm:w-auto"
                disabled={!canAct}
                aria-label={`Accept: ${verb.toLowerCase()} ${location}`}
                onClick={() => onAccept(after ?? "")}
              >
                <CheckIcon data-icon="inline-start" aria-hidden />
                Accept
              </Button>
              {op !== "remove" ? (
                <Button
                  variant="outline"
                  className="w-full sm:w-auto"
                  disabled={!canAct}
                  aria-label={`Edit, then accept: ${location}`}
                  onClick={() => {
                    setDraft(after ?? "");
                    setEditing(true);
                  }}
                >
                  <PencilIcon data-icon="inline-start" aria-hidden />
                  Edit
                </Button>
              ) : null}
              <Button
                variant="ghost"
                className="w-full sm:w-auto"
                aria-label={`Decline suggestion: ${location}`}
                onClick={onDecline}
              >
                <XIcon data-icon="inline-start" aria-hidden />
                Decline
              </Button>
            </>
          )}
        </div>
      ) : null}
    </section>
  );
}

function ProposalDiff({ op, before, after }: { op: "replace" | "add" | "remove"; before: string; after: string }) {
  if (op === "add") {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        <span className="sr-only">Add: </span>
        <ins className="rounded-sm bg-highlight text-highlight-foreground underline decoration-2 underline-offset-2">{after}</ins>
      </p>
    );
  }
  if (op === "remove") {
    return (
      <p className="rounded-lg bg-muted px-3 py-2 text-sm">
        <span className="sr-only">Remove: </span>
        <del className="text-muted-foreground">{before}</del>
      </p>
    );
  }
  const segments = diffWords(before, after);
  return (
    <div className="grid gap-2 text-sm sm:grid-cols-2">
      <div className="rounded-lg bg-muted px-3 py-2">
        <p className="mb-1 text-xs font-semibold text-muted-foreground">Before</p>
        <p>
          {segments
            .filter((s) => s.type !== "added")
            .map((s, i) =>
              s.type === "removed" ? (
                <del key={i} className="text-muted-foreground decoration-2">
                  <span className="sr-only">removed: </span>
                  {s.text}
                </del>
              ) : (
                <span key={i}>{s.beforeText ?? s.text}</span>
              ),
            )}
        </p>
      </div>
      <div className="rounded-lg border border-input px-3 py-2">
        <p className="mb-1 text-xs font-semibold text-muted-foreground">After</p>
        <p>
          {segments
            .filter((s) => s.type !== "removed")
            .map((s, i) =>
              s.type === "added" ? (
                <ins key={i} className="rounded-sm bg-highlight text-highlight-foreground underline decoration-2 underline-offset-2">
                  <span className="sr-only">added: </span>
                  {s.text}
                </ins>
              ) : (
                <span key={i}>{s.text}</span>
              ),
            )}
        </p>
      </div>
    </div>
  );
}
