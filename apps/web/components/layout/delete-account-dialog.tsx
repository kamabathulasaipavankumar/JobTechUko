"use client";

import { useState, useTransition } from "react";
import { deleteAccount } from "@/app/(app)/delete-account";
import { Field } from "@/components/forms/field";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export function DeleteAccountDialog({ userId, email, close }: {
  userId: string;
  email: string | null;
  close: () => void;
}) {
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const matches = confirmation === "delete my account";

  return (
    <AlertDialog open onOpenChange={(open) => { if (!open && !pending) close(); }}>
      <AlertDialogContent className="max-h-[90dvh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete account?</AlertDialogTitle>
          <AlertDialogDescription className="break-words">
            This permanently deletes {email || "your account"}, your profile, all resumes and
            tailored copies, saved jobs, analyses, usage records and feedback. You cannot undo this.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <form className="flex flex-col gap-4" onSubmit={(event) => {
          event.preventDefault();
          if (!matches || pending) return;
          setError("");
          start(async () => {
            const result = await deleteAccount(userId, confirmation);
            setError(result.error);
          });
        }}>
          <Field name="confirmation" label="Type delete my account to confirm" autoComplete="off"
            autoCapitalize="none" spellCheck={false} disabled={pending}
            value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel type="button" disabled={pending}>Cancel</AlertDialogCancel>
            <Button type="submit" variant="destructive" disabled={!matches || pending}>
              {pending ? "Deleting…" : "Delete account"}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
