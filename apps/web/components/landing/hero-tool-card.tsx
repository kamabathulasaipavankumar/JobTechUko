"use client";

import type { LandingIntent } from "@jobtechuko/shared";
import { ArrowRightIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useHydrated } from "@/lib/use-hydrated";
import { buttonVariants } from "@/components/ui/button-variants";
import { SegmentedControl } from "./segmented-control";

const INTENTS = [
  { value: "optimize", label: "Optimize for a job" },
  { value: "edit", label: "Edit my resume" },
  { value: "build", label: "Build my first resume" },
] as const satisfies readonly { value: LandingIntent; label: string }[];

export function HeroToolCard() {
  const [intent, setIntent] = useState<LandingIntent>("optimize");
  const hydrated = useHydrated();
  const query = new URLSearchParams({ intent }).toString();
  const next = encodeURIComponent(`/dashboard?${query}`);

  return (
    <div data-hydrated={hydrated} className="flex flex-col gap-4 rounded-xl border bg-card p-4 shadow-sm sm:p-6">
      <h3 className="font-heading font-semibold">What do you want to do?</h3>
      <SegmentedControl stacked name="intent" legend="Choose a goal" options={INTENTS} value={intent}
        onChange={setIntent} />
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {intent === "build" ? "After sign-up, start with your work or your education, whichever is stronger."
          : intent === "edit" ? "After sign-up, upload or paste your resume to start editing."
          : "After sign-up, import your resume and add a job description to check your match."}
      </p>
      <Link prefetch={false} href={`/signup?${query}`} className={buttonVariants({ size: "lg", className: "min-h-11" })}>
        Sign up to continue
        <ArrowRightIcon data-icon="inline-end" aria-hidden />
      </Link>
      <Link prefetch={false} href={`/login?${query}&next=${next}`} className="inline-flex min-h-11 items-center justify-center text-sm font-medium text-primary underline underline-offset-4">
        Already have an account? Log in
      </Link>
    </div>
  );
}
