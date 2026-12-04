import type { AnalysisStreamEvent } from "@resumora/shared";
import { loadResumeForAnalysis, runResumeAnalysis } from "@/lib/ai/analysis-run";
import { getApiUser } from "@/lib/auth";
import { isSameOrigin } from "@/lib/http";

/**
 * POST /api/resume/:id/analysis: "Get AI feedback" with real progress and
 * cancel (Step 2.4b). A Route Handler (not a Server Action) so it can stream
 * and see the client disconnect; the mobile app can call it too.
 *
 * Before streaming: same-origin, signed in (401 JSON, never a redirect), the
 * user's own saved resume (404/422). Then 200 with NDJSON events (see
 * AnalysisStreamEvent in shared): progress steps, then `done` or `error`.
 *
 * Cancel = the client aborts the fetch. request.signal aborts the model call;
 * runMeteredTask refunds it with code "cancelled" (no monthly quota, but it
 * counts toward the per-user daily cap). After the AI has answered, the call
 * counts and the result is still stored.
 */

// Node.js is the default runtime (the `runtime` option isn't allowed with cacheComponents).
export const maxDuration = 60;

const HEADERS = { "Cache-Control": "private, no-store" };

function fail(status: number, error: string) {
  return Response.json({ type: "error", error } satisfies AnalysisStreamEvent, { status, headers: HEADERS });
}

export async function POST(request: Request, ctx: RouteContext<"/api/resume/[id]/analysis">) {
  if (!isSameOrigin(request)) return fail(403, "This request isn't allowed.");
  const user = await getApiUser();
  if (!user) return fail(401, "Your session has ended. Please sign in again.");

  const { id } = await ctx.params;
  const loaded = await loadResumeForAnalysis(user.id, id);
  if (!loaded.ok) return fail(loaded.status, loaded.error);

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let open = true;
      const send = (event: AnalysisStreamEvent) => {
        if (!open) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          open = false; // the client went away
        }
      };
      const result = await runResumeAnalysis({
        userId: user.id,
        id: loaded.id,
        resume: loaded.resume,
        signal: request.signal,
        onStep: (step) => send({ type: "progress", step }),
      });
      send(result.ok ? { type: "done", analysis: result.analysis } : { type: "error", error: result.error, code: result.code });
      if (open) {
        try {
          controller.close();
        } catch {
          // already closed by a disconnect
        }
      }
    },
  });

  return new Response(stream, {
    headers: { ...HEADERS, "Content-Type": "application/x-ndjson; charset=utf-8", "X-Content-Type-Options": "nosniff" },
  });
}
