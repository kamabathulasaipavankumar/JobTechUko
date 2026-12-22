"use client";

import {
  pruneImportDisplay,
  SectionKeySchema,
  applyResumeEdits,
  emptyHistory,
  recordChange,
  redoStep,
  undoStep,
  type History,
  type Resume,
  type ResumeEdit,
} from "@jobtechuko/shared";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createSectionRegistry } from "./section-registry";
import { getEditorSection, type EditorSectionKey } from "./sections";

/** Every editable part of the document that has a form ("personal" + every section). */
const FORM_KEYS: readonly EditorSectionKey[] = ["personal", ...SectionKeySchema.options];

/**
 * After the editor resets forms (undo, redo, applied edits), each form reports
 * its new values back through `update`. Those echoes must not become new
 * history steps (they would wipe redo), so recording pauses briefly, but only
 * for those forms' own reports. A labelled change (template, style, section
 * order, …) or another form is always recorded: a template change made within
 * the window used to be lost from history, so the next Undo went back past it
 * and dropped the summary typed before it (e2e workspace.spec flake).
 */
const ECHO_MS = 400;

/** What applyEdits returns. */
export type ApplyOutcome =
  | { ok: true }
  | { ok: false; kind: "blocked"; sections: string[] }
  | { ok: false; kind: "failed"; message: string };

export type UpdateOptions = {
  /** For undo announcements ("Undid: template change"). */
  label?: string;
  /** Changes with the same group within a second are one undo step (typing). */
  group?: string;
  /** false: change the document without an undo step (restores). */
  record?: boolean;
};

/**
 * The editor's document: the whole Resume, the per-section invalid set, the
 * section registry (B1), autosave scheduling and undo/redo history.
 *
 * Every change goes through `update`; a change from outside the forms goes
 * through `applyEdits` (proposals) or `undo`/`redo` (snapshots). Both reset
 * the affected forms, so the forms always show the document.
 */
