"use client";

import { ATS_BAND_LABEL, atsBand } from "@jobtechuko/shared";
import { CopyIcon, DownloadIcon, EllipsisVerticalIcon, FileTextIcon, PencilIcon, Trash2Icon } from "lucide-react";
import Link from "next/link";
import { useActionState, useEffect, useState, useTransition } from "react";
import { toast } from "sonner";
import { Field } from "@/components/forms/field";
import { HoverLift } from "@/components/motion/hover-card";
import { downloadResumePdf } from "@/components/resume/download-pdf";
import { cn } from "@/lib/utils";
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

type Props = {
  id: string;
  title: string;
  updatedLabel: string;
  /** Rule-based ATS score saved with the resume (null until it's saved once after Step 2.3). */
  atsScore?: number | null;
};

export function ResumeCard({ id, title, updatedLabel, atsScore = null }: Props) {
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run(
    action: () => Promise<ResumeActionResult>,
    { success, onDone }: { success: string; onDone?: () => void },
  ) {
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        onDone?.();
        toast.success(success);
      } else {
        const message = result.error ?? "Something went wrong. Please try again.";
        setError(message);
        toast.error(message);
      }
    });
  }

  function downloadPdf() {
    setError(null);
    toast.promise(downloadResumePdf(id), {
      loading: "Preparing your PDF…",
      // The editor warns before downloading; here the card has no resume data, so warn after.
      success: ({ placeholders }) =>
        placeholders > 0
          ? `PDF downloaded, but it still has ${placeholders === 1 ? "a blank" : `${placeholders} blanks`} like [X]. Open the resume to fill ${placeholders === 1 ? "it" : "them"} in.`
          : "PDF downloaded",
      error: (e: unknown) => {
        const message = e instanceof Error ? e.message : "Couldn't download the PDF. Please try again.";
        setError(message);
        return message;
      },
    });
  }

  return (
    <HoverLift className="h-full">
      <Card
        aria-busy={isPending || undefined}
        className={cn(
          "h-full transition-[box-shadow,opacity] duration-150 hover:shadow-md",
          isPending && "opacity-60",
        )}
      >
        <CardHeader className="gap-y-2">
          <CardTitle className="flex min-w-0 items-center gap-3">
            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground">
              <FileTextIcon className="size-5" aria-hidden />
            </span>
            <Link
              href={`/resume/${id}`}
              className="min-w-0 truncate rounded-sm hover:text-primary hover:underline underline-offset-4"
              title={title}
            >
              {title}
            </Link>
          </CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1 pl-13">
            <span>Updated {updatedLabel}</span>
            {atsScore !== null ? (
              <span
                className="inline-flex items-center rounded-full bg-muted px-2 py-0.5 text-xs font-semibold text-foreground tabular-nums"
                aria-label={`ATS score ${atsScore} out of 100, ${ATS_BAND_LABEL[atsBand(atsScore)]}`}
              >
                <span aria-hidden>
                  ATS {atsScore} · {ATS_BAND_LABEL[atsBand(atsScore)]}
                </span>
              </span>
            ) : null}
          </CardDescription>
          <CardAction>
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={isPending}
                render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${title}`} data-tour="resume-menu" />}
              >
                <EllipsisVerticalIcon aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={downloadPdf}>
                  <DownloadIcon aria-hidden />
                  Download PDF
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => setRenameOpen(true)}>
                  <PencilIcon aria-hidden />
                  Rename
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => run(() => duplicateResume(id), { success: "Resume duplicated" })}
                >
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
                onClick={() =>
                  run(() => deleteResume(id), {
                    success: "Resume deleted",
                    onDone: () => setDeleteOpen(false),
                  })
                }
              >
                {isPending ? "Deleting…" : "Delete"}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </Card>
    </HoverLift>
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
    if (state?.ok) {
      toast.success("Resume renamed");
      onDone();
    }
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
