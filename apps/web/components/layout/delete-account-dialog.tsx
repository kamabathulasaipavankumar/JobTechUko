"use client";

import { PRODUCT_NAME } from "@jobtechuko/shared";
import { useState, useTransition } from "react";
import { deleteAccount } from "@/app/(app)/delete-account";
import { Field } from "@/components/forms/field";
import {
  AppDialog, AppDialogBody, AlertDialogCancel, AlertDialogDescription,
  AppDialogFooter, AppDialogHeader, AlertDialogTitle,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";

export function DeleteAccountDialog({ userId, email, showGoogle, close }: {
  showGoogle: boolean;
  userId: string;
  email: string | null;
  close: () => void;
}) {
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const matches = confirmation === "delete my account";

  return (
    <AppDialog
      alert
      busy={pending}
      open
      onOpenChange={(open) => {
        if (!open && !pending) close();
      }}
    >
      <form
        className="contents"
        onSubmit={(event) => {
          event.preventDefault();
          if (!matches || pending) return;
          setError("");
          start(async () => {
            const result = await deleteAccount(userId, confirmation);
            setError(result.error);
          });
        }}
      >
        <AppDialogHeader>
          <AlertDialogTitle>Delete account?</AlertDialogTitle>
        </AppDialogHeader>
        <AppDialogBody>
          <AlertDialogDescription className="break-words">
            This permanently deletes {email || "your account"}, your profile, all resumes and tailored copies, saved jobs,
            analyses, usage records and feedback. You cannot undo this.
            {showGoogle && (
              <span className="mt-3 block">
                This deletes your {PRODUCT_NAME} account and its data however you sign in, with email or Google.
                Your Google account is not affected.
              </span>
            )}
          </AlertDialogDescription>

          <Field
            name="confirmation"
            label="Type delete my account to confirm"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            disabled={pending}
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </AppDialogBody>
        <AppDialogFooter>
          <AlertDialogCancel type="button" disabled={pending}>
            Cancel
          </AlertDialogCancel>
          <Button type="submit" variant="destructive" disabled={!matches || pending}>
            {pending ? "Deleting…" : "Delete account"}
          </Button>
        </AppDialogFooter>
      </form>
    </AppDialog>
  );
}
