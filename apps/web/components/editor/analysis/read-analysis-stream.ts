import { parseAnalysisEvent, type AnalysisStreamEvent } from "@jobtechuko/shared";
import { readNdjson } from "@/lib/read-ndjson";

/**
 * Reads the NDJSON body of POST /api/resume/[id]/analysis (see readNdjson):
 * progress events go to `onProgress`; returns the final `done` / `error`
 * event, or null if the stream ended without one.
 */
export function readAnalysisStream(
  body: ReadableStream<Uint8Array>,
  onProgress: (event: Extract<AnalysisStreamEvent, { type: "progress" }>) => void,
): Promise<Exclude<AnalysisStreamEvent, { type: "progress" }> | null> {
  return readNdjson(body, parseAnalysisEvent, onProgress);
}
