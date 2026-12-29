import { APPLICATION_DRAFTS_ID, applicationDraftsHref } from "@/lib/editor-href";

/**
 * "Next: draft an application email" (the tailored-save toast). The toast
 * outlives the page that made it, so the click usually lands while the new
 * copy's editor is already open on Edit: navigating to the same page with
 * `?view=tailoring` doesn't reach the editor (its view is client state, kept
 * in the URL with history.replaceState). So the action asks the open editor
 * first, with a cancelable event; the editor for that copy handles it
 * (switches to Tailoring, focuses the card) and cancels it. Anywhere else, it
 * navigates. Plain module: runs only in the browser, at click time.
 */
export const OPEN_DRAFTS_EVENT = "jobtechuko:open-application-drafts";
export type OpenDraftsDetail = { id: string };

export function openApplicationDrafts(copyId: string, navigate: (href: string) => void, target: EventTarget = window): void {
  const event = new CustomEvent<OpenDraftsDetail>(OPEN_DRAFTS_EVENT, { detail: { id: copyId }, cancelable: true });
  const handled = !target.dispatchEvent(event);
  if (handled) return;
  // Next can commit the URL before the streamed editor mounts. Don't race
  // that navigation with a second push. Leave the intent for the editor.
  if (window.location.pathname === `/resume/${copyId}`) {
    const url = new URL(window.location.href);
    url.searchParams.set("view", "tailoring");
    url.hash = APPLICATION_DRAFTS_ID;
    window.history.replaceState(null, "", url);
    return;
  }
  navigate(applicationDraftsHref(copyId));
}

/** Brings the Application drafts card into view and focuses its heading. False when it isn't rendered. */
export function focusApplicationDrafts(root: ParentNode = document): boolean {
  const heading = root.querySelector<HTMLElement>(`#${APPLICATION_DRAFTS_ID} h2`);
  if (!heading) return false;
  const toggle = heading.closest("section")?.querySelector<HTMLButtonElement>("button[aria-expanded=false][aria-controls]");
  toggle?.click();
  heading.scrollIntoView?.({ block: "start" });
  heading.focus({ preventScroll: true });
  return document.activeElement === heading;
}
