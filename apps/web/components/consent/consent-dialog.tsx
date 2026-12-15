"use client";

import { ShieldCheckIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { listenForConsent } from "./request-consent";
import { acceptConsent } from "@/app/(app)/consent-actions";
import { logout } from "@/app/(auth)/actions";
import {
  AppDialog, AppDialogBody,
  AlertDialogDescription,
  AppDialogFooter,
  AppDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/app-dialog";
import { Button } from "@/components/ui/button";

/**
 * One-time consent prompt for signed-in users who haven't accepted the current
 * Privacy Policy and Terms (accounts created before consent existed, or after
 * the notice changes). It can't be dismissed: agree, or log out. AI features
 * also refuse server-side without consent (reserve_usage -> consent_required).
 */
export function ConsentDialog({ needed }: { needed: boolean }) {
  const [open, setOpen] = useState(needed);
  useEffect(() => listenForConsent(() => setOpen(true)), []);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function agree() {
    setError(null);
    startTransition(async () => {
      const result = await acceptConsent();
      if (result.ok) setOpen(false);
      else setError(result.error);
    });
  }

  return (
    // onOpenChange ignored on purpose: Escape or a click outside must not skip consent.
    <AppDialog alert required open={open} onOpenChange={() => {}}>
      <AppDialogHeader>
        <ShieldCheckIcon className="size-8 text-primary" aria-hidden />
        <AlertDialogTitle>Your privacy, in short</AlertDialogTitle>
      </AppDialogHeader>
      <AppDialogBody>
        <AlertDialogDescription className="text-left">
          We store your resume details to build and export your resumes. When you use an AI feature, the text you choose is
          sent to our AI provider to produce suggestions. We never sell your data. Please read and accept our{" "}
          <Link href="/privacy" target="_blank" className="font-medium text-primary underline underline-offset-4">
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/terms" target="_blank" className="font-medium text-primary underline underline-offset-4">
            Terms
          </Link>{" "}
          to continue.
        </AlertDialogDescription>

        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </AppDialogBody>
      <AppDialogFooter>
        <Button variant="outline" disabled={isPending} onClick={() => startTransition(() => logout())}>
          Log out
        </Button>
        <Button disabled={isPending} onClick={agree}>
          {isPending ? "Saving…" : "I agree"}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
