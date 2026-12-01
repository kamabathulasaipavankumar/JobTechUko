"use client";

import { PlusIcon } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { createResume, type ResumeActionResult } from "./actions";

export function NewResumeButton({ label = "New resume" }: { label?: string }) {
  const [state, action, pending] = useActionState<ResumeActionResult | null>(createResume, null);

  return (
    <form action={action} className="flex flex-col items-start gap-2">
      <Button type="submit" disabled={pending} data-tour="new-resume">
        <PlusIcon data-icon="inline-start" aria-hidden />
        {pending ? "Creating…" : label}
      </Button>
      {state && !state.ok && state.error ? (
        <p role="alert" className="text-sm text-destructive">
          {state.error}
        </p>
      ) : null}
    </form>
  );
}
