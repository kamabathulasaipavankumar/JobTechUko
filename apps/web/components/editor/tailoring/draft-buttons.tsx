import { FileTextIcon, LoaderCircleIcon, SparklesIcon } from "lucide-react";
import type { RefObject } from "react";
import { Button } from "@/components/ui/button";
import type { aiCost } from "./email-messages";

export function DraftButtons({ ids, busy, disabled, request, aiButton, cost }: {
  ids: string;
  busy: string | null;
  disabled: boolean;
  request: (mode: "template" | "ai") => void;
  aiButton: RefObject<HTMLButtonElement | null>;
  cost: ReturnType<typeof aiCost>;
}) {
  return (
    <div className="grid gap-3 grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]">
      <div className="flex flex-col gap-1.5">
        <Button variant="outline" disabled={disabled} onClick={() => request("template")} aria-describedby={`${ids}-free`}>
          {busy === "template" ? (
            <LoaderCircleIcon className="animate-spin motion-reduce:animate-none" aria-hidden />
          ) : (
            <FileTextIcon data-icon="inline-start" aria-hidden />
          )}
          Use free template
        </Button>
        <p id={`${ids}-free`} className="text-xs text-muted-foreground">
          Unlimited
        </p>
      </div>
      <div className="flex flex-col gap-1.5">
        <Button
          ref={aiButton}
          variant="outline"
          disabled={disabled || cost.none}
          onClick={() => request("ai")}
          aria-describedby={`${ids}-cost`}
        >
          <SparklesIcon data-icon="inline-start" aria-hidden />
          Draft with AI
        </Button>
        <p id={`${ids}-cost`} className="text-xs text-muted-foreground">
          {cost.text}
        </p>
      </div>
    </div>
  );
}
