import "server-only";
import { ConcurrentDraftWrite, AiError, applicationEmailTask } from "@jobtechuko/ai";
import {
  ApplicationEmailSchema,
  ResumeIdSchema,
  buildDraft,
  filterEmailLines,
  parseStoredResume,
  templateLines,
  type ApplicationEmail,
  type ApplicationEmailRequest,
  type EmailDropReason,
  type EmailJob,
  type JobExtraction,
  type Resume,
  type TemplateReason,
} from "@jobtechuko/shared";
import { aiErrorAttempts, aiErrorCode, aiErrorMessage } from "@/lib/ai/messages";
import { runAi } from "@/lib/ai/run";
import { dbErrorSummary } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { loadJob } from "@/lib/tailoring/run";

/**
 * Server side of the application email (docs/application-email.md, Phase 3).
 * Called after getApiUser() / getCurrentUser(); every query also filters on
 * the user id (RLS too). Writes only `resumes.application_email` (metadata:
 * never `data`, B8).
 */

export type CopyJob = EmailJob & { extraction: JobExtraction };

export type EmailCopyLoad =
  | { ok: true; id: string; resume: Resume; job: CopyJob; previous: ApplicationEmail | null }
  | { ok: false; status: 404 | 422 | 500; error: string; code?: string };

export const NOT_A_COPY = "Application emails are drafted from a tailored copy. Tailor this resume to a job first.";
export const JOB_DELETED = "This copy's job was deleted, so a new email can't be drafted. Your saved draft still works.";
const NOT_FOUND = "Resume not found. It may have been deleted.";

/** The user's own tailored copy (saved data) and its job post, with the stored extraction. */
export async function loadCopyForEmail(userId: string, id: string): Promise<EmailCopyLoad> {
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, status: 404, error: NOT_FOUND };

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("resumes")
    .select("data, job_id, base_resume_id, application_email")
    .eq("id", parsedId.data)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("application email: resume read failed", dbErrorSummary(error));
    return { ok: false, status: 500, error: "Couldn't load your resume. Check your connection and try again." };
  }
  if (!row) return { ok: false, status: 404, error: NOT_FOUND };
  // Deleting a job empties job_id on its copies; a base resume never had one.
  if (!row.job_id) {
    return row.base_resume_id
      ? { ok: false, status: 422, error: JOB_DELETED, code: "job_deleted" }
      : { ok: false, status: 422, error: NOT_A_COPY, code: "not_a_copy" };
  }

  const parsed = parseStoredResume(row.data);
  if (!parsed.success) return { ok: false, status: 422, error: "This resume's saved data couldn't be read." };

  const job = await loadJob(userId, row.job_id);
  if (!job.ok) return job.status === 404 ? { ok: false, status: 422, error: JOB_DELETED, code: "job_deleted" } : job;
  return {
    ok: true,
    id: parsedId.data,
    previous: ApplicationEmailSchema.safeParse(row.application_email).data ?? null,
    resume: parsed.data,
    job: { id: job.job.id, description: job.description, company: job.job.company, extraction: job.extraction },
  };
}

export type DraftResult =
  | { ok: true; draft: ApplicationEmail }
  | { ok: false; status: 401 | 403 | 409 | 499 | 500; error: string; code: string };

/**
 * When "Draft with AI" falls back to the free template, and why (shown on the
 * draft). Null: no fallback, answer with an error (a call already running for
 * this copy: 409; Cancel; consent; a save that failed).
 */
export function templateReasonFor(error: unknown): TemplateReason | null {
  const e = (error ?? {}) as { name?: string; code?: string; reason?: string };
  if (e.name === "QuotaError") {
    return e.reason === "in_progress" || e.reason === "consent_required" || e.reason === "no_profile" ? null : "quota";
  }
  if (e.name === "AiError") {
    if (e.code === "disabled" || e.code === "misconfigured") return "ai_off";
    if (e.code === "filtered") return "filtered";
    if (e.code === "cancelled" || e.code === "save_failed" || e.code === "save_rejected") return null;
    return "error";
  }
  // Our own ledger or anything unexpected: nothing was charged that isn't refunded.
  return "error";
}

function failure(error: unknown): Extract<DraftResult, { ok: false }> {
  const e = (error ?? {}) as { name?: string; code?: string; reason?: string };
  const code = aiErrorCode(error);
  const message = aiErrorMessage(error);
  if (e.name === "QuotaError" && e.reason === "in_progress") return { ok: false, status: 409, error: message, code: "in_progress" };
  if (e.name === "QuotaError" && e.reason === "consent_required") return { ok: false, status: 403, error: message, code };
  if (e.name === "QuotaError") return { ok: false, status: 401, error: message, code };
  if (e.name === "AiError" && e.code === "cancelled") return { ok: false, status: 499, error: message, code };
  return { ok: false, status: 500, error: message, code };
}

