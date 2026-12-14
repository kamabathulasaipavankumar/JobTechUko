"use client";

import { landingChoiceQuery, type LandingIntent } from "@jobtechuko/shared";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { MotionLink } from "@/components/motion/motion-link";
import { buttonVariants } from "@/components/ui/button";
import { SegmentedControl } from "./segmented-control";

const INTENTS = [
  { value: "optimize", label: "Optimize for a job" },
  { value: "edit", label: "Edit my resume" },
  { value: "build", label: "Build my first resume" },
] as const satisfies readonly { value: LandingIntent; label: string }[];

export function HeroToolCard() {
  const [intent, setIntent] = useState<LandingIntent>("optimize");
  const hydrated = useHydrated();
  const query = landingChoiceQuery({ intent });
  const next = encodeURIComponent(`/dashboard?${query}`);

  return (
    <div data-hydrated={hydrated} className="flex flex-col gap-4 rounded-2xl border bg-card p-4 shadow-lg sm:p-6">
      <h2 className="font-heading font-semibold">What do you want to do?</h2>
      <SegmentedControl name="intent" legend="Choose a goal" options={INTENTS} value={intent}
        onChange={setIntent} stacked />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {intent === "build" ? "After sign-up, start with your education and projects."
          : intent === "edit" ? "After sign-up, upload or paste your resume to start editing."
          : "After sign-up, import your resume and add a job description to check your match."}
      </p>
      <MotionLink href={`/signup?${query}`} className={buttonVariants({ size: "lg" })}>
        Sign up to continue
        <ArrowRightIcon data-icon="inline-end" aria-hidden />
      </MotionLink>
      <Link href={`/login?${query}&next=${next}`} className="inline-flex min-h-11 items-center justify-center text-sm font-medium text-primary underline underline-offset-4">
        Already have an account? Log in
      </Link>
    </div>
  );
}
