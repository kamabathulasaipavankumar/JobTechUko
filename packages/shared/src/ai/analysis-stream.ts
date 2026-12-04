import { z } from "zod";
import { StoredAnalysisSchema } from "./analysis";

/**
 * POST /api/resume/[id]/analysis answers with NDJSON: one JSON event per line.
 * Progress steps are REAL events (no timers):
 * - started:  quota reserved, the resume is on its way to the AI
 * - answered: the AI answered with valid output (from here a Cancel no longer
 *             refunds: the call counts)
 * - checked:  suggestions checked (never-invent, never-drop, targets)
 * - stored:   the result is saved with the resume
 * Then exactly one `done` (with the analysis) or `error` (a friendly message;
 * `code` is a machine-readable reason, never content).
 * Shared so the mobile app can read the same stream.
 */
export const ANALYSIS_STEPS = ["started", "answered", "checked", "stored"] as const;
export const AnalysisStepSchema = z.enum(ANALYSIS_STEPS);
export type AnalysisStep = z.infer<typeof AnalysisStepSchema>;

export const AnalysisStreamEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("progress"), step: AnalysisStepSchema }),
  z.object({ type: z.literal("done"), analysis: StoredAnalysisSchema }),
  z.object({ type: z.literal("error"), error: z.string().min(1).max(300), code: z.string().max(40).optional() }),
]);
export type AnalysisStreamEvent = z.infer<typeof AnalysisStreamEventSchema>;

/**
 * Splits streamed text into complete lines. Feed chunks with `push`; it
 * returns the lines completed so far and keeps the unfinished rest.
 */
export function createLineSplitter() {
  let rest = "";
  return {
    push(chunk: string): string[] {
      const parts = (rest + chunk).split("\n");
      rest = parts.pop() ?? "";
      return parts.map((l) => l.trim()).filter(Boolean);
    },
    /** The last line, if the stream ended without a newline. */
    end(): string[] {
      const last = rest.trim();
      rest = "";
      return last ? [last] : [];
    },
  };
}

/** One NDJSON line → a validated event, or null when it isn't one (ignored by readers). */
export function parseAnalysisEvent(line: string): AnalysisStreamEvent | null {
  try {
    const parsed = AnalysisStreamEventSchema.safeParse(JSON.parse(line));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
