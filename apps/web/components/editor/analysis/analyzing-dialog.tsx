"use client";

import { CheckIcon, CircleAlertIcon, CircleIcon, LoaderCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AppDialog, AppDialogBody, DialogDescription, AppDialogFooter, AppDialogHeader, DialogTitle } from "@/components/ui/app-dialog";
import { cn } from "@/lib/utils";
import { RUN_STEPS, type AnalysisRun, type RunStep } from "./use-analysis-run";

type RowState = "pending" | "active" | "done";

/** The checklist rows, each driven only by the events the server actually sent. */
const ROWS: ReadonlyArray<{ label: string; state: (reached: number) => RowState }> = [
  { label: "Saving your latest changes", state: (r) => (r >= 1 ? "done" : "active") },
  { label: "Sending your resume to the AI", state: (r) => (r >= 2 ? "done" : r === 1 ? "active" : "pending") },
  { label: "AI response received", state: (r) => (r >= 2 ? "done" : "pending") },
  { label: "Checking suggestions and saving", state: (r) => (r >= 4 ? "done" : r >= 2 ? "active" : "pending") },
];

/**
 * "Getting AI feedback": a checklist of real steps (no timers), a note on how
 * long it usually takes, and Cancel. Clicking outside doesn't close it; Esc
 * cancels while cancelling is still possible. Once the AI has answered, the
 * call counts, so Cancel goes away and the dialog says so.
 */
export function AnalyzingDialog({
  run,
  canCancel,
  onCancel,
  onRetry,
  onClose,
}: {
  run: AnalysisRun;
  canCancel: boolean;
  onCancel: () => void;
  onRetry: () => void;
  onClose: () => void;
}) {
  const open = run.phase !== "idle";
  const reachedStep: RunStep | null = run.phase === "idle" ? null : run.reached;
  const reached = reachedStep ? RUN_STEPS.indexOf(reachedStep) : -1;
  const cancelling = run.phase === "running" && run.cancelling;
  const answered = reached >= 2;
  const status =
    run.phase === "error"
      ? run.error
      : cancelling
        ? "Cancelling…"
        : (ROWS.find((row) => row.state(reached) === "active")?.label ?? "Finishing up");

  return (
    <AppDialog
      busy={run.phase === "running"}
      data-analyzing-dialog
      open={open}
      disablePointerDismissal
      onOpenChange={(next) => {
        if (next) return;
        if (run.phase === "error") onClose();
        else if (canCancel && !cancelling) onCancel();
      }}
    >
      <AppDialogHeader>
        <DialogTitle className="text-lg font-bold">Getting AI feedback</DialogTitle>
      </AppDialogHeader>
      <AppDialogBody>
        <DialogDescription>
          This usually takes 20–40 seconds. You can keep this tab open in the background.
        </DialogDescription>

        <ol className="flex flex-col gap-3" aria-label="Progress">
          {ROWS.map((row) => {
            const state: RowState =
              run.phase === "error" && row.state(reached) === "active" ? "pending" : row.state(reached);
            return (
              <li key={row.label} className="flex items-center gap-3 text-sm">
                <StepIcon state={state} />
                <span className={cn(state === "pending" && "text-muted-foreground", state === "active" && "font-semibold")}>
                  {row.label}
                  <span className="sr-only">
                    {state === "done" ? " (done)" : state === "active" ? " (in progress)" : ""}
                  </span>
                </span>
              </li>
            );
          })}
        </ol>

        {/* One polite status line: each real step is announced once. */}
        <p className="sr-only" role="status" aria-live="polite">
          {status}
        </p>

        {run.phase === "error" ? (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-destructive/40 p-3 text-sm text-destructive"
          >
            <CircleAlertIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
            {run.error}
          </p>
        ) : answered ? (
          <p className="rounded-lg bg-muted p-3 text-sm">
            The AI already answered, so this analysis counts. We&apos;ll keep the result.
          </p>
        ) : null}
      </AppDialogBody>
      {run.phase === "error" || canCancel ? (
        <AppDialogFooter>
          {run.phase === "error" ? (
            <>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button onClick={onRetry}>Try again</Button>
            </>
          ) : canCancel ? (
            <Button variant="outline" onClick={onCancel} disabled={cancelling}>
              {cancelling ? "Cancelling…" : "Cancel"}
            </Button>
          ) : null}
        </AppDialogFooter>
      ) : null}
    </AppDialog>
  );
}

function StepIcon({ state }: { state: RowState }) {
  if (state === "done") {
    return (
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground">
        <CheckIcon className="size-3.5" aria-hidden />
      </span>
    );
  }
  if (state === "active") {
    return <LoaderCircleIcon className="size-6 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />;
  }
  return <CircleIcon className="size-6 shrink-0 text-muted-foreground" aria-hidden />;
}
