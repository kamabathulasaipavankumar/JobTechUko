import type { Resume, StoredSuggestion, SuggestionPriority } from "@jobtechuko/shared";
import { ArrowDownUpIcon, CheckIcon, CircleAlertIcon, Undo2Icon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type Reorder = Extract<StoredSuggestion, { op: "reorder" }>;
export type ReorderStatus = "pending" | "accepted" | "stale";

const PRIORITY_LABEL: Record<SuggestionPriority, string> = { high: "High", medium: "Medium", low: "Low" };
const PRIORITY_CLASS: Record<SuggestionPriority, string> = {
  high: "bg-highlight text-highlight-foreground",
  medium: "bg-muted text-foreground",
  low: "border border-input text-muted-foreground",
};

/** Names for a reorder's elements: skills and bullets are text already; projects and skill groups are ids. */
function labels(resume: Resume, edit: Reorder, ids: readonly string[]): string[] {
  if (edit.target.field !== "items") return [...ids];
  const name = (id: string) =>
    edit.target.section === "projects"
      ? (resume.projects.find((p) => p.id === id)?.name ?? id)
      : (resume.skills.find((g) => g.id === id)?.category ?? id);
  return ids.map(name);
}

/**
 * A reorder proposal (computed in code, never by the AI): the current order
 * and the new one as numbered lists, the reason, Accept / Decline, and Undo
 * once accepted. Nothing is reworded, added or removed by a reorder.
 */
export function ReorderCard({
  edit,
  base,
  now,
  after: afterValues,
  location,
  status,
  onAccept,
  onDecline,
  onUndo,
}: {
  edit: Reorder;
  /** The base resume: names of the projects and skill groups. */
  base: Resume;
  /** The list in the tailored copy as it is now, and with this reorder (reorderPreview). */
  now: readonly string[];
  after: readonly string[];
  location: string;
  status: ReorderStatus;
  onAccept: () => void;
  onDecline: () => void;
  onUndo: () => void;
}) {
  const priority = edit.priority ?? "medium";
  const before = labels(base, edit, now);
  const after = labels(base, edit, afterValues);
  return (
    <section
      aria-label={`Reorder: ${location}`}
      className={cn(
        "flex flex-col gap-3 rounded-xl border bg-card p-4 shadow-xs",
        status === "accepted" && "border-success/40",
        status === "stale" && "bg-muted",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", PRIORITY_CLASS[priority])}>{PRIORITY_LABEL[priority]}</span>
        <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
          <ArrowDownUpIcon className="size-3.5" aria-hidden />
          New order
        </span>
        {status === "accepted" ? (
          <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-success">
            <CheckIcon className="size-3.5" aria-hidden />
            Accepted
          </span>
        ) : null}
      </div>
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">{location}</p>

      <div className="grid gap-2 text-sm sm:grid-cols-2">
        {[
          { title: "Now", list: before },
          { title: "After", list: after },
        ].map(({ title, list }) => (
          <div key={title} className="rounded-lg bg-muted px-3 py-2">
            <p className="mb-1 text-xs font-semibold text-muted-foreground">{title}</p>
            <ol className="flex list-decimal flex-col gap-1 pl-5">
              {list.map((item, i) => (
                <li key={`${i}-${item}`} className={cn("break-words", title === "After" && item !== before[i] && "font-semibold")}>
                  {item}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>

      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold">Why it helps for this job</h4>
        <p className="text-sm text-muted-foreground">{edit.reason}</p>
      </div>

      {status === "stale" ? (
        <p className="flex items-start gap-2 text-sm font-medium" role="note">
          <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          This part changed since the suggestion.
        </p>
      ) : null}

      <div className="flex flex-col gap-2 sm:flex-row">
        {status === "accepted" ? (
          <Button variant="ghost" className="w-full sm:w-auto" aria-label={`Undo: ${location}`} onClick={onUndo}>
            <Undo2Icon data-icon="inline-start" aria-hidden />
            Undo
          </Button>
        ) : (
          <>
            <Button variant="outline" className="w-full sm:w-auto" disabled={status === "stale"} aria-label={`Accept new order: ${location}`} onClick={onAccept}>
              <CheckIcon data-icon="inline-start" aria-hidden />
              Accept
            </Button>
            <Button variant="ghost" className="w-full sm:w-auto" aria-label={`Decline new order: ${location}`} onClick={onDecline}>
              <XIcon data-icon="inline-start" aria-hidden />
              Decline
            </Button>
          </>
        )}
      </div>
    </section>
  );
}
