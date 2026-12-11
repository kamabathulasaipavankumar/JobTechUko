/**
 * Focus that waits for the DOM: after "Check my match" the Job match heading
 * must get focus, but only once React has committed the match (the heading
 * mounts, the job description folds away in the same commit). A frame queued
 * right after the request resolved could run before that commit and find no
 * heading (CI: the heading never got focus). So the target is kept as pending
 * state and settled in a layout effect after every commit: focused once its
 * element is connected, kept pending until then. Pure, so it's unit tested.
 */
export type Focusable = { focus: (options?: FocusOptions) => void; isConnected: boolean };

/** Focuses the pending target if its element is in the document; returns what is still pending. */
export function settlePendingFocus<T extends string>(pending: T | null, find: (target: T) => Focusable | null): T | null {
  if (pending === null) return null;
  const element = find(pending);
  if (!element || !element.isConnected) return pending;
  element.focus();
  return null;
}
