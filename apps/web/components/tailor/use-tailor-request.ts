"use client";

import { requestConsent } from "@/components/consent/request-consent";

import type { AnalysisStep } from "@jobtechuko/shared";
import { useCallback, useRef, useState } from "react";
import { readNdjson } from "@/lib/read-ndjson";

export type RequestRun =
  | { phase: "idle" }
  | { phase: "running"; reached: AnalysisStep; cancelling: boolean }
  | { phase: "error"; error: string; code?: string };

const STEPS: readonly AnalysisStep[] = ["started", "answered", "checked", "stored"];
const NETWORK_ERROR = "The connection dropped before the AI finished. Check your connection and try again.";
const GENERIC = "Something went wrong. Please try again.";

type Event = { type: string };
type Final<E> = Exclude<E, { type: "progress" }>;

/**
 * Runs one of tailoring's NDJSON requests (Match or Tailor) and follows
 * its REAL progress events (never timers, never backwards). `cancel()` aborts
 * the fetch: before the AI answers the server refunds it; after that the call
 * counts either way, so `canCancel` turns false. Resolves to the final `done`
 * event, or null (cancelled or failed: `run` then says why).
 */
export function useTailorRequest<E extends Event>(parse: (line: string) => E | null) {
  const [run, setRun] = useState<RequestRun>({ phase: "idle" });
  const controllerRef = useRef<AbortController | null>(null);

  const start = useCallback(
    async (url: string, body: unknown): Promise<Extract<Final<E>, { type: "done" }> | null> => {
      if (controllerRef.current) return null;
      const controller = new AbortController();
      controllerRef.current = controller;
      let reached: AnalysisStep = "started";
      const advance = (step: AnalysisStep) => {
        if (STEPS.indexOf(step) < STEPS.indexOf(reached)) return;
        reached = step;
        setRun((current) => ({ phase: "running", reached: step, cancelling: current.phase === "running" && current.cancelling }));
      };
      const fail = (error: string, code?: string) => {
        if (requestConsent(code)) setRun({ phase: "idle" });
        else setRun({ phase: "error", error, code });
        return null;
      };
      // The request is on its way: a real client-side step, so the progress moves even if a proxy holds the events.
      setRun({ phase: "running", reached: "started", cancelling: false });
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: controller.signal,
        });
        if (!response.ok || !response.body) {
          const json = (await response.json().catch(() => null)) as { error?: unknown; code?: unknown } | null;
          return fail(typeof json?.error === "string" ? json.error : GENERIC, typeof json?.code === "string" ? json.code : undefined);
        }
        const result = await readNdjson(response.body, parse, (event) => advance((event as unknown as { step: AnalysisStep }).step));
        const final = result as { type: "done" | "error"; error?: string; code?: string } | null;
        if (final?.type === "done") {
          setRun({ phase: "idle" });
          return result as Extract<Final<E>, { type: "done" }>;
        }
        if (final?.type === "error") {
          if (final.code === "ai:cancelled") {
            setRun({ phase: "idle" });
            return null;
          }
          return fail(final.error ?? GENERIC, final.code);
        }
        return fail(NETWORK_ERROR);
      } catch (error) {
        if (controller.signal.aborted) {
          setRun({ phase: "idle" }); // the student cancelled
          return null;
        }
        return fail(error instanceof TypeError ? NETWORK_ERROR : GENERIC);
      } finally {
        controllerRef.current = null;
      }
    },
    [parse],
  );

  /** True until the AI has answered (after that the call counts either way). */
  const canCancel = run.phase === "running" && run.reached === "started" && !run.cancelling;

  const cancel = useCallback(() => {
    setRun((current) => (current.phase === "running" ? { ...current, cancelling: true } : current));
    controllerRef.current?.abort();
  }, []);

  const reset = useCallback(() => setRun({ phase: "idle" }), []);

  return { run, start, cancel, canCancel, reset };
}
