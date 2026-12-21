import { AiError, ConcurrentDraftWrite, coverLetterTask, filterCoverLetter } from "@jobtechuko/ai";
import {
  COVER_LETTER_VERSION, CoverLetterRequestSchema, CoverLetterSchema, ResumeIdSchema,
  coverLetterResourceId, coverLetterTemplate, parseStoredResume,
  type CoverLetter, type CoverLetterResponse, type TemplateReason,
} from "@jobtechuko/shared";
import { aiErrorCode, aiErrorMessage } from "@/lib/ai/messages";
import { runAi } from "@/lib/ai/run";
import { templateReasonFor } from "@/lib/application-email/run";
import { consentResponse, routeConsent } from "@/lib/consent";
import { getApiUser } from "@/lib/auth";
import { isSameOrigin } from "@/lib/http";
import { createClient } from "@/lib/supabase/server";
import { loadJob } from "@/lib/tailoring/run";

export const maxDuration = 60;
const answer = (status: number, body: CoverLetterResponse) =>
  Response.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const fail = (status: number, error: string, code?: string) => answer(status, { ok: false, error, code });
const conflict = () => fail(409, "A newer draft was made in another tab. Reload to see it.", "replaced");
const missingJob = () => fail(422, "The job is unavailable. You can still edit a saved letter.", "job_deleted");

export async function POST(request: Request, ctx: RouteContext<"/api/resume/[id]/cover-letter">) {
  if (!isSameOrigin(request)) return fail(403, "This request isn't allowed.");
  const user = await getApiUser();
  if (!user) return fail(401, "Please sign in again.");
  const denial = await routeConsent(user.id);
  if (denial) return denial;
  const id = ResumeIdSchema.safeParse((await ctx.params).id).data;
  if (!id) return fail(404, "Resume not found.");
  if (Number(request.headers.get("content-length")) > 4096) return fail(413, "Request too large.");
  let body: unknown;
  try {
    const bytes = await request.arrayBuffer();
    if (bytes.byteLength > 4096) return fail(413, "Request too large.");
    body = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return fail(400, "Unreadable request.");
  }
  const options = CoverLetterRequestSchema.safeParse(body).data;
  if (!options) return fail(422, "Invalid draft request.", "invalid_input");

  const db = await createClient();
  const { data: row, error } = await db.from("resumes")
    .select("data, job_id, base_resume_id, cover_letter").eq("id", id).eq("user_id", user.id).maybeSingle();
  if (error) return fail(500, "Couldn't load the resume.");
  if (!row) return fail(404, "Resume not found.");
  if (!row.job_id) return row.base_resume_id ? missingJob() : fail(422, "Tailor this resume first.", "not_a_copy");
  const resume = parseStoredResume(row.data);
  if (!resume.success) return fail(422, "Couldn't read this resume.");
  const previous = CoverLetterSchema.nullable().safeParse(row.cover_letter);
  if (!previous.success) return fail(422, "Couldn't read this letter.");
  const prior = previous.data;
  if ((options.previousCreatedAt ?? null) !== (prior?.createdAt ?? null)
      || (options.previousEditedAt ?? null) !== (prior?.editedAt ?? null)) return conflict();

  const jobId = row.job_id;
  const job = await loadJob(user.id, jobId);
  if (!job.ok) return job.status === 404 ? missingJob() : fail(500, "Couldn't load the job.");
  const input = { resume: resume.data, extraction: job.extraction };
  const base = {
    v: COVER_LETTER_VERSION, jobId, editedAt: null,
    createdAt: new Date(Math.max(Date.now(), prior ? Date.parse(prior.createdAt) + 1 : 0)).toISOString(),
  };

  const store = async (draft: CoverLetter) => {
    const query = db.from("resumes").update({ cover_letter: draft })
      .eq("id", id).eq("user_id", user.id).eq("job_id", jobId);
    if (prior) {
      query.eq("cover_letter->>createdAt", prior.createdAt);
      if (prior.editedAt) query.eq("cover_letter->>editedAt", prior.editedAt);
      else query.is("cover_letter->>editedAt", null);
    } else query.is("cover_letter", null);
    const write = await query.select("id").maybeSingle();
    if (write.error) throw write;
    if (!write.data) throw new ConcurrentDraftWrite();
  };

  const template = async (templateReason: TemplateReason) => {
    try {
      const draft = CoverLetterSchema.parse({
        ...base, source: "template", templateReason,
        paragraphs: coverLetterTemplate(input.resume, input.extraction, id),
      });
      await store(draft);
      return answer(200, { ok: true, draft });
    } catch (error) {
      return error instanceof ConcurrentDraftWrite ? conflict() : fail(500, "Couldn't save the letter.", "save_failed");
    }
  };
  if (options.mode === "template") return template("chosen");

  try {
    const result = await runAi(coverLetterTask, input, {
      resource: await coverLetterResourceId(id),
      signal: request.signal,
      postProcess: out => {
        const checked = filterCoverLetter(input, out, id);
        if (!checked) throw new AiError("filtered");
        const filled = checked.filled.length ? { filled: checked.filled } : {};
        const draft = CoverLetterSchema.safeParse({ ...base, source: "ai", paragraphs: checked.data, ...filled });
        if (!draft.success) throw new AiError("filtered");
        return { data: draft.data, droppedSuggestions: checked.droppedSuggestions };
      },
      persist: result => store(result.data),
    });
    return answer(200, { ok: true, draft: result.data });
  } catch (error) {
    if (error instanceof ConcurrentDraftWrite || (error instanceof Error && error.cause instanceof ConcurrentDraftWrite)) return conflict();
    const reason = templateReasonFor(error);
    if (reason) return template(reason);
    const code = aiErrorCode(error);
    if (code === "quota:in_progress") return fail(409, "A cover letter is already being drafted for this copy.", "in_progress");
    if (code === "quota:consent_required") return consentResponse(code);
    const status = code === "quota:no_profile" ? 401 : code === "ai:cancelled" ? 499 : 500;
    return fail(status, aiErrorMessage(error), code);
  }
}
