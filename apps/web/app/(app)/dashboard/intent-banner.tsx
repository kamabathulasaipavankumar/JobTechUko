"use client";

import type { LandingChoice } from "@resumora/shared";
import { SparklesIcon, XIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FadeIn } from "@/components/motion/fade-in";
import { Button } from "@/components/ui/button";

const COPY: Record<LandingChoice["intent"], { title: string; body: string }> = {
  optimize: {
    title: "Let's optimize your resume for a job",
    body: "Create a resume below to get started. Uploading your file and matching it to a job description are coming soon.",
  },
  edit: {
    title: "Let's improve your resume",
    body: "Create a resume below and add your details. Importing an existing file is coming soon.",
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
