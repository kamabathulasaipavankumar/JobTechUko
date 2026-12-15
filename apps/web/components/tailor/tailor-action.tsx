"use client";

import { formatResetDate } from "@jobtechuko/shared";
import { CircleAlertIcon, InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
export type TailorUsage = { used: number; limit: number; credits: number; nextReset: string };

export const MATCH_ROWS = [
  { label: "Reading the job description", done: ["answered", "checked", "stored"], active: ["started"] },
  { label: "Finding the skills it asks for", done: ["checked", "stored"], active: ["answered"] },
  { label: "Comparing it with your resume", done: ["stored"], active: ["checked"] },
] as const;

export const PROPOSAL_ROWS = [
  { label: "Sending your resume and the job", done: ["answered", "checked", "stored"], active: ["started"] },
  { label: "Checking every change against your resume", done: ["checked", "stored"], active: ["answered"] },
] as const;

export function TailorAction({
  buttonRef,
  hasProposals,
  usage,
  disabled,
  onTailor,
}: {
  buttonRef?: React.Ref<HTMLButtonElement>;
  hasProposals: boolean;
  usage: TailorUsage | null;
  disabled: boolean;
  onTailor: () => void;
}) {
  if (hasProposals) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Button ref={buttonRef} onClick={onTailor} disabled={disabled}>
          Review your changes
        </Button>
        <p className="text-sm text-muted-foreground">Already made for this job: no extra cost.</p>
      </div>
    );
  }
  const left = usage ? Math.max(0, usage.limit - usage.used) : null;
  const none = usage !== null && left === 0 && usage.credits === 0;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Button ref={buttonRef} onClick={onTailor} disabled={disabled || none} className="sm:self-start">
          Tailor my resume
        </Button>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            {usage === null || left === null
              ? "Uses 1 of your tailorings this month."
              : left > 0
                ? `Uses 1 of your tailorings (${left} left this month).`
                : usage.credits > 0
                  ? "You've used this month's tailorings, so this uses 1 top-up credit."
                  : `You've used this month's tailorings. They reset on ${formatResetDate(usage.nextReset)}.`}{" "}
            Your base resume never changes.
          </span>
        </p>
      </div>
    </div>
  );
}

export function ErrorNote({ message }: { message: string }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-destructive/40 bg-destructive/5 p-4 text-sm text-destructive">
      <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{message}</span>
    </p>
  );
}

