"use client";

import { motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { duration, easeOut } from "@/components/motion/tokens";
import { AppDialog, AppDialogBody, AppDialogFooter, AppDialogHeader, DialogTitle, DialogDescription } from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";

/**
 * Shared pieces of the guided tours (dashboard onboarding, workspace tour):
 * steps point at elements with `data-tour="<id>"`; a step whose target isn't
 * on the page (or isn't visible, e.g. on another tab) is skipped. "Seen" is
 * stored per user and tour in localStorage (per browser).
 */
export type TourStep = {
  /** `data-tour` value(s), most specific first: the first visible one is used. */
  target: string | readonly string[];
  title: string;
  body: string;
};

type Rect = { top: number; left: number; width: number; height: number };

const PAD = 6;

export function readSeen(key: string) {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return true; // storage blocked: never nag
  }
}

export function writeSeen(key: string) {
  try {
    window.localStorage.setItem(key, new Date().toISOString());
  } catch {
    /* ignore */
  }
}

export const noopSubscribe = () => () => {};

/** The step's first visible target, or null. */
export function findTarget(step: TourStep): HTMLElement | null {
  const ids = typeof step.target === "string" ? [step.target] : step.target;
  for (const id of ids) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${id}"]`);
    if (el && el.getClientRects().length > 0) return el;
  }
  return null;
}

/** The steps whose target is on the page right now. */
export function availableSteps(steps: readonly TourStep[]): TourStep[] {
  return steps.filter((s) => findTarget(s));
}

/**
 * The spotlight: dims the page, rings the current step's target and shows a
 * centered dialog with Back / Next / Skip. Focus moves
 * into the dialog on every step and is trapped there; Esc ends the tour.
 */
export function Spotlight({
  steps,
  onFinish,
  onSkip = onFinish,
  finishLabel = "Done",
}: {
  steps: readonly TourStep[];
  /** The last step's button. */
  onFinish: () => void;
  /** Skip and Esc (default: the same as finishing). */
  onSkip?: () => void;
  /** The last step's button ("Done", "Finish"). */
  finishLabel?: string;
}) {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<Rect | null>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const step = steps[index]!;
  const isLast = index === steps.length - 1;

  // Measure the target (and keep it measured on scroll/resize).
  useEffect(() => {
    const target = findTarget(step);
    if (!target) return;
    target.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });

    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = target.getBoundingClientRect();
        setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
      });
    };
    measure();
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [step, reduce]);

  // Move focus into the dialog on every step (screen readers announce the new title).
  useEffect(() => {
    popoverRef.current?.focus();
  }, [index]);

  const transition = { duration: reduce ? 0 : duration.base, ease: easeOut };

  return (
    <div className="fixed inset-0 z-50">
      {/* Click-blocking layer; the spotlight's huge shadow does the dimming. */}
      <div className="absolute inset-0" aria-hidden onClick={(e) => e.stopPropagation()} />

      {rect ? (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 rounded-xl ring-2 ring-primary ring-offset-2 ring-offset-transparent"
          style={{ boxShadow: "0 0 0 9999px var(--overlay)" }}
          initial={false}
          animate={{ x: rect.left, y: rect.top, width: rect.width, height: rect.height }}
          transition={transition}
        />
      ) : null}

      <AppDialog spotlight size="sm" open disablePointerDismissal onOpenChange={(open) => !open && onSkip()}>
        <AppDialogHeader ref={popoverRef} tabIndex={-1}>
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">
            Step {index + 1} of {steps.length}
          </p>
          <DialogTitle>{step.title}</DialogTitle>
        </AppDialogHeader>
        <AppDialogBody>
          <DialogDescription>{step.body}</DialogDescription>
        </AppDialogBody>
        <AppDialogFooter className="flex-row items-center justify-between sm:justify-between">
          <Button variant="ghost" onClick={onSkip}>
            Skip
          </Button>
          <div className="flex gap-2">
            {index > 0 ? (
              <Button variant="outline" onClick={() => setIndex((i) => i - 1)}>
                Back
              </Button>
            ) : null}
            <Button onClick={() => (isLast ? onFinish() : setIndex((i) => i + 1))}>{isLast ? finishLabel : "Next"}</Button>
          </div>
        </AppDialogFooter>
      </AppDialog>
    </div>
  );
}
