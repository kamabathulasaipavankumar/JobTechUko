"use client";

import { CheckIcon, CircleAlertIcon, CircleDotIcon, Loader2Icon, RotateCwIcon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveFailureReason } from "./save-feedback";
import type { AutosaveStatus } from "./use-autosave";

const timeFormat = new Intl.DateTimeFormat("en-IN", { timeStyle: "short" });

function listNames(names: string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
}

/**
 * Live save indicator. Text always accompanies color; announced politely.
 * A failed save shows "Not saved", a short reason and Retry on every width, and
 * keeps showing it while the student types or retries, until a save succeeds
 * (`failure`). Sections with errors come next (their latest edits aren't saved yet).
 */
export function SaveStatus({
  status,
  failure = null,
  invalidSections,
  onRetry,
}: {
  status: AutosaveStatus;
  /** The last save's error, until a save succeeds (`useAutosave().failure`). */
  failure?: string | null;
  invalidSections: string[];
  onRetry: () => void;
}) {
  let content: React.ReactNode;
  const error = status.kind === "error" ? status.message : failure;

  if (error !== null && status.kind !== "saved") {
    const saving = status.kind === "saving";
    content = (
      <span className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
        <span className="flex min-w-0 items-center gap-1.5 text-destructive" title={error}>
          <CircleAlertIcon className="size-4 shrink-0" aria-hidden />
          <span>
            <span className="font-medium">Not saved</span>
            <span className="text-muted-foreground"> · {saveFailureReason(error)}</span>
          </span>
        </span>
        {/* Disabled while the retry runs, so one click saves the latest content once. */}
        <Button variant="outline" size="sm" onClick={onRetry} disabled={saving}>
          {saving ? (
            <>
              <Loader2Icon className="animate-spin motion-reduce:animate-none" aria-hidden />
              Saving…
            </>
          ) : (
            <>
              <RotateCwIcon aria-hidden />
              Retry
            </>
          )}
        </Button>
      </span>
    );
  } else if (invalidSections.length > 0) {
    content = (
      <span className="flex items-center gap-1.5 font-medium text-highlight-foreground">
        <TriangleAlertIcon className="size-4 shrink-0" aria-hidden />
        <span className="line-clamp-2">
          <span className="sm:hidden">Fix {invalidSections.length === 1 ? invalidSections[0] : `${invalidSections.length} sections`}</span>
          <span className="hidden sm:inline">Complete {listNames(invalidSections)} to save</span>
        </span>
      </span>
    );
  } else if (status.kind === "pending") {
    content = (
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <CircleDotIcon className="size-4" aria-hidden />
        Unsaved changes
      </span>
    );
  } else if (status.kind === "saving") {
    content = (
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
        Saving…
      </span>
    );
  } else if (status.kind === "saved") {
    content = (
      <span
        className="flex items-center gap-1.5 font-medium text-success"
        title={`Saved at ${timeFormat.format(new Date(status.at))}`}
      >
        <CheckIcon className="size-4" aria-hidden />
        Saved
      </span>
    );
  } else {
    content = (
      <span className="flex items-center gap-1.5 text-muted-foreground">
        <CheckIcon className="size-4" aria-hidden />
        <span>
          <span className="hidden sm:inline">All changes </span>saved
        </span>
      </span>
    );
  }

  return (
    <div className="flex min-h-11 min-w-0 items-center text-sm" role="status" aria-live="polite">
      {content}
    </div>
  );
}
