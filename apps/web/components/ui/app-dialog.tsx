"use client";

import { XIcon } from "lucide-react";
import { useRef, type ComponentProps, type ReactNode } from "react";
import { cn } from "cn";
import { AlertDialog, AlertDialogContent } from "./alert-dialog";
import { Button } from "./button";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "./dialog";

export { DialogClose, DialogDescription, DialogTitle } from "./dialog";
export { AlertDialogAction, AlertDialogCancel, AlertDialogDescription, AlertDialogTitle } from "./alert-dialog";

// Stable outer dimensions even when validation, drafts or a progress step change the body.
const sizes = {
  sm: "h-80 sm:h-64 sm:max-w-sm",
  md: "h-[29rem] sm:h-[26rem] sm:max-w-md",
  lg: "h-[35rem] sm:h-[33rem] sm:max-w-xl",
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
  size?: keyof typeof sizes;
  alert?: boolean;
  busy?: boolean;
  /** Mandatory consent has its own explicit agree/log-out actions. */
  required?: boolean;
  spotlight?: boolean;
  disablePointerDismissal?: boolean;
  focusField?: boolean;
  initialFocus?: ComponentProps<typeof DialogContent>["initialFocus"];
  finalFocus?: ComponentProps<typeof DialogContent>["finalFocus"];
  "data-analyzing-dialog"?: boolean;
};

/** Base UI owns modal focus trapping, Escape and restoration to the previous focus target. */
export function AppDialog({
  open,
  onOpenChange,
  children,
  size = "md",
  alert,
  busy,
  required,
  spotlight,
  disablePointerDismissal,
  focusField,
  initialFocus,
  finalFocus,
  ...attributes
}: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const locked = busy || required;
  const change = (next: boolean) => {
    if (next || !locked) onOpenChange(next);
  };
  const className = cn(
    "flex max-h-[85dvh] w-[calc(100%-2rem)] min-w-0 flex-col overflow-hidden text-sm [overflow-wrap:anywhere]",
    sizes[size],
  );
  const content = (
    <>
      {children}
      {!locked && (
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Close dialog"
          className="absolute top-1 right-1 size-11"
          onClick={() => change(false)}
        >
          <XIcon aria-hidden />
        </Button>
      )}
    </>
  );
  // Scope the lookup to this popup, including when confirmations are nested.
  const focusOnOpen = () => {
    const panel = ref.current;
    // Avoid opening the virtual keyboard before the student chooses a field.
    const field = focusField && !window.matchMedia("(pointer: coarse)").matches && panel?.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not([disabled]), textarea:not([disabled])',
    );
    return field || panel?.querySelector<HTMLElement>(
      '[data-slot="dialog-title"], [data-slot="alert-dialog-title"]',
    ) || true;
  };
  const popup = {
    ...attributes, ref, className, initialFocus: initialFocus ?? focusOnOpen, finalFocus, "data-app-dialog": size,
  };
  if (alert) {
    return (
      <AlertDialog open={open} onOpenChange={change}>
        <AlertDialogContent {...popup} data-size="app">
          {content}
        </AlertDialogContent>
      </AlertDialog>
    );
  }
  return (
    <Dialog open={open} onOpenChange={change} disablePointerDismissal={disablePointerDismissal || locked}>
      <DialogContent
        {...popup}
        overlayClassName={spotlight ? "bg-transparent supports-backdrop-filter:backdrop-blur-none" : undefined}
        showCloseButton={false}
      >
        {content}
      </DialogContent>
    </Dialog>
  );
}

export function AppDialogHeader({ className, ...props }: ComponentProps<"div">) {
  return <DialogHeader className={cn("shrink-0 min-h-6 pr-9", className)} {...props} />;
}

// A resize (including the phone keyboard) can partially hide an already
// focused control. Scroll only this body, never the page behind the modal.
function keepFocusVisible(body: HTMLDivElement | null) {
  if (!body) return;
  const reveal = () => {
    const active = document.activeElement;
    if (!active || !body.contains(active)) return;
    const field = active.getBoundingClientRect();
    const bounds = body.getBoundingClientRect();
    if (field.height + 8 > bounds.height) return;
    if (field.bottom > bounds.bottom - 4) body.scrollTop += field.bottom - bounds.bottom + 4;
    else if (field.top < bounds.top + 4) body.scrollTop += field.top - bounds.top - 4;
  };
  const observer = new ResizeObserver(reveal);
  observer.observe(body);
  body.addEventListener("focusin", reveal);
  return () => {
    observer.disconnect();
    body.removeEventListener("focusin", reveal);
  };
}

export function AppDialogBody({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      ref={keepFocusVisible}
      data-dialog-body=""
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] [&>*]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

export function AppDialogFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <DialogFooter
      className={cn(
        "shrink-0 [&_button]:h-auto [&_button]:min-h-11 [&_button]:min-w-0 [&_button]:whitespace-normal",
        className,
      )}
      {...props}
    />
  );
}
