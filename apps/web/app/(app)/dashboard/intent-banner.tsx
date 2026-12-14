"use client";

import type { LandingChoice } from "@jobtechuko/shared";
import { FileUpIcon, SparklesIcon, XIcon } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FadeIn } from "@/components/motion/fade-in";
import { Button, buttonVariants } from "@/components/ui/button";

const COPY: Record<LandingChoice["intent"], { title: string; body: string }> = {
  optimize: {
    title: "Let's optimize your resume for a job",
    body: "Start by importing your resume. For your privacy, nothing you added before signing up was uploaded, so add it again here. Then open Tailoring to check your job match and save a tailored copy.",
  },
  edit: {
    title: "Let's improve your resume",
    body: "Import your existing resume to get started. For your privacy, nothing you added before signing up was uploaded, so add it again here.",
  },
  build: {
    title: "Let's build your first resume",
    body: "Create a resume below. We'll guide you through education, projects, internships and skills.",
  },
};

/** Continues the choice made on the landing page (?intent=…), then gets out of the way. */
export function IntentBanner({ choice }: { choice: LandingChoice }) {
  const router = useRouter();
  const [open, setOpen] = useState(true);
  if (!open) return null;
  const { title, body } = COPY[choice.intent];

  return (
    <FadeIn>
      <div
        role="status"
        className="flex items-start gap-3 rounded-xl border border-primary/30 bg-accent p-4 text-accent-foreground"
      >
        <SparklesIcon className="mt-0.5 size-5 shrink-0" aria-hidden />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="font-heading font-semibold">{title}</p>
          <p className="text-sm">{body}</p>
          {choice.intent !== "build" ? (
            <Link
              href={`/resume/import?source=${choice.source === "paste" ? "paste" : "upload"}`}
              className={buttonVariants({ variant: "outline", size: "sm", className: "mt-2 self-start" })}
            >
              <FileUpIcon data-icon="inline-start" aria-hidden />
              {choice.source === "paste" ? "Paste your resume" : "Import your resume"}
            </Link>
          ) : null}
        </div>
        <Button
          variant="ghost"
          size="icon-sm"
          className="-my-1 -mr-1 text-accent-foreground hover:bg-card/60"
          aria-label="Dismiss"
          onClick={() => {
            setOpen(false);
            router.replace("/dashboard", { scroll: false });
          }}
        >
          <XIcon aria-hidden />
        </Button>
      </div>
    </FadeIn>
  );
}
