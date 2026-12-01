import { SparklesIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function CreditsBadge({ credits, className }: { credits: number; className?: string }) {
  const label = `${credits} AI ${credits === 1 ? "credit" : "credits"} left`;
  return (
    <span
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full bg-highlight px-3 text-sm font-semibold text-highlight-foreground tabular-nums",
        className,
      )}
      role="img"
      data-tour="credits"
      aria-label={label}
      title={label}
    >
      <SparklesIcon className="size-4" aria-hidden />
      <span aria-hidden>
        {credits}
        <span className="hidden sm:inline"> {credits === 1 ? "credit" : "credits"}</span>
      </span>
    </span>
  );
}
