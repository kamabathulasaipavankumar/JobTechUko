"use client";

import { requestConsent } from "@/components/consent/request-consent";

import type { AnalysisStep, StoredAnalysis } from "@jobtechuko/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { readAnalysisStream } from "./read-analysis-stream";

/** "saving" is the client's own step (autosave flush); the rest come from the server. */
export type RunStep = "saving" | AnalysisStep;
export const RUN_STEPS: readonly RunStep[] = ["saving", "started", "answered", "checked", "stored"];

export type AnalysisRun =
  | { phase: "idle" }
  | { phase: "running"; reached: RunStep; cancelling: boolean }
  | { phase: "error"; error: string; reached: RunStep | null };

const NETWORK_ERROR = "The connection dropped before the AI finished. Check your connection and try again.";

/**
 * Runs "Get AI feedback" through POST /api/resume/[id]/analysis and follows
 * its NDJSON progress events. Progress is real (no timers). `cancel()` aborts
 * the request: before the AI answers, the server refunds it ("cancelled");
 * after that, the call already counts and the result is still stored, so
 * cancel is refused (`canCancel` is false).
 */
export function useAnalysisRun({
  resumeId,
  flushAndWait,
  onDone,
}: {
  resumeId: string;
  flushAndWait: () => Promise<boolean>;
  onDone: (analysis: StoredAnalysis) => void;
}) {
  const [run, setRun] = useState<AnalysisRun>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);
  const onDoneRef = useRef(onDone);
  useEffect(() => {
    onDoneRef.current = onDone;
  }, [onDone]);

  const start = useCallback(async () => {
    if (controllerRef.current) return;
    const controller = new AbortController();
    controllerRef.current = controller;
    let reached: RunStep = "saving";
    const advance = (step: RunStep) => {
      if (RUN_STEPS.indexOf(step) <= RUN_STEPS.indexOf(reached) && step !== "saving") return; // never backwards
      reached = step;
      setRun((current) => ({ phase: "running", reached: step, cancelling: current.phase === "running" && current.cancelling }));
    };
    const fail = (error: string) => setRun({ phase: "error", error, reached });
    advance("saving");

    try {
      // The server analyzes the SAVED resume: save the newest edits first.
      if (!(await flushAndWait())) {
        fail("Couldn't save your latest changes, so they can't be analyzed yet. Check your connection and try again.");
        return;
      }
      if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      // The request is on its way. A real client-side step, so the dialog moves on
      // even if a proxy or browser holds the server's progress events until the end.
      advance("started");
      const response = await fetch(`/api/resume/${encodeURIComponent(resumeId)}/analysis`, {
        method: "POST",
        signal: controller.signal,
      });
      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => null)) as { error?: unknown; code?: unknown } | null;
        if (requestConsent(body?.code)) return setRun({ phase: "idle" });
        fail(typeof body?.error === "string" ? body.error : "Something went wrong. Please try again.");
        return;
      }

      const result = await readAnalysisStream(response.body, (event) => advance(event.step));
      if (result?.type === "done") {
        setRun({ phase: "idle" });
        onDoneRef.current(result.analysis);
      } else if (result?.type === "error") {
        if (requestConsent(result.code) || result.code === "ai:cancelled") setRun({ phase: "idle" });
        else fail(result.error);
      } else {
        fail(NETWORK_ERROR);
      }
    } catch (error) {
      if (controller.signal.aborted) setRun({ phase: "idle" }); // the user cancelled
      else fail(error instanceof TypeError ? NETWORK_ERROR : "Something went wrong. Please try again.");
    } finally {
      controllerRef.current = null;
    }
  }, [flushAndWait, resumeId]);

  /** True until the AI has answered (after that the call counts either way). */
  const canCancel = run.phase === "running" && (run.reached === "saving" || run.reached === "started");

  const cancel = useCallback(() => {
    setRun((current) => (current.phase === "running" ? { ...current, cancelling: true } : current));
    controllerRef.current?.abort();
  }, []);

  const dismissError = useCallback(() => setRun({ phase: "idle" }), []);

  return { run, start, cancel, canCancel, dismissError };
}
