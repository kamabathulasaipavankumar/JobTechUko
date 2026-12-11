"use client";

import type { Resume } from "@jobtechuko/shared";
import { EyeIcon, EyeOffIcon, InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * What the Tailoring mode shows in the editor's preview: the tailored copy
 * (the base with the accepted changes, and the one being previewed) and where
 * those changes are. Never the editor's document: autosave, undo and the
 * stored page breaks never see it (B8: the base is never written).
 */
export type TailorPreview = {
  resume: Resume;
  /** targetFallbacks() of each accepted (or previewed) change, for the marks. */
  marks: string[][];
  /** Accepted changes not saved as a new resume yet (the Edit-mode banner). */
  pending: number;
  /** A change shown before it's accepted ("Preview"). */
  previewing: boolean;
  onStopPreview: () => void;
};

/** Above the preview in Tailoring mode: whose document this is, and the marks toggle. */
export function TailoredPreviewBanner({
  preview,
  showChanges,
  onToggleShow,
}: {
  preview: TailorPreview;
  showChanges: boolean;
  onToggleShow: () => void;
}) {
  return (
    <div role="region" aria-label="Tailored copy" className="flex flex-col gap-3 rounded-xl border border-ring bg-card p-3 shadow-sm">
      <p className="text-sm">
        <span className="font-semibold">Tailored copy.</span>{" "}
        <span className="text-muted-foreground">
          {preview.previewing
            ? "Showing a change you haven't accepted yet. Your base resume is unchanged."
            : "Your accepted changes are marked. Your base resume is unchanged."}
        </span>
      </p>
      <div className="flex flex-wrap gap-2">
        {preview.marks.length > 0 ? (
          <Button size="sm" variant="outline" onClick={onToggleShow}>
            {showChanges ? <EyeOffIcon data-icon="inline-start" aria-hidden /> : <EyeIcon data-icon="inline-start" aria-hidden />}
            {showChanges ? "Hide changes" : "Show changes"}
          </Button>
        ) : null}
        {preview.previewing ? (
          <Button size="sm" variant="ghost" onClick={preview.onStopPreview}>
            Stop previewing
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/** Edit mode while tailoring changes wait: the student is editing the BASE, not the tailored copy. */
export function EditingBaseBanner({ pending, onBack }: { pending: number; onBack: () => void }) {
  return (
    <div role="note" className="mb-6 flex flex-col gap-2 rounded-xl bg-highlight p-4 text-sm text-highlight-foreground sm:flex-row sm:items-center sm:justify-between">
      <p className="flex items-start gap-2">
        <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          <span className="font-semibold">You&apos;re editing your base resume.</span>{" "}
          {pending === 1 ? "1 tailoring change is" : `${pending} tailoring changes are`} waiting in Tailoring.
        </span>
      </p>
      <Button size="sm" variant="outline" className="shrink-0 bg-card" onClick={onBack}>
        Back to Tailoring
      </Button>
    </div>
  );
}
