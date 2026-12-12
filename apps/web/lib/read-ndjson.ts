import { createLineSplitter } from "@jobtechuko/shared";

type StreamEvent = { type: string };

/**
 * Reads an NDJSON response body (the analysis and tailoring routes): each line
 * is parsed with `parse` (invalid lines are ignored), progress events go to
 * `onProgress`, and the last `done` / `error` event is returned (null if the
 * stream ended without one). Works the same however the network delivers the
 * bytes: event by event, cut mid-line, or everything in one chunk at the end
 * (a proxy or browser that buffers the response). Client-safe plain module.
 */
export async function readNdjson<E extends StreamEvent>(
  body: ReadableStream<Uint8Array>,
  parse: (line: string) => E | null,
  onProgress: (event: Extract<E, { type: "progress" }>) => void,
): Promise<Exclude<E, { type: "progress" }> | null> {
  let final: Exclude<E, { type: "progress" }> | null = null;
  const handle = (line: string) => {
    const event = parse(line);
    if (!event) return;
    if (event.type === "progress") onProgress(event as Extract<E, { type: "progress" }>);
    else final = event as Exclude<E, { type: "progress" }>;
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
