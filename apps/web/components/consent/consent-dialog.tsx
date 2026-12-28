"use client";

import { ShieldCheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import type { CurrentUser } from "@/lib/auth";
import { DeleteAccountDialog } from "@/components/layout/delete-account-dialog";
import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { listenForConsent } from "./request-consent";
import { acceptConsent } from "@/app/(app)/consent-actions";
import { clearTailoringSessionsExcept } from "@/components/tailor/session-cleanup";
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
 * the notice changes). It requires acceptance, logout or account deletion. AI features
 * also refuse server-side without consent (reserve_usage -> consent_required).
 */
export function ConsentDialog({ needed, user, showGoogle }: { needed: boolean; user: CurrentUser; showGoogle: boolean }) {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  useEffect(() => clearTailoringSessionsExcept(user.id), [user.id]);
  const [open, setOpen] = useState(needed);
  useEffect(() => listenForConsent(() => {
    setOpen(true);
    router.refresh();
  }), [router]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function agree() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await acceptConsent();
        if (!result.ok) setError(result.error);
        else if (!needed) setOpen(false); // the server gate otherwise unmounts us on refresh
      } catch {
        setError("Couldn’t save your choice. Check your connection and retry.");
      }
    });
  }

  if (deleting) {
    return <DeleteAccountDialog showGoogle={showGoogle} userId={user.id} email={user.email} close={() => setDeleting(false)} />;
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
          sent to our AI provider to produce suggestions. We never sell your data. Please read and accept both policies to continue.
          <span className="flex flex-wrap gap-x-4">
            <Link href="/privacy" target="_blank" className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
              Privacy Policy
            </Link>
            <Link href="/terms" target="_blank" className="inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
              Terms
            </Link>
          </span>
        </AlertDialogDescription>

        <Button variant="link" className="min-h-11 self-start px-0" disabled={isPending} onClick={() => setDeleting(true)}>
          Delete account
        </Button>
        {error ? (
          <p role="alert" className="text-sm font-medium text-destructive">
            {error}
          </p>
        ) : null}
      </AppDialogBody>
      <AppDialogFooter>
        <Button variant="outline" disabled={isPending} onClick={() => startTransition(() => { clearTailoringSessionsExcept(); return logout(); })}>
          Log out
        </Button>
        <Button disabled={isPending} onClick={agree}>
          {isPending ? "Saving…" : error ? "Retry" : "I agree"}
        </Button>
      </AppDialogFooter>
    </AppDialog>
  );
}

export function ProfileRetry() {
  const router = useRouter();
  return (
    <AppDialog alert required open onOpenChange={() => {}}>
      <AppDialogHeader>
        <AlertDialogTitle>We couldn’t load your profile</AlertDialogTitle>
      </AppDialogHeader>
      <AppDialogBody>
        <AlertDialogDescription>Check your connection and try again.</AlertDialogDescription>
      </AppDialogBody>
      <AppDialogFooter>
        <form action={logout} onSubmit={() => clearTailoringSessionsExcept()}><Button variant="outline" type="submit">Log out</Button></form>
        <Button onClick={() => router.refresh()}>Retry</Button>
      </AppDialogFooter>
    </AppDialog>
  );
}