export function useEditorDocument({
  initialData,
  schedule,
}: {
  initialData: Resume;
  /** Autosave: called with the new document after every change. */
  schedule: (doc: Resume) => void;
}) {
  const [doc, setDoc] = useState<Resume>(initialData);
  const docRef = useRef<Resume>(initialData);
  const [invalid, setInvalid] = useState<ReadonlySet<EditorSectionKey>>(new Set());
  const invalidRef = useRef(invalid);
  useEffect(() => {
    invalidRef.current = invalid;
  }, [invalid]);
  // Document -> form path (B1): section forms register read/reset/reveal handles here.
  const registry = useMemo(() => createSectionRegistry(), []);

  const historyRef = useRef<History<Resume>>(emptyHistory());
  const [historyState, setHistoryState] = useState({ canUndo: false, canRedo: false });
  const echo = useRef<{ until: number; keys: ReadonlySet<EditorSectionKey> }>({ until: 0, keys: new Set() });
  const setHistory = useCallback((next: History<Resume>) => {
    historyRef.current = next;
    setHistoryState({ canUndo: next.past.length > 0, canRedo: next.future.length > 0 });
  }, []);

  // Reset notifications are silent, but the next real input ends suppression
  // for just this form, even if it arrives in the same 400 ms window.
  const userInput = useCallback((key: EditorSectionKey) => {
    if (!echo.current.keys.has(key)) return;
    const keys = new Set(echo.current.keys);
    keys.delete(key);
    echo.current = { ...echo.current, keys };
  }, []);

  // Scope the synchronous form subscription to one inline bullet session.
  const bulletGroup = useRef<string | null>(null);
  const bulletAction = useCallback((group: string, write: () => boolean) => {
    bulletGroup.current = group;
    try { return write(); } finally { bulletGroup.current = null; }
  }, []);

  const update = useCallback(
    (patch: Partial<Resume>, options: UpdateOptions = {}) => {
      const current = docRef.current;
      const next = pruneImportDisplay({ ...current, ...patch });
      // Skip no-op updates (re-validation, normalizers that changed nothing).
      if (JSON.stringify(next) === JSON.stringify(current)) return;
      const keys = Object.keys(patch);
      const typingIn = keys.length === 1 && FORM_KEYS.includes(keys[0] as EditorSectionKey) ? (keys[0] as EditorSectionKey) : null;
      const isEcho =
        !options.label && typingIn !== null && echo.current.keys.has(typingIn) && Date.now() < echo.current.until;
      const record = options.record ?? !isEcho;
      if (record) {
        // A move and the first keystroke after it must undo independently,
        // even when both arrive in the same section's typing burst.
        const before = typingIn && current[typingIn];
        const after = typingIn && next[typingIn];
        const reordered = Array.isArray(before) && Array.isArray(after) &&
          before.length === after.length && before.some((row, i) => row.id !== after[i]?.id);
        setHistory(
          recordChange(historyRef.current, current, {
            label: options.label ?? (typingIn ? `editing ${getEditorSection(typingIn).label}` : "change"),
            group: bulletGroup.current === "remove" ? undefined : bulletGroup.current ?? options.group ?? (options.label || reordered ? undefined : (typingIn ?? undefined)),
            at: bulletGroup.current && historyRef.current.last?.group === bulletGroup.current
              ? historyRef.current.last.at : Date.now(),
          }),
        );
      }
      docRef.current = next;
      setDoc(next);
      schedule(next);
    },
    [schedule, setHistory],
  );

  const setValidity = useCallback((key: EditorSectionKey, valid: boolean) => {
    setInvalid((prev) => {
      if (valid === !prev.has(key)) return prev;
      const next = new Set(prev);
      if (valid) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  /** Resets the given forms to the document's values and keeps focus where it was. */
  const resetForms = useCallback(
    (keys: readonly EditorSectionKey[], value: Resume) => {
      const activeId = document.activeElement instanceof HTMLElement ? document.activeElement.id : "";
      echo.current = { until: Date.now() + ECHO_MS, keys: new Set(keys) };
      for (const key of keys) {
        registry.get(key)?.reset(value[key as keyof Resume]);
        setValidity(key, true); // the value came from a valid document
      }
      if (activeId) {
        requestAnimationFrame(() => {
          const el = document.getElementById(activeId);
          if (el && el !== document.activeElement) el.focus({ preventScroll: true });
        });
      }
    },
    [registry, setValidity],
  );

  /**
   * Applies accepted change proposals (AI analysis now; tailoring and chat later).
   * B1/B8: the change goes through the editor and autosave, never the server.
   * 1. Refuse if a target section has unsaved invalid edits (say which).
   * 2. Flush each target form's latest values into the document, so keystrokes
   *    not yet merged can't be lost.
   * 3. Apply all-or-nothing (stale text, unknown targets and invalid results fail).
   * 4. Update the document (one undo step + autosave) and reset the affected forms.
   */
  const applyEdits = useCallback(
    (edits: ResumeEdit[], label = "suggestion applied"): ApplyOutcome => {
      if (edits.length === 0) return { ok: true };
      const keys = [...new Set(edits.map((e) => e.target.section as EditorSectionKey))];
      const blocked = keys.filter((k) => invalidRef.current.has(k));
      if (blocked.length) return { ok: false, kind: "blocked", sections: blocked.map((k) => getEditorSection(k).label) };

      let base = docRef.current;
      for (const key of keys) {
        const latest = registry.get(key)?.read();
        if (latest && !latest.valid) return { ok: false, kind: "blocked", sections: [getEditorSection(key).label] };
        if (latest?.valid) base = { ...base, [key]: latest.value } as Resume;
      }

      const result = applyResumeEdits(base, edits);
      if (!result.ok) {
        const stale = result.failures.some((f) => f.reason === "stale" || f.reason === "not_found");
        return {
          ok: false,
          kind: "failed",
          message: stale ? "This part changed since the suggestion, so it wasn't applied." : "This change couldn't be applied.",
        };
      }

      update(Object.fromEntries(keys.map((k) => [k, result.resume[k as keyof Resume]])) as Partial<Resume>, { label });
      resetForms(keys, result.resume);
      return { ok: true };
    },
    [registry, resetForms, update],
  );

  /** Replaces the whole document with a snapshot (undo/redo): forms reset, autosave runs. */
  const restore = useCallback(
    (snapshot: Resume) => {
      const current = docRef.current;
      const changed = FORM_KEYS.filter(
        (k) => JSON.stringify(current[k as keyof Resume]) !== JSON.stringify(snapshot[k as keyof Resume]),
      );
      // Sections with unsaved invalid edits are replaced too: that's what undo means.
      const toReset = [...new Set([...changed, ...FORM_KEYS.filter((k) => invalidRef.current.has(k))])];
      update(snapshot, { record: false });
      resetForms(toReset, snapshot);
    },
    [resetForms, update],
  );

  /** Undo/redo. Returns the label of the step, for the live announcement. */
  const undo = useCallback((): string | null => {
    const step = undoStep(historyRef.current, docRef.current);
    if (!step) return null;
    setHistory(step.history);
    restore(step.value);
    return step.label;
  }, [restore, setHistory]);

  const redo = useCallback((): string | null => {
    const step = redoStep(historyRef.current, docRef.current);
    if (!step) return null;
    setHistory(step.history);
    restore(step.value);
    return step.label;
  }, [restore, setHistory]);

  return {
    doc,
    docRef,
    invalid,
    registry,
    userInput,
    bulletAction,
    update,
    setValidity,
    applyEdits,
    undo,
    redo,
    canUndo: historyState.canUndo,
    canRedo: historyState.canRedo,
  };
}
