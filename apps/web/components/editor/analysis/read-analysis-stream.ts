import { createLineSplitter, parseAnalysisEvent, type AnalysisStreamEvent } from "@jobtechuko/shared";

/**
 * Reads the NDJSON body of POST /api/resume/[id]/analysis, calling
 * `onProgress` for each progress event, and returns the final `done` / `error`
 * event (null if the stream ended without one). Works the same however the
 * network delivers the bytes: event by event, cut mid-line, or everything in
 * one chunk at the end (a proxy or browser that buffers the response).
 * A plain module (not "use client") so it can be unit-tested.
 */
export async function readAnalysisStream(
  body: ReadableStream<Uint8Array>,
  onProgress: (event: Extract<AnalysisStreamEvent, { type: "progress" }>) => void,
): Promise<Exclude<AnalysisStreamEvent, { type: "progress" }> | null> {
  let final: Exclude<AnalysisStreamEvent, { type: "progress" }> | null = null;
  const handle = (line: string) => {
    const event = parseAnalysisEvent(line);
    if (!event) return;
    if (event.type === "progress") onProgress(event);
    else final = event;
  };
  const split = createLineSplitter();
  const decoder = new TextDecoder();
  const reader = body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    split.push(decoder.decode(value, { stream: true })).forEach(handle);
  }
  split.push(decoder.decode()).forEach(handle);
  split.end().forEach(handle);
  return final;
}
