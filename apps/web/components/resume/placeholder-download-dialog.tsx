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
import { useRef } from "react";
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
  // "Fill it in" / "Open to fill" moves focus to the blank's field (in the editor, or
  // on the editor page it opens). The closing dialog must NOT then return focus to its
  // trigger: that ran after the jump and took focus off the field.
  const filling = useRef(false);
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent
        finalFocus={() => {
          const back = !filling.current;
          filling.current = false; // the next close (Esc, Download anyway) returns focus as usual
          return back;
        }}
      >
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
              filling.current = true;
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
