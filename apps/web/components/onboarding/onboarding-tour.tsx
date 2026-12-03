"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { LogoMark } from "@/components/layout/logo";
import { duration, easeOut } from "@/components/motion/tokens";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

/**
 * First-visit welcome + spotlight tour. Targets are elements with
 * `data-tour="<id>"`; a step whose target isn't on the page is skipped.
 * "Seen" is stored per user in localStorage (per browser, for now).
 */
const STEPS = [
  {
    target: "new-resume",
    title: "Start a resume",
    body: "Create a new resume here. Make one per role or company so each stays focused.",
  },
  {
    target: "usage",
    title: "Your free AI allowance",
    body: "Each month you get free tailorings, analyses, cover letters and imports, plus daily chat messages. Check what's left here.",
  },
  {
    target: "resume-menu",
    title: "Manage each resume",
    body: "Use this menu to rename, duplicate or delete a resume.",
  },
  {
    target: "account-menu",
    title: "Your account",
    body: "See your details and log out from here.",
  },
] as const;

type Step = (typeof STEPS)[number];
type Rect = { top: number; left: number; width: number; height: number };

const PAD = 6;
// v2: the credits step became the usage step (Step 2.2); bump to show a changed tour again.
const storageKey = (userId: string) => `resumora:tour:v2:${userId}`;

function readSeen(key: string) {
  try {
    return window.localStorage.getItem(key) !== null;
  } catch {
    return true; // storage blocked: never nag
  }
}

function writeSeen(key: string) {
  try {
    window.localStorage.setItem(key, new Date().toISOString());
  } catch {
    /* ignore */
  }
}

const noopSubscribe = () => () => {};

function findTarget(step: Step) {
  return document.querySelector<HTMLElement>(`[data-tour="${step.target}"]`);
}

export function OnboardingTour({ userId }: { userId: string }) {
  const key = storageKey(userId);
  // Server snapshot = "seen" so the modal never renders during SSR/prerender.
  const seen = useSyncExternalStore(noopSubscribe, () => readSeen(key), () => true);
  const [phase, setPhase] = useState<"welcome" | "touring" | "closed">("welcome");
  const [steps, setSteps] = useState<Step[]>([]);

  const finish = useCallback(() => {
    writeSeen(key);
    setPhase("closed");
    // Return focus to the primary action.
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-tour="new-resume"]')?.focus());
  }, [key]);

  function start() {
    const available = STEPS.filter((s) => findTarget(s));
    if (available.length === 0) return finish();
    setSteps(available);
    setPhase("touring");
  }

  if (seen || phase === "closed") return null;

  return (
    <>
      <Dialog open={phase === "welcome"} onOpenChange={(open) => !open && finish()}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <LogoMark className="mb-2 size-12 rounded-xl [&_svg]:size-7" />
            <DialogTitle className="font-heading text-xl">Welcome to Resumora</DialogTitle>
            <DialogDescription>
              Let&apos;s take a 30-second tour of your dashboard so you know where everything is.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <Button variant="ghost" onClick={finish}>
              Skip tour
            </Button>
            <Button onClick={start} autoFocus>
              Start tour
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {phase === "touring" ? <Spotlight steps={steps} onFinish={finish} /> : null}
    </>
  );
}

function Spotlight({ steps, onFinish }: { steps: Step[]; onFinish: () => void }) {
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
      onFinish();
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
  const below = rect ? rect.top + rect.height + 12 + 200 < viewport.height : true;
  const desktopStyle: React.CSSProperties | undefined =
    rect && !isMobile
      ? {
          left: Math.min(Math.max(12, rect.left + rect.width / 2 - popoverWidth / 2), viewport.width - popoverWidth - 12),
          ...(below ? { top: rect.top + rect.height + 12 } : { bottom: viewport.height - rect.top + 12 }),
          width: popoverWidth,
        }
      : undefined;

  const transition = { duration: reduce ? 0 : duration.base, ease: easeOut };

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
          key={step.target}
          ref={popoverRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          aria-describedby={bodyId}
          tabIndex={-1}
          className={
            isMobile || !rect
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
            <Button variant="ghost" onClick={onFinish}>
              Skip
            </Button>
            <div className="flex gap-2">
              {index > 0 ? (
                <Button variant="outline" onClick={() => setIndex((i) => i - 1)}>
                  Back
                </Button>
              ) : null}
              <Button onClick={() => (isLast ? onFinish() : setIndex((i) => i + 1))}>
                {isLast ? "Done" : "Next"}
              </Button>
            </div>
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
