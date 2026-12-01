"use client";

import { CheckIcon, CircleAlertIcon, CircleDotIcon, Loader2Icon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { AutosaveStatus } from "./use-autosave";

const timeFormat = new Intl.DateTimeFormat("en-IN", { timeStyle: "short" });

function listNames(names: string[]) {
  if (names.length <= 2) return names.join(" and ");
  return `${names.slice(0, 2).join(", ")} +${names.length - 2} more`;
}

/**
 * Live save indicator. Text always accompanies color; announced politely.
 * Sections with errors take precedence (their latest edits aren't saved yet);
 * a failed save shows Error + Retry.
 */
export function SaveStatus({
  status,
  invalidSections,
  onRetry,
}: {
  status: AutosaveStatus;
  invalidSections: string[];
  onRetry: () => void;
}) {
  let content: React.ReactNode;

  if (status.kind === "error") {
    content = (
      <span className="flex items-center gap-2">
        <span className="flex items-center gap-1.5 font-medium text-destructive" title={status.message}>
          <CircleAlertIcon className="size-4" aria-hidden />
          <span>
            Error<span className="hidden sm:inline">: not saved</span>
            <span className="sr-only">. {status.message}</span>
          </span>
        </span>
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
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
    <div className="flex min-h-11 max-w-[50%] items-center text-sm sm:max-w-none" role="status" aria-live="polite">
      {content}
    </div>
  );
}
