import { toast } from "sonner";
import { openApplicationDrafts } from "@/lib/application-email/open-drafts";

export const TAILORED_SAVED = "Tailored resume saved. Your base resume is unchanged.";
export const NEXT_EMAIL = "Next: draft an application email";

/**
 * The toast after "Save tailored resume", with the next step as its action.
 * The action sits on its own row under the message (full width, 44px), so
 * the message keeps the toast's width and stays on one or two lines. The
 * `!` utilities beat sonner's own unlayered styles.
 */
export function showTailoredSaved(copyId: string, navigate: (href: string) => void) {
  toast.success(TAILORED_SAVED, {
    duration: 15_000,
    classNames: {
      toast: "flex-wrap!",
      content: "min-w-0 flex-1",
      actionButton: "mx-0! mt-1! h-11! basis-full! justify-center! rounded-md! text-sm! sm:h-9!",
    },
    action: { label: NEXT_EMAIL, onClick: () => openApplicationDrafts(copyId, navigate) },
  });
}
