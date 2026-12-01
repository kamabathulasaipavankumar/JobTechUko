"use client";

import { CopyIcon, EllipsisVerticalIcon, PencilIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { Field } from "@/components/auth/field";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { deleteResume, duplicateResume, renameResume, type ResumeActionResult } from "./actions";

type Props = { id: string; title: string; updatedLabel: string };

export function ResumeCard({ id, title, updatedLabel }: Props) {
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run(action: () => Promise<ResumeActionResult>, onDone?: () => void) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) onDone?.();
      else setError(result.error ?? "Something went wrong. Please try again.");
    });
  }

  return (
    <Card aria-busy={isPending || undefined} className={isPending ? "opacity-60" : undefined}>
      <CardHeader>
        <CardTitle className="min-w-0">
          <Link
            href={`/resume/${id}`}
            className="block truncate hover:underline focus-visible:underline"
            title={title}
          >
            {title}
          </Link>
        </CardTitle>
        <CardDescription>Updated {updatedLabel}</CardDescription>
        <CardAction>
          <DropdownMenu>
            <DropdownMenuTrigger
              disabled={isPending}
              render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${title}`} />}
            >
              <EllipsisVerticalIcon aria-hidden />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => setRenameOpen(true)}>
                <PencilIcon aria-hidden />
                Rename
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => run(() => duplicateResume(id))}>
                <CopyIcon aria-hidden />
                Duplicate
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onClick={() => setDeleteOpen(true)}>
                <Trash2Icon aria-hidden />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </CardAction>
        {error ? (
          <p role="alert" className="col-span-full text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </CardHeader>

      <RenameDialog id={id} title={title} open={renameOpen} onOpenChange={setRenameOpen} />

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete &ldquo;{title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently deletes the resume. This can&apos;t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={() => run(() => deleteResume(id), () => setDeleteOpen(false))}
            >
              {isPending ? "Deleting…" : "Delete"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function RenameDialog({
  id,
  title,
  open,
  onOpenChange,
}: {
  id: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename resume</DialogTitle>
          <DialogDescription>Give it a name you&apos;ll recognise, e.g. the role or company.</DialogDescription>
        </DialogHeader>
        {/* Remount per open so the form state and input reset each time. */}
        {open ? <RenameForm id={id} title={title} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function RenameForm({ id, title, onDone }: { id: string; title: string; onDone: () => void }) {
  const [state, action, pending] = useActionState<ResumeActionResult | null, FormData>(
    renameResume,
    null,
  );

  useEffect(() => {
    if (state?.ok) onDone();
  }, [state, onDone]);

  const failed = state && !state.ok ? state : null;

  return (
    <form action={action} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={id} />
      <Field
        name="title"
        label="Title"
        defaultValue={title}
        maxLength={200}
        required
        autoFocus
        errors={failed?.fieldErrors?.title}
      />
      {failed?.error ? (
        <p role="alert" className="text-sm text-destructive">
          {failed.error}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </DialogFooter>
    </form>
  );
}
