import "server-only";

/**
 * Streamed NDJSON answers for Route Handlers (analysis, tailoring): one JSON
 * event per line, each flushed as it happens.
 *
 * - `no-transform` stops response compression (Next's gzip would otherwise
 *   hold the small progress lines until the end) and proxies from rewriting
 *   it; X-Accel-Buffering stops proxy buffering.
 * - The readable side is returned at once and events are written from a
 *   separate task (work inside a ReadableStream's async start() can hold the
 *   first chunks until it resolves).
 * - A client that goes away just stops the writes; `run` still finishes.
 */
export const STREAM_HEADERS = Object.freeze({
  "Cache-Control": "private, no-store, no-transform",
  "Content-Type": "application/x-ndjson; charset=utf-8",
  "X-Content-Type-Options": "nosniff",
  "X-Accel-Buffering": "no",
});

export function ndjsonResponse<E>(run: (send: (event: E) => Promise<void>) => Promise<void>): Response {
  const { readable, writable } = new TransformStream<Uint8Array, Uint8Array>();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();
  let open = true;
  const send = async (event: E) => {
    if (!open) return;
    try {
      await writer.write(encoder.encode(`${JSON.stringify(event)}\n`));
    } catch {
      open = false; // the client went away
    }
  };
  void (async () => {
    try {
      await run(send);
    } finally {
      if (open) await writer.close().catch(() => {});
    }
  })();
  return new Response(readable, { headers: STREAM_HEADERS });
}

/** A JSON error before streaming starts (401, 403, 404, 422, …): the same shape as a streamed `error` event. */
export function jsonError(status: number, error: string, code?: string): Response {
  return Response.json({ type: "error", error, ...(code ? { code } : {}) }, { status, headers: { "Cache-Control": "private, no-store" } });
}
