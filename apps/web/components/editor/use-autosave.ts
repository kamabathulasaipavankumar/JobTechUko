"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type SaveResult = { ok: true; savedAt: string } | { ok: false; error: string };

export type AutosaveStatus =
  | { kind: "idle" }
  | { kind: "pending" }
  | { kind: "saving" }
  | { kind: "saved"; at: string }
  | { kind: "error"; message: string };

const NETWORK_ERROR = "Couldn't save. Check your connection and try again.";

/**
 * Debounced autosave. One save runs at a time; changes made during a save are
 * queued and saved right after, so the newest document always wins.
 * Pending changes are flushed when the tab is hidden or the editor unmounts,
 * and the browser warns before closing while anything is unsaved: pending, in
 * flight, or a failed save with no successful save since.
 */
export function useAutosave<T>(save: (doc: T) => Promise<SaveResult>, delayMs = 1500) {
  const [status, setStatus] = useState<AutosaveStatus>({ kind: "idle" });
  // The last save failed and none has succeeded since: the UI keeps "Not saved" visible
  // while the student keeps typing or retries (status alone goes back to pending/saving).
  const [failure, setFailure] = useState<string | null>(null);
  const pendingDoc = useRef<T | null>(null); // newest unsaved document
  const failedDoc = useRef<T | null>(null); // last document that failed (for Retry)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef(false);
  const saveRef = useRef(save);

  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  const clearTimer = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  // Latest `run`, for follow-up saves scheduled from inside a running save.
  const runRef = useRef<() => Promise<void>>(async () => {});

  const run = useCallback(async () => {
    clearTimer();
    if (inFlight.current) return; // the running save hands over to pendingDoc when it finishes
    const doc = pendingDoc.current;
    if (doc === null) return;

    pendingDoc.current = null;
    inFlight.current = true;
    setStatus({ kind: "saving" });

    let result: SaveResult;
    try {
      result = await saveRef.current(doc);
    } catch {
      result = { ok: false, error: NETWORK_ERROR };
    }
    inFlight.current = false;

    if (pendingDoc.current !== null) {
      // Newer edits arrived while saving (they include this doc's changes).
      // If their debounce timer is still running it will save them; otherwise save now.
      setStatus({ kind: "pending" });
      if (timer.current === null) timer.current = setTimeout(() => void runRef.current(), 0);
      return;
    }
    if (result.ok) {
      failedDoc.current = null;
      setFailure(null);
      setStatus({ kind: "saved", at: result.savedAt });
    } else {
      failedDoc.current = doc;
      setFailure(result.error);
      setStatus({ kind: "error", message: result.error });
    }
  }, []);

  useEffect(() => {
    runRef.current = run;
  }, [run]);

  /** Queue a valid document; saves after `delayMs` without further changes. */
  const schedule = useCallback(
    (doc: T) => {
      pendingDoc.current = doc;
      failedDoc.current = null;
      if (!inFlight.current) setStatus({ kind: "pending" });
      clearTimer();
      timer.current = setTimeout(() => void run(), delayMs);
    },
    [delayMs, run],
  );

  /** Save now (e.g. before switching sections). */
  const flush = useCallback(() => {
    if (pendingDoc.current !== null) void run();
  }, [run]);

  /**
   * Save everything now and wait until nothing is pending or in flight (e.g.
   * before downloading the PDF, which the server renders from the saved row).
   * Resolves `true` when the newest document is saved, `false` on failure or after `timeoutMs`.
   */
  const flushAndWait = useCallback(
    async (timeoutMs = 15_000) => {
      const deadline = Date.now() + timeoutMs;
      while (pendingDoc.current !== null || inFlight.current) {
        if (Date.now() > deadline) return false;
        if (pendingDoc.current !== null && !inFlight.current) await run();
        else await new Promise((resolve) => setTimeout(resolve, 50));
      }
      return failedDoc.current === null;
    },
    [run],
  );

  const retry = useCallback(() => {
    if (pendingDoc.current === null && failedDoc.current !== null) pendingDoc.current = failedDoc.current;
    void run();
  }, [run]);

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (pendingDoc.current !== null || inFlight.current || failedDoc.current !== null) {
        e.preventDefault();
        flush();
      }
    };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("beforeunload", onBeforeUnload);
      // Leaving the editor (in-app navigation): send whatever is still pending.
      if (pendingDoc.current !== null) {
        const doc = pendingDoc.current;
        pendingDoc.current = null;
        clearTimer();
        void saveRef.current(doc).catch(() => undefined);
      }
    };
  }, [flush]);

  return { status, failure, schedule, flush, flushAndWait, retry };
}
