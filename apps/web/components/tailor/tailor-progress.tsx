import { useRef, type RefObject } from "react";
import {
  AppDialog,
  AppDialogBody,
  AppDialogFooter,
  AppDialogHeader,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/app-dialog";
import { ErrorNote } from "./tailor-action";
import type { AnalysisStep } from "@jobtechuko/shared";
import { CheckIcon, CircleIcon, LoaderCircleIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { RequestRun } from "./use-tailor-request";

type Row = { label: string; done: readonly AnalysisStep[]; active: readonly AnalysisStep[] };

/** Progress follows the stream. Only explicit cancellation and dismissal restore the opener.
 * Success moves focus to the new results in BaseTailoring. */
export function TailorProgress({
  title,
  run,
  rows,
  hint,
  canCancel,
  onCancel,
  onRetry,
  onClose,
  opener,
}: {
  title: string;
  run: RequestRun;
  rows: readonly Row[];
  hint: string;
  canCancel: boolean;
  onCancel: () => void;
  onRetry: () => void;
  onClose: () => void;
  opener: RefObject<HTMLButtonElement | null>;
}) {
  const restore = useRef(false);
  if (run.phase === "idle") return null;
  const dismiss = () => {
    restore.current = true;
    if (run.phase === "error") onClose();
    else if (canCancel) onCancel();
  };
  return (
    <AppDialog
      open
      busy={run.phase === "running"}
      disablePointerDismissal
      onOpenChange={(open) => !open && dismiss()}
      finalFocus={() => {
        const target = restore.current && opener.current;
        restore.current = false;
        return target || false;
      }}
    >
      <AppDialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </AppDialogHeader>
      <AppDialogBody>
        {run.phase === "error" ? (
          <ErrorNote message={run.error} />
        ) : (
          <div role="status" aria-live="polite" className="flex flex-col gap-3">
            <ul className="flex flex-col gap-2">
              {rows.map((row) => {
                const state = row.done.includes(run.reached)
                  ? "done"
                  : row.active.includes(run.reached)
                    ? "active"
                    : "pending";
                return (
                  <li key={row.label} className="flex items-center gap-3 text-sm">
                    {state === "done" ? (
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-success text-success-foreground">
                        <CheckIcon className="size-3.5" aria-hidden />
                      </span>
                    ) : state === "active" ? (
                      <LoaderCircleIcon
                        className="size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none"
                        aria-hidden
                      />
                    ) : (
                      <CircleIcon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
                    )}
                    <span className={state === "pending" ? "text-muted-foreground" : "font-medium"}>
                      {row.label}
                      <span className="sr-only">
                        {state === "done" ? " (done)" : state === "active" ? " (in progress)" : ""}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ul>
            <DialogDescription>
              {run.reached !== "started" ? "The AI has answered, so this run counts. Almost done." : hint}
            </DialogDescription>
          </div>
        )}
      </AppDialogBody>
      {run.phase === "error" ? (
        <AppDialogFooter>
          <Button variant="outline" onClick={dismiss}>
            Close
          </Button>
          <Button onClick={onRetry}>Try again</Button>
        </AppDialogFooter>
      ) : canCancel || run.cancelling ? (
        <AppDialogFooter>
          <Button variant="outline" disabled={run.cancelling} onClick={dismiss}>
            {run.cancelling ? "Cancelling…" : "Cancel"}
          </Button>
        </AppDialogFooter>
      ) : null}
    </AppDialog>
  );
}
