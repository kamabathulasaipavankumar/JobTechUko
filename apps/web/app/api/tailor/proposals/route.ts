import { applyUserSkills, isJobSkill, TailorProposalsRequestSchema, type ProposalsStreamEvent } from "@jobtechuko/shared";
import { jsonError, ndjsonResponse } from "@/lib/ndjson";
import { readTailorRequest } from "@/lib/tailoring/request";
import { loadJob, runTailoringProposals } from "@/lib/tailoring/run";

/**
 * POST /api/tailor/proposals: "Tailor my resume" in the Tailoring mode (Step 2.5).
 * Body: { resumeId, jobId, userSkills? } (TailorProposalsRequestSchema): the
 * user's own saved resume (the page flushes nothing: the base isn't edited
 * there), a job from the Match step, and the skills the student added with
 * "I know this" (validated: at most 20, 60 / 200 characters; this request
 * only, never stored), which count as resume text for the AI and the filter.
 *
 * resumeTailoringTask, metered as tailoring (1 of the month's tailorings),
 * post-filtered (never-invent, never-drop, JD skills the resume lacks,
 * stuffing, …), plus reorders computed in code. NDJSON ProposalsStreamEvents.
 * Nothing is stored and resumes.data is never written (B8).
 */
export const maxDuration = 60;

export async function POST(request: Request) {
  const req = await readTailorRequest(request, TailorProposalsRequestSchema);
  if (!req.ok) return req.response;
  const job = await loadJob(req.userId, req.body.jobId);
  if (!job.ok) return jsonError(job.status, job.error);
  if (req.body.userSkills?.some((skill) => !isJobSkill(job.extraction, skill))) {
    return jsonError(422, "Only skills listed for this job can be added.");
  }
  return ndjsonResponse<ProposalsStreamEvent>(async (send) => {
    const result = await runTailoringProposals({
      resume: applyUserSkills(req.resume, req.body.userSkills ?? []).resume,
      extraction: job.extraction,
      signal: request.signal,
      onStep: (step) => void send({ type: "progress", step }),
      // The dev server lists what the filter removed and why; production never sends content.
      debug: process.env.NODE_ENV !== "production",
    });
    await send(
      result.ok
        ? { type: "done", usageId: result.usageId, suggestions: result.suggestions, dropped: result.dropped, dropReasons: result.dropReasons, debug: result.debug }
        : { type: "error", error: result.error, code: result.code },
    );
  });
}
