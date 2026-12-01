"use client";

import { CheckIcon, CircleAlertIcon, CircleDotIcon, Loader2Icon, TriangleAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { AutosaveStatus } from "./use-autosave";

const timeFormat = new Intl.DateTimeFormat("en-IN", { timeStyle: "short" });

/** Live save indicator. Text always accompanies color; announced politely. */
export function SaveStatus({ status, onRetry }: { status: AutosaveStatus; onRetry: () => void }) {
  return (
    <div className="flex min-h-11 items-center gap-2 text-sm" role="status" aria-live="polite">
      {status.kind === "idle" ? (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <CheckIcon className="size-4" aria-hidden />
          All changes saved
        </span>
      ) : null}
      {status.kind === "pending" ? (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <CircleDotIcon className="size-4" aria-hidden />
          Unsaved changes
        </span>
      ) : null}
      {status.kind === "saving" ? (
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Loader2Icon className="size-4 animate-spin motion-reduce:animate-none" aria-hidden />
          Saving…
        </span>
      ) : null}
      {status.kind === "saved" ? (
        <span className="flex items-center gap-1.5 font-medium text-success" title={`Saved at ${timeFormat.format(new Date(status.at))}`}>
          <CheckIcon className="size-4" aria-hidden />
          Saved
        </span>
      ) : null}
      {status.kind === "invalid" ? (
        <span className="flex items-center gap-1.5 font-medium text-highlight-foreground">
          <TriangleAlertIcon className="size-4" aria-hidden />
          <span>
            Fix highlighted fields<span className="hidden sm:inline"> to save</span>
          </span>
        </span>
      ) : null}
      {status.kind === "error" ? (
        <span className="flex items-center gap-2">
          <span className={cn("flex items-center gap-1.5 font-medium text-destructive")} title={status.message}>
            <CircleAlertIcon className="size-4" aria-hidden />
            <span>
              Error<span className="hidden sm:inline">: not saved</span>
            </span>
          </span>
          <Button variant="outline" size="sm" onClick={onRetry}>
            Retry
          </Button>
        </span>
      ) : null}
    </div>
  );
}
