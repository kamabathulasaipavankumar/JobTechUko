import { TailorMatchRequestSchema, type MatchStreamEvent } from "@jobtechuko/shared";
import { ndjsonResponse } from "@/lib/ndjson";
import { readTailorRequest } from "@/lib/tailoring/request";
import { runJobMatch } from "@/lib/tailoring/run";

/**
 * POST /api/tailor/match: "Check my match" in the Tailoring mode (Step 2.5).
 * Body: { resumeId, description, title?, company? } (TailorMatchRequestSchema).
 *
 * Refused before any AI call (nothing counted): a JD under JD_MIN_CHARS, a
 * resume with nothing to tailor. The same JD pasted again reuses the saved job
 * (no AI call). Otherwise jobMatchTask, metered as job_match (no monthly
 * quota; 10 an hour; daily and global caps). Then NDJSON MatchStreamEvents;
 * the page scores the match itself (matchJob, shared), so it updates live.
 * Cancel = abort the fetch (refunds until the AI has answered).
 */
export const maxDuration = 60;

export async function POST(request: Request) {
  const req = await readTailorRequest(request, TailorMatchRequestSchema);
  if (!req.ok) return req.response;
  const { resumeId: _resumeId, ...input } = req.body;
  void _resumeId;
  return ndjsonResponse<MatchStreamEvent>(async (send) => {
    const result = await runJobMatch({ userId: req.userId, input, signal: request.signal, onStep: (step) => void send({ type: "progress", step }) });
    await send(
      result.ok
        ? { type: "done", job: result.job, extraction: result.extraction, reused: result.reused }
        : { type: "error", error: result.error, code: result.code },
    );
  });
}
