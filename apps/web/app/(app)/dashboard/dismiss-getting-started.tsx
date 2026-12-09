"use client";

import { XIcon } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { dismissGettingStarted } from "./actions";

/** Hides "Getting started" for good (stored on the profile). */
export function DismissGettingStarted({ className }: { className?: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button
      variant="ghost"
      size="icon"
      className={className}
      aria-label="Hide getting started"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          const result = await dismissGettingStarted();
          if (!result.ok) toast.error(result.error ?? "Couldn't hide it. Please try again.");
        })
      }
    >
      <XIcon aria-hidden />
    </Button>
  );
}
