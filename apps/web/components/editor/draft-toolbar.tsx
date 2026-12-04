"use client";

import { CheckIcon, CircleAlertIcon, EyeIcon, EyeOffIcon, XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Above the preview while AI changes are shown as a draft. Nothing is saved
 * until "Accept changes" (the editor's applyEdits: one undo step, autosave).
 * "Decline changes" just drops the draft: the document never changed.
 * "Hide changes" removes the marks to show the clean result.
 */
export function DraftToolbar({
  count,
  stale,
  showChanges,
  onToggleShow,
  onAccept,
  onDecline,
}: {
  count: number;
  /** The draft no longer applies (the text changed): only Decline is possible. */
  stale: boolean;
  showChanges: boolean;
  onToggleShow: () => void;
  onAccept: () => void;
  onDecline: () => void;
}) {
  return (
    <div
      role="region"
      aria-label="Draft changes"
      data-tour="draft-toolbar"
      className="flex flex-col gap-3 rounded-xl border border-ring bg-card p-3 shadow-sm"
    >
      <p className="flex items-start gap-2 text-sm">
        {stale ? (
          <>
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
            <span>These changes no longer match your resume.</span>
          </>
        ) : (
          <span>
            <span className="font-semibold">
              {count} {count === 1 ? "change" : "changes"} in draft.
            </span>{" "}
            <span className="text-muted-foreground">Nothing is saved until you accept.</span>
          </span>
        )}
      </p>
      <div className="flex flex-wrap gap-2">
        {!stale ? (
          <>
            <Button size="sm" onClick={onAccept}>
              <CheckIcon data-icon="inline-start" aria-hidden />
              Accept changes ({count})
            </Button>
            <Button size="sm" variant="outline" onClick={onToggleShow}>
              {showChanges ? <EyeOffIcon data-icon="inline-start" aria-hidden /> : <EyeIcon data-icon="inline-start" aria-hidden />}
              {showChanges ? "Hide changes" : "Show changes"}
            </Button>
          </>
        ) : null}
        <Button size="sm" variant="ghost" onClick={onDecline}>
          <XIcon data-icon="inline-start" aria-hidden />
          Decline changes
        </Button>
      </div>
    </div>
  );
}
