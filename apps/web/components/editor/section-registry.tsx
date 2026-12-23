"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import type { EntryField } from "./inline-text";
import type { EditorSectionKey } from "./sections";

/**
 * The document -> form path (B1). Section forms keep their own react-hook-form
 * state and normally only push changes up (form -> document). When the editor
 * applies a change from elsewhere (an accepted AI proposal, Undo), it needs to:
 * 1. read the section's latest form values (keystrokes not yet merged),
 * 2. apply the change to the document,
 * 3. reset that form to the new value, so it shows the change at once and the
 *    next keystroke builds on it instead of overwriting it.
 * Each form registers a handle for that here.
 */
export type SectionFormHandle = {
  /** Current form values, cleaned and validated like autosave does. */
  raw?: () => unknown;
  /** Direct user input, routed through the mounted form's normal subscription. */
  writeEntry?: (target: EntryField, value: string | null) => boolean;
  writeText?: (field: "fullName" | "headline" | "summary", value: string) => void;
  read: () => { valid: true; value: unknown } | { valid: false };
  /** Replace the form's values (and clear its errors) with this section value. */
  reset: (value: unknown) => void;
  /** Open the card holding `itemId` (list sections) and focus a field in it. */
  reveal: (target: { itemId?: string; field?: string; index?: number }) => void;
};

export type SectionRegistry = {
  register: (key: EditorSectionKey, handle: SectionFormHandle) => () => void;
  get: (key: EditorSectionKey) => SectionFormHandle | undefined;
};

export function createSectionRegistry(): SectionRegistry {
  const handles = new Map<EditorSectionKey, SectionFormHandle>();
  return {
    register(key, handle) {
      handles.set(key, handle);
      return () => {
        if (handles.get(key) === handle) handles.delete(key);
      };
    },
    get: (key) => handles.get(key),
  };
}

const RegistryContext = createContext<SectionRegistry | null>(null);
export const SectionRegistryProvider = RegistryContext.Provider;

/**
 * Registers a section form's handle while it's mounted. The handle object can
 * change every render; the registry always calls the latest one.
 */
export function useRegisterSection(key: EditorSectionKey | null, handle: SectionFormHandle) {
  const registry = useContext(RegistryContext);
  const latest = useRef(handle);
  useEffect(() => {
    latest.current = handle;
  });
  useEffect(() => {
    if (!registry || !key) return;
    return registry.register(key, {
      raw: () => latest.current.raw?.(),
      writeEntry: (target, value) => latest.current.writeEntry?.(target, value) ?? false,
      writeText: (field, value) => latest.current.writeText?.(field, value),
      read: () => latest.current.read(),
      reset: (value) => latest.current.reset(value),
      reveal: (target) => latest.current.reveal(target),
    });
  }, [registry, key]);
}

/** Focus a field by its DOM id (field ids are `<section>-<path with dashes>`). */
export function focusFieldById(id: string): boolean {
  const el = document.getElementById(id);
  if (!el) return false;
  el.scrollIntoView({ block: "center", behavior: "auto" });
  el.focus({ preventScroll: true });
  return true;
}

/**
 * Focus the first input/select/textarea inside `root` whose id starts with
 * `idPrefix` (e.g. "projects-items-1-bullets-0", "basics-phone"), falling back
 * to the first field in `root`. Returns whether something got focus.
 */
export function focusWithin(root: HTMLElement | null, idPrefix: string, fallbackPrefix?: string): boolean {
  if (!root) return false;
  const fields = "input:not([type=hidden]), select, textarea";
  const match =
    root.querySelector<HTMLElement>(`input[id^="${idPrefix}"]:not([type=hidden]), select[id^="${idPrefix}"], textarea[id^="${idPrefix}"]`) ??
    (fallbackPrefix ? root.querySelector<HTMLElement>(`input[id^="${fallbackPrefix}"]:not([type=hidden]), select[id^="${fallbackPrefix}"], textarea[id^="${fallbackPrefix}"]`) : root.querySelector<HTMLElement>(fields));
  if (!match) return false;
  match.scrollIntoView({ block: "center", behavior: "auto" });
  match.focus({ preventScroll: true });
  return true;
}

/**
 * Import review only: the forms hold values that came from a parsed file, so
 * show every invalid field straight away (empty required fields highlighted)
 * and report each section's initial validity. In the editor this stays off:
 * there, fields never show errors before the user has touched them.
 */
const ValidateOnMountContext = createContext(false);
export const ValidateOnMountProvider = ValidateOnMountContext.Provider;

export function useValidateOnMount(trigger: () => Promise<boolean>, report: () => void) {
  const enabled = useContext(ValidateOnMountContext);
  const latest = useRef({ trigger, report });
  useEffect(() => {
    latest.current = { trigger, report };
  });
  useEffect(() => {
    if (!enabled) return;
    void latest.current.trigger();
    latest.current.report();
  }, [enabled]);
}
