import { useSyncExternalStore } from "react";

const subscribe = () => () => {};

/**
 * False in the server HTML and while React hydrates it, true from the first
 * client render after that. Controls that only work with JavaScript (menus,
 * buttons that call a Server Action through a transition) render disabled
 * until then: these pages are partially prerendered, so a button can be
 * visible before it works, and a click in that window is silently lost.
 * Disabled, it says "not ready yet", and Playwright's click waits for it.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribe, () => true, () => false);
}
