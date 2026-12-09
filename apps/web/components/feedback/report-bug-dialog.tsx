"use client";

import { BugIcon } from "lucide-react";
import { FEEDBACK_MESSAGE_MAX, FeedbackSchema, feedbackPagePath } from "@jobtechuko/shared";
import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { submitFeedback } from "@/app/(app)/feedback-actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

/** The message's own error, or null (same checks as the server and the database). */
function messageError(message: string): string | null {
  const parsed = FeedbackSchema.shape.message.safeParse(message);
  return parsed.success ? null : (parsed.error.issues[0]?.message ?? "Please check your message.");
}

/**
 * "Report a bug": a short message plus the page's path (no #fragment, no
 * origin). Controlled, so the desktop side tab and the phone "More" menu can
 * both open it.
 */
export function ReportBugDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const id = useId();
  const fieldId = `${id}-message`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;

  function send(event: React.FormEvent) {
    event.preventDefault();
    const problem = messageError(message);
    if (problem) {
      setError(problem);
      document.getElementById(fieldId)?.focus();
      return;
    }
    startTransition(async () => {
      const result = await submitFeedback({
        message,
        pagePath: feedbackPagePath(window.location.pathname, window.location.search),
      });
      if (!result.ok) {
        setError(result.fieldError ?? null);
        if (!result.fieldError) toast.error(result.error);
        return;
      }
      toast.success("Thanks! Your report was sent.");
      setMessage("");
      setError(null);
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={send} className="grid gap-4" noValidate>
          <DialogHeader>
            <DialogTitle className="text-lg font-bold">Report a bug</DialogTitle>
            <DialogDescription>Tell us what went wrong. We read every report.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor={fieldId}>What happened?</Label>
            <Textarea
              id={fieldId}
              value={message}
              maxLength={FEEDBACK_MESSAGE_MAX}
              rows={5}
              className="max-h-64"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : hintId}
              onChange={(e) => {
                setMessage(e.target.value);
                // Re-check as you type only while an error is shown.
                if (error) setError(messageError(e.target.value));
              }}
            />
            {error ? (
              <p id={errorId} className="text-sm font-medium text-destructive">
                {error}
              </p>
            ) : (
              <p id={hintId} className="text-sm text-muted-foreground">
                We&apos;ll include this page&apos;s address. Don&apos;t include passwords.
              </p>
            )}
          </div>
          <DialogFooter>
            <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>Cancel</DialogClose>
            <Button type="submit" disabled={pending}>
              {pending ? "Sending…" : "Send report"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Desktop: a vertical tab on the right edge of the workspace (md and up). */
export function ReportBugTab({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed top-1/2 right-0 z-20 hidden min-h-28 w-11 -translate-y-1/2 cursor-pointer flex-col items-center justify-center gap-2 rounded-l-lg border border-r-0 bg-card py-3 text-sm font-medium text-muted-foreground shadow-sm transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none md:flex"
    >
      <BugIcon className="size-4" aria-hidden />
      <span className="[writing-mode:vertical-rl] rotate-180">Report a bug</span>
    </button>
  );
}