const conflict = { ok: false, status: 409, code: "replaced", error: "A newer draft was made in another tab. Reload to see it." } as const;

async function writeDraft(userId: string, id: string, draft: ApplicationEmail, previous: ApplicationEmail | null) {
  const supabase = await createClient();
  const query = supabase
    .from("resumes")
    .update({ application_email: draft })
    .eq("id", id)
    .eq("user_id", userId)
    .eq("job_id", draft.jobId);
  if (previous) {
    query.eq("application_email->>createdAt", previous.createdAt);
    if (previous.editedAt) query.eq("application_email->>editedAt", previous.editedAt);
    else query.is("application_email->>editedAt", null);
  } else query.is("application_email", null);
  const write = await query.select("id").maybeSingle();
  if (write.error) throw write;
  if (!write.data) throw new ConcurrentDraftWrite();
}

/**
 * [Use free template] or [Draft with AI] for one tailored copy.
 *
 * - template: code only (`templateLines`), no AI call, no quota.
 * - ai: `applicationEmailTask` metered as `cover_letter`, ONE call at a time
 *   per copy (`resource`: a second request while one runs is refused as
 *   `in_progress`, 409, before anything is charged). Every sentence is
 *   filtered (`filterEmailLines`); too few left -> refunded ("filtered") and
 *   the template is used. AI off, the quota or a daily cap used up, or the
 *   provider failing also fall back to the template, with the reason on the
 *   draft. Cancel (the request's signal) before the model answers: refunded
 *   (`cancelled`), 499, nothing stored. Once it has answered, the call
 *   completes: the draft is saved and charged (the client has gone).
 *
 * The recipient is the student's current one (kept when drafting again),
 * else the safe prefill; the model never writes it. Logs carry codes and
 * counts only.
 */
export async function draftApplicationEmail({
  userId,
  id,
  resume,
  job,
  request,
  previous = null,
  signal,
  now = () => new Date(),
}: {
  userId: string;
  id: string;
  resume: Resume;
  job: CopyJob;
  previous?: ApplicationEmail | null;
  request: ApplicationEmailRequest;
  signal?: AbortSignal;
  now?: () => Date;
}): Promise<DraftResult> {
  if ((request.previousCreatedAt ?? null) !== (previous?.createdAt ?? null)) return conflict;
  const common = { resume, job, to: request.to, includePhone: request.includePhone };

  const template = async (reason: TemplateReason): Promise<DraftResult> => {
    const at = now();
    const draft = buildDraft({ ...common, lines: templateLines(resume, job.extraction, at), source: { kind: "template", reason }, now: at });
    try {
      await writeDraft(userId, id, draft, previous);
    } catch (error) {
      if (error instanceof ConcurrentDraftWrite) return conflict;
      console.error("application email: save failed", dbErrorSummary((error as { error?: { code?: string; message?: string } | null }).error));
      return { ok: false, status: 500, error: "Couldn't save the draft. Check your connection and try again.", code: "save_failed" };
    }
    return { ok: true, draft };
  };

  if (request.mode === "template") return template("chosen");

  let draft: ApplicationEmail | undefined;
  const drops: Partial<Record<EmailDropReason, number>> = {};
  try {
    await runAi(
      applicationEmailTask,
      { resume, extraction: job.extraction, company: job.company },
      {
        resource: id,
        signal,
        postProcess: (out) => {
          const filtered = filterEmailLines(resume, out.lines, job.extraction);
          for (const d of filtered.dropped) drops[d.reason] = (drops[d.reason] ?? 0) + 1;
          if (!filtered.enough) throw new AiError("filtered", "Too few email sentences passed the filter");
          return { data: { lines: filtered.lines }, droppedSuggestions: filtered.dropped.length };
        },
        persist: async (result) => {
          const at = now();
          draft = buildDraft({ ...common, lines: result.data.lines, source: { kind: "ai" }, now: at });
          await writeDraft(userId, id, draft, previous);
        },
      },
    );
  } catch (error) {
    if (error instanceof ConcurrentDraftWrite || (error instanceof Error && error.cause instanceof ConcurrentDraftWrite)) return conflict;
    // Counts only, never content.
    if (Object.keys(drops).length) console.info("application email dropped sentences", drops);
    const reason = templateReasonFor(error);
    const code = aiErrorCode(error);
    if (reason === null) {
      if (code === "ai:cancelled" || code === "quota:in_progress") console.info("application email", code);
      else console.error("application email failed", code, aiErrorAttempts(error));
      return failure(error);
    }
    if (reason === "error") console.error("application email: AI failed, using the template", code, aiErrorAttempts(error));
    else console.info("application email: using the template", reason, code);
    return template(reason);
  }
  if (Object.keys(drops).length) console.info("application email dropped sentences", drops);
  return { ok: true, draft: draft! };
}
