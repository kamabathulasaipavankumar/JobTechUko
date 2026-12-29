"use client";

import {
  AI_FEATURE_LABEL,
  MONTHLY_FEATURES,
  formatResetDate,
  type UsageSummary,
} from "@jobtechuko/shared";
import { ProgressRing } from "@/components/dashboard/progress-ring";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** Sum the same monthly allowances shown in the popover. */
export function aiUsesLeft(usage: UsageSummary): { left: number; total: number; percent: number } {
  let left = 0;
  let total = 0;
  for (const feature of MONTHLY_FEATURES) {
    const { used, limit } = usage.monthly[feature];
    total += limit;
    left += Math.max(0, limit - used);
  }
  return { left, total, percent: total > 0 ? Math.round((left / total) * 100) : 0 };
}

/**
 * The pill's "AI · N left": every AI use the student can still start, i.e. what's
 * left of the monthly allowances plus top-up credits (spent once a monthly limit
 * runs out). The ring shows the monthly share left; the popover has the split.
 */
export function usagePillLabel(usage: UsageSummary): string {
  return `AI · ${aiUsesLeft(usage).left + Math.max(0, usage.credits)} left`;
}

export function UsageMenu({ usage }: { usage: UsageSummary | null }) {
  const pill = usage ? aiUsesLeft(usage) : null;
  const label = usage ? usagePillLabel(usage) : "AI usage";
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="min-w-11 gap-2 rounded-full bg-card px-3 shadow-xs"
            // The visible text, so speech and sight agree; the popover gives the split and reset date.
            aria-label={label}
            data-tour="usage"
          />
        }
      >
        <ProgressRing value={pill?.percent ?? 0} size={18} stroke={3} band="good" />
        <span aria-hidden className={cn("font-semibold tabular-nums", !usage && "hidden sm:inline")}>
          {label}
        </span>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(20rem,calc(100vw-2rem))] gap-3 p-4">
        <div className="flex flex-col gap-0.5">
          <PopoverTitle className="font-heading text-base font-semibold">
            {usage ? `${usage.planName} plan` : "AI usage"}
          </PopoverTitle>
          <PopoverDescription className="text-xs">
            {usage
              ? `Monthly limits reset on ${formatResetDate(usage.nextMonthlyReset)}.`
              : "We couldn't load your usage right now. Please refresh the page."}
          </PopoverDescription>
        </div>

        {usage ? (
          <ul className="flex flex-col gap-3">
            {MONTHLY_FEATURES.map((feature) => (
              <UsageRow
                key={feature}
                label={AI_FEATURE_LABEL[feature]}
                used={usage.monthly[feature].used}
                limit={usage.monthly[feature].limit}
              />
            ))}
          </ul>
        ) : null}

        {usage && usage.credits > 0 ? (
          <p className="rounded-md bg-highlight px-3 py-2 text-xs font-medium text-highlight-foreground">
            Top-up credits: {usage.credits}. Used after a monthly limit runs out.
          </p>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

function UsageRow({ label, used, limit }: { label: string; used: number; limit: number }) {
  const shown = Math.min(used, limit);
  const usedUp = limit > 0 && used >= limit;
  const percent = limit > 0 ? Math.round((shown / limit) * 100) : 100;
  return (
    <li className="flex flex-col gap-1.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-medium">{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {shown}/{limit} this month
          {usedUp ? <span className="ml-1.5 font-semibold text-foreground">· Used up</span> : null}
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
        <div
          className={cn("h-full rounded-full", usedUp ? "bg-muted-foreground" : "bg-primary")}
          style={{ width: `${percent}%` }}
        />
      </div>
    </li>
  );
}
