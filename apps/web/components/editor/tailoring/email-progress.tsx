"use client";

import { LoaderCircleIcon } from "lucide-react";
import type { RefObject } from "react";
import { Button } from "@/components/ui/button";
import { AppDialog, AppDialogBody, AppDialogFooter, AppDialogHeader, DialogDescription, DialogTitle } from "@/components/ui/app-dialog";
import { CANCEL_NOTE } from "./email-messages";

/**
 * "Draft with AI" in progress, in the shared AppDialog. The route answers
 * once (JSON, not a stream), so there are no fake steps: one honest line, the
 * usual time, and Cancel with what it does and doesn't undo. Esc cancels;
 * clicking outside does nothing. Focus goes back to the button that opened it.
 */
export function EmailProgress({
  title = "Drafting your email",
  open,
  cancelling,
  onCancel,
  opener,
}: {
  title?: string;
  open: boolean;
  cancelling: boolean;
  onCancel: () => void;
  opener: RefObject<HTMLButtonElement | null>;
}) {
  return (
    <AppDialog
      open={open}
      size="sm"
      disablePointerDismissal
      onOpenChange={(next) => !next && !cancelling && onCancel()}
      finalFocus={() => opener.current ?? true}
      data-email-progress=""
    >
      <AppDialogHeader>
        <DialogTitle>{title}</DialogTitle>
      </AppDialogHeader>
      <AppDialogBody>
        <div role="status" aria-live="polite" className="flex items-start gap-3">
          <LoaderCircleIcon className="mt-0.5 size-5 shrink-0 animate-spin text-primary motion-reduce:animate-none" aria-hidden />
          <p className="font-medium">
            {cancelling ? "Cancelling…" : "Writing it from your resume and the job. Every sentence is checked against your resume."}
          </p>
        </div>
        <DialogDescription>Usually 5–15 seconds. {CANCEL_NOTE}</DialogDescription>
      </AppDialogBody>
      <AppDialogFooter>
        <Button variant="outline" disabled={cancelling} onClick={onCancel}>
          {cancelling ? "Cancelling…" : "Cancel"}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
