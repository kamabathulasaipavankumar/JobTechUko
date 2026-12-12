"use client";

import { formatResetDate } from "@jobtechuko/shared";
import { CircleAlertIcon, InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TailorProgress } from "./tailor-progress";
import type { RequestRun } from "./use-tailor-request";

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

/**
 * "Tailor my resume" (1 tailoring, with what it costs this month), its real
 * progress, or "Review your changes" when proposals for this job already exist.
 */
export function TailorAction({
  hasProposals,
  run,
  canCancel,
  usage,
  disabled,
  onTailor,
  onCancel,
}: {
  hasProposals: boolean;
  run: RequestRun;
  canCancel: boolean;
  usage: TailorUsage | null;
  disabled: boolean;
  onTailor: () => void;
  onCancel: () => void;
}) {
  if (run.phase === "running") {
    return <TailorProgress run={run} rows={PROPOSAL_ROWS} hint="Usually 20–40 seconds." canCancel={canCancel} onCancel={onCancel} />;
  }
  if (hasProposals) {
    return (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Button onClick={onTailor} disabled={disabled}>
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
      {run.phase === "error" ? <ErrorNote message={run.error} /> : null}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
        <Button onClick={onTailor} disabled={disabled || none} className="sm:self-start">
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

