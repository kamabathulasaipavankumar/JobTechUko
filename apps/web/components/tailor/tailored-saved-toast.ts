import { toast } from "sonner";
import { openApplicationDrafts } from "@/lib/application-email/open-drafts";

export const TAILORED_SAVED = "Tailored resume saved. Your base resume is unchanged.";
export const NEXT_EMAIL = "Next: draft an application email";

/**
 * The toast after "Save tailored resume", with the next step as its action.
 * The action asks the open editor first (openApplicationDrafts).
 */
export function showTailoredSaved(copyId: string, navigate: (href: string) => void) {
  toast.success(TAILORED_SAVED, {
    duration: 15_000,
    action: { label: NEXT_EMAIL, onClick: () => openApplicationDrafts(copyId, navigate) },
  });
}
