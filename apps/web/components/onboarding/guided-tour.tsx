"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import { duration, easeOut } from "@/components/motion/tokens";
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
 * popover (a bottom sheet on phones) with Back / Next / Skip. Focus moves
 * into the popover on every step and is trapped there; Esc ends the tour.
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
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const popoverRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const bodyId = useId();
  const step = steps[index]!;
  const isLast = index === steps.length - 1;

  // Measure the target (and keep it measured on scroll/resize).
  useEffect(() => {
    const target = findTarget(step);
    if (!target) return;
    target.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });

    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = target.getBoundingClientRect();
        setRect({ top: r.top - PAD, left: r.left - PAD, width: r.width + PAD * 2, height: r.height + PAD * 2 });
        setViewport({ width: window.innerWidth, height: window.innerHeight });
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

  // Move focus into the popover on every step (screen readers announce the new title).
  useEffect(() => {
    popoverRef.current?.focus();
  }, [index]);

  function onKeyDown(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.key === "Escape") {
      e.preventDefault();
      onSkip();
      return;
    }
    if (e.key !== "Tab") return;
    // Focus trap inside the popover.
    const focusables = popoverRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])");
    if (!focusables || focusables.length === 0) return;
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (e.shiftKey && (document.activeElement === first || document.activeElement === popoverRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }

  const isMobile = viewport.width > 0 && viewport.width < 640;
  const popoverWidth = 320;
  const desktopStyle = rect && !isMobile ? placePopover(rect, viewport, popoverWidth) : undefined;

  const transition = { duration: reduce ? 0 : duration.base, ease: easeOut };
  const sheet = isMobile || !rect || !desktopStyle;

  return (
    <div className="fixed inset-0 z-50" onKeyDown={onKeyDown}>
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

      <AnimatePresence mode="wait">
        <motion.div
          key={step.title}
          ref={popoverRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={bodyId}
          tabIndex={-1}
          className={
            sheet
              ? "fixed inset-x-3 bottom-3 flex flex-col gap-3 rounded-2xl border bg-popover p-5 text-popover-foreground shadow-lg outline-none"
              : "fixed flex flex-col gap-3 rounded-2xl border bg-popover p-5 text-popover-foreground shadow-lg outline-none"
          }
          style={desktopStyle}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0, transition }}
          exit={{ opacity: 0, y: 4, transition: { duration: reduce ? 0 : duration.fast } }}
        >
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">
            Step {index + 1} of {steps.length}
          </p>
          <h2 id={titleId} className="font-heading text-lg font-semibold">
            {step.title}
          </h2>
          <p id={bodyId} className="text-sm text-muted-foreground">
            {step.body}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <Button variant="ghost" onClick={onSkip}>
              Skip
            </Button>
            <div className="flex gap-2">
              {index > 0 ? (
                <Button variant="outline" onClick={() => setIndex((i) => i - 1)}>
                  Back
                </Button>
              ) : null}
              <Button onClick={() => (isLast ? onFinish() : setIndex((i) => i + 1))}>
                {isLast ? finishLabel : "Next"}
              </Button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/** The room a popover needs above or below its target. */
const POPOVER_ROOM = 220;

/**
 * Where the popover goes: below the target, else above, else beside it (a
 * tall target such as the preview), else undefined (shown as a bottom sheet).
 * Always inside the viewport.
 */
function placePopover(rect: Rect, viewport: { width: number; height: number }, width: number): React.CSSProperties | undefined {
  const clampLeft = (left: number) => Math.min(Math.max(12, left), viewport.width - width - 12);
  const clampTop = (top: number) => Math.min(Math.max(12, top), viewport.height - POPOVER_ROOM);
  const centered = clampLeft(rect.left + rect.width / 2 - width / 2);
  if (rect.top + rect.height + 12 + POPOVER_ROOM < viewport.height) return { left: centered, top: rect.top + rect.height + 12, width };
  if (rect.top - 12 - POPOVER_ROOM > 0) return { left: centered, bottom: viewport.height - rect.top + 12, width };
  if (rect.left - 12 - width >= 12) return { left: rect.left - 12 - width, top: clampTop(rect.top + 12), width };
  if (rect.left + rect.width + 12 + width <= viewport.width - 12) return { left: rect.left + rect.width + 12, top: clampTop(rect.top + 12), width };
  return undefined;
}
