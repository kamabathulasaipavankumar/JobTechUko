import type { AnalysisStep } from "@jobtechuko/shared";
import { CheckIcon, CircleIcon, LoaderCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RequestRun } from "./use-tailor-request";

type Row = { label: string; done: readonly AnalysisStep[]; active: readonly AnalysisStep[] };

/**
 * The steps of a running Match or Tailor request, inline (not a dialog: the
 * page stays readable). Steps move only on real events; Cancel is offered
 * until the AI has answered (then it counts either way, and says so).
 */
export function TailorProgress({
  run,
  rows,
  hint,
  canCancel,
  onCancel,
}: {
  run: Extract<RequestRun, { phase: "running" }>;
  rows: readonly Row[];
  hint: string;
  canCancel: boolean;
  onCancel: () => void;
}) {
  const answered = run.reached !== "started";
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-3 rounded-xl border border-ring bg-card p-4 shadow-xs">
      <ul className="flex flex-col gap-2">
        {rows.map((row) => {
          const state = row.done.includes(run.reached) ? "done" : row.active.includes(run.reached) ? "active" : "pending";
          return (
            <li key={row.label} className="flex items-center gap-3 text-sm">
              {state === "done" ? (
                <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground">
                  <CheckIcon className="size-3.5" aria-hidden />
                </span>
              ) : state === "active" ? (
                <LoaderCircleIcon className="size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
              ) : (
                <CircleIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              )}
              <span className={state === "pending" ? "text-muted-foreground" : "font-medium"}>
                {row.label}
                <span className="sr-only">{state === "done" ? " (done)" : state === "active" ? " (in progress)" : ""}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <p className="text-sm text-muted-foreground">{answered ? "The AI has answered, so this run counts. Almost done." : hint}</p>
      {canCancel || run.cancelling ? (
        <Button variant="outline" className="w-full sm:w-auto sm:self-start" disabled={run.cancelling} onClick={onCancel}>
          {run.cancelling ? "Cancelling…" : "Cancel"}
        </Button>
      ) : null}
    </div>
  );
}
