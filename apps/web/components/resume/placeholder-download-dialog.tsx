"use client";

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

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** How many "[X]"-style blanks are left, and the first one's text. */
  count: number;
  token: string | null;
  /** "Fill it in" (editor: jumps to the blank) or "Open to fill" (dashboard: opens the editor there). */
  fillLabel: string;
  onFill: () => void;
  onDownloadAnyway: () => void;
};

/**
 * Asked BEFORE a PDF download when the resume still has placeholders, in the
 * editor and on the dashboard: they'd be printed exactly as they are. Filling
 * them in is the primary action; "Download anyway" is the escape.
 */
export function PlaceholderDownloadDialog({ open, onOpenChange, count, token, fillLabel, onFill, onDownloadAnyway }: Props) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Your resume still contains {token ?? "[X]"}. Fill it in first?</AlertDialogTitle>
          <AlertDialogDescription>
            {count === 1
              ? "This blank would appear in your PDF exactly like that."
              : `${count} blanks would appear in your PDF exactly like that.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onDownloadAnyway}>Download anyway</AlertDialogCancel>
          <Button
            onClick={() => {
              onOpenChange(false);
              onFill();
            }}
          >
            {fillLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
