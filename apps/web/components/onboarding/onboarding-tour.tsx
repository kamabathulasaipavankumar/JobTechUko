"use client";

import { PRODUCT_NAME } from "@jobtechuko/shared";
import { useCallback, useState, useSyncExternalStore } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { useHydrated } from "@/lib/use-hydrated";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spotlight, availableSteps, noopSubscribe, readSeen, writeSeen, type TourStep } from "./guided-tour";

/**
 * First-visit welcome + spotlight tour. Targets are elements with
 * `data-tour="<id>"`; a step whose target isn't on the page is skipped.
 * "Seen" is stored per user in localStorage (per browser, for now).
 */
const STEPS: readonly TourStep[] = [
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
];
// v2: the credits step became the usage step (Step 2.2); bump to show a changed tour again.
// "resumora:" is the product's old name, kept on purpose: a new key would show the tour again to everyone.
const storageKey = (userId: string) => `resumora:tour:v2:${userId}`;

export function OnboardingTour({ userId }: { userId: string }) {
  const key = storageKey(userId);
  // Server snapshot = "seen" so the modal never renders during SSR/prerender.
  const seen = useSyncExternalStore(noopSubscribe, () => readSeen(key), () => true);
  const [phase, setPhase] = useState<"welcome" | "touring" | "closed">("welcome");
  const [steps, setSteps] = useState<TourStep[]>([]);

  const finish = useCallback(() => {
    writeSeen(key);
    setPhase("closed");
    // Return focus to the primary action.
    requestAnimationFrame(() => document.querySelector<HTMLElement>('[data-tour="new-resume"]')?.focus());
  }, [key]);

  function start() {
    const available = availableSteps(STEPS);
    if (available.length === 0) return finish();
    setSteps(available);
    setPhase("touring");
  }

  // Whether the welcome shows is only known after hydration (localStorage), and it
  // opens after the page is visible: `data-onboarding` marks that it's decided.
  const hydrated = useHydrated();
  const done = seen || phase === "closed";
  const marker = hydrated ? <span hidden data-onboarding={done ? "done" : "open"} /> : null;
  if (done) return marker;

  return (
    <>
      {marker}
      <Dialog open={phase === "welcome"} onOpenChange={(open) => !open && finish()}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader className="items-center text-center">
            <BrandLogo variant="mark" size="xl" className="mb-2" />
            <DialogTitle className="font-heading text-xl">Welcome to {PRODUCT_NAME}</DialogTitle>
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
