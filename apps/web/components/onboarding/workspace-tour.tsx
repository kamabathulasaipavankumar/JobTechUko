"use client";

import { useCallback, useState } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { AppDialog, AppDialogBody, DialogDescription, AppDialogFooter, AppDialogHeader, DialogTitle } from "@/components/ui/app-dialog";
import { Spotlight, availableSteps, readSeen, writeSeen, type TourStep } from "./guided-tour";

/**
 * The workspace tour: once per user (per browser), after their FIRST
 * successful AI analysis (not when an old one is shown again). Steps whose
 * target isn't visible are skipped (e.g. the preview on a phone's other tab).
 * Ends with a short "You're all set" dialog.
 */
const STEPS: readonly TourStep[] = [
  {
    target: "ats-score",
    title: "Your ATS score",
    body: "A quick rule-based check: can tracking systems read your resume, and is it complete? It's a guide, not a recruiter's verdict. It updates as you type.",
  },
  {
    target: "suggestion-card",
    title: "Suggestions, by priority",
    body: "Each card says what to improve and why. Hover or tap it to see the exact place in your resume.",
  },
  {
    target: "fix-with-ai",
    title: "Fix with AI",
    body: "Try the AI's wording first. It only rephrases what you wrote and keeps every skill, tool and number.",
  },
  {
    target: ["draft-toolbar", "preview-tools"],
    title: "Check it in the preview",
    body: "Changes you try show up here as a draft. Nothing is saved until you accept them, and Undo works afterwards.",
  },
  {
    target: "download",
    title: "Download when you're ready",
    body: "Get an ATS-friendly PDF in the template you picked. Downloads are free.",
  },
];

// Bump the version to show a changed tour again.
// "resumora:" is the product's old name, kept on purpose: a new key would show the tour again to everyone.
export const workspaceTourKey = (userId: string) => `resumora:tour:analysis:v1:${userId}`;

export function useWorkspaceTour(userId: string) {
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [finished, setFinished] = useState(false);

  /** Starts the tour if this user hasn't seen it. Call after the analyzing dialog has closed. */
  const maybeStart = useCallback(() => {
    const key = workspaceTourKey(userId);
    if (readSeen(key)) return;
    const available = availableSteps(STEPS);
    if (available.length === 0) return;
    writeSeen(key); // once, even if the tab is closed mid-tour
    setSteps(available);
  }, [userId]);

  const endSpotlight = useCallback(() => {
    setSteps(null);
    setFinished(true);
  }, []);
  const skip = useCallback(() => setSteps(null), []);

  return { steps, finished, maybeStart, endSpotlight, skip, closeFinish: () => setFinished(false) };
}

export function WorkspaceTour({
  steps,
  finished,
  onEndSpotlight,
  onSkip,
  onKeepEditing,
  onTailor,
}: {
  steps: readonly TourStep[] | null;
  finished: boolean;
  onEndSpotlight: () => void;
  onSkip: () => void;
  onKeepEditing: () => void;
  onTailor: () => void;
}) {
  return (
    <>
      {steps ? <Spotlight steps={steps} onFinish={onEndSpotlight} onSkip={onSkip} finishLabel="Finish" /> : null}
      <AppDialog open={finished} onOpenChange={(open) => !open && onKeepEditing()}>
        <AppDialogHeader className="items-center text-center">
          <BrandLogo variant="mark" size="xl" className="mb-2" />
          <DialogTitle className="font-heading text-xl">You&apos;re all set</DialogTitle>
        </AppDialogHeader>
        <AppDialogBody>
          <DialogDescription>
            Work through the suggestions at your own pace. When you have a job in mind, tailor your resume to it.
          </DialogDescription>
        </AppDialogBody>
        <AppDialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-center">
          <Button variant="outline" onClick={onKeepEditing}>
            Keep editing
          </Button>
          <Button onClick={onTailor}>Tailor to a job</Button>
        </AppDialogFooter>
      </AppDialog>
    </>
  );
}
