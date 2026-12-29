import "server-only";
import { jobsEnabled } from "@/lib/jobs-enabled";
import { trackedTarget } from "@/lib/job-tracker.server";
import { trackerFingerprint } from "./tracker-fingerprint";
import { fullDescription, type Target, type Prefill, type Application } from "@/lib/job-tracker";

import {
  ApplicationEmailSchema,
  CoverLetterSchema,
  type CoverLetter,
  ResumeTailoringSchema,
  TAILORED_COPIES_SELECT,
  hashResumeContent,
  jobRole,
  parseStoredResume,
  type JobExtraction,
  type Resume,
  type ResumeTailoring,
  type TailorJob,
} from "@jobtechuko/shared";
import type { TailorUsage } from "@/components/tailor/tailor-action";
import type { InitialJob } from "@/components/tailor/use-tailor-session";
import { dbErrorSummary } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { emailContext, type EmailContext, type EmailUsage } from "@/lib/application-email/context";
import { loadJob } from "./run";

/** A null result means the read failed. A successful empty read has two null fields. */
export type CopyDrafts = Promise<{ draft: EmailContext["draft"]; letter: CoverLetter | null } | null>;

/** A tailored copy listed under its base in the editor's Tailoring mode. */
export type TailoredCopy = {
  id: string;
  title: string;
  job: { title: string; company: string | null } | null;
  matchAfter: number | null;
  updatedAt: string;
};

/**
 * What the editor's Tailoring mode shows for one resume:
 * - base: its tailored copies (newest first), the job opened with `?job=`
 *   (Re-tailor, View job: its match shows without an AI call) and this
 *   month's tailorings
 * - copy: its job (with the stored extraction, so the match updates live),
 *   the base it came from (null when it was deleted), and whether the base
 *   changed since tailoring ("Base updated since tailoring").
 */
export type TailoringContext =
  | {
      kind: "base";
      tracked?: Prefill;
      letter?: CoverLetter | null;
      copies: TailoredCopy[];
      initialJob: InitialJob | null;
      usage: TailorUsage | null;
      /** A copy whose job was deleted reads as a base; its saved email draft still shows. */
      email?: EmailContext | null;
    }
  | {
      kind: "copy";
      drafts?: CopyDrafts;
      tracker?: { linked: Application | null; pending: Target | null; unavailable: boolean };
      letter?: CoverLetter | null;
      /** The "Application drafts" card. */
      email: EmailContext;
      job: { job: TailorJob; extraction: JobExtraction } | null;
      tailoring: ResumeTailoring | null;
      base: { id: string; title: string; resume: Resume | null; updatedSince: boolean } | null;
    };

const MAX_COPIES = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Called after getCurrentUser(); every query filters on the user id (RLS too). Never reads a copy's `data`. */
export async function loadTailoringContext(
  userId: string,
  row: { id: string; job_id: string | null; base_resume_id: string | null; tailoring?: unknown; updated_at: string },
  options: { tracked?: unknown; jobId?: unknown; usage?: TailorUsage | null; emailUsage?: EmailUsage | null; ownEmail?: string | null } = {},
): Promise<TailoringContext> {
  const supabase = await createClient();

  const target = await trackedTarget(userId, options.tracked);
  if (!row.job_id) {
    const jobId = typeof options.jobId === "string" && UUID.test(options.jobId) ? options.jobId : null;
    const [{ data, error }, job, stored] = await Promise.all([
      supabase
        .from("resumes")
        .select(TAILORED_COPIES_SELECT)
        .eq("user_id", userId)
        .eq("base_resume_id", row.id)
        .order("updated_at", { ascending: false })
        .limit(MAX_COPIES),
      jobId ? loadJob(userId, jobId) : Promise.resolve(null),
      // A copy whose job was deleted (job_id emptied) keeps its email draft.
      row.base_resume_id || row.tailoring ? readDrafts(userId, row.id) : Promise.resolve(null),
    ]);
    if (error) console.error("tailored copies read failed", dbErrorSummary(error));
    const detachedDraft = stored
      ? emailContext({ stored: stored.application_email, updatedAt: row.updated_at, job: null, ownEmail: null, usage: options.emailUsage ?? null })
      : null;
    return {
      kind: "base",
      tracked: target && fullDescription(target.description ?? "") ? {
        ...target, description: target.description!,
        fingerprint: trackerFingerprint(target.description!, target.role, target.company),
      } : undefined,
      initialJob: !target && job?.ok
        ? {
            job: job.job,
            extraction: job.extraction,
            description: job.description,
            // Re-tailor starts with what the student added ("I know this") on the newest copy for this job.
            userAdded: ResumeTailoringSchema.safeParse((data ?? []).find((copy) => copy.job_id === jobId)?.tailoring).data?.userAdded,
          }
        : null,
      usage: options.usage ?? null,
      letter: stored?.letter,
      email: detachedDraft?.draft || stored?.letter ? detachedDraft : null,
      copies: (data ?? []).map((copy) => ({
        id: copy.id,
        title: copy.title,
        job: copy.job ? { title: copy.job.title, company: copy.job.company } : null,
        matchAfter: ResumeTailoringSchema.safeParse(copy.tailoring).data?.matchAfter ?? null,
        updatedAt: copy.updated_at,
      })),
    };
  }

  const tailoring = ResumeTailoringSchema.safeParse(row.tailoring).data ?? null;
  // Stream validated drafts independently. An unreadable row must never
  // enable generation over a potentially existing draft.
  const drafts: CopyDrafts = readDrafts(userId, row.id).then(stored => stored && ({
    draft: ApplicationEmailSchema.safeParse(stored.application_email).data ?? null,
    letter: stored.letter,
  })).catch(() => null);
  const [job, base] = await Promise.all([
    loadJob(userId, row.job_id),
    row.base_resume_id
      ? supabase
          .from("resumes")
          .select("id, title, data, content_hash")
          .eq("id", row.base_resume_id)
          .eq("user_id", userId)
          .maybeSingle()
      : Promise.resolve(null),
  ]);
  if (base?.error) console.error("base resume read failed", dbErrorSummary(base.error));

  let baseInfo: Extract<TailoringContext, { kind: "copy" }>["base"] = null;
  if (base?.data) {
    const parsed = parseStoredResume(base.data.data);
    const resume = parsed.success ? parsed.data : null;
    const hash = base.data.content_hash ?? (resume ? hashResumeContent(resume) : null);
    baseInfo = {
      id: base.data.id,
      title: base.data.title,
      resume,
      updatedSince: Boolean(tailoring && hash && hash !== tailoring.baseHash),
    };
  }

  const linked = jobsEnabled() ? await supabase.from("tracked_jobs").select("id,revision,status,applied_on")
    .eq("user_id", userId).eq("copy_id", row.id).maybeSingle() : null;
  return {
    kind: "copy",
    tracker: linked ? {
      linked: linked.data, unavailable: !!linked.error,
      pending: target && target.copy_id !== row.id ? { id: target.id, role: target.role, company: target.company,
        revision: target.revision, copy_id: target.copy_id } : null,
    } : undefined,
    job: job.ok ? { job: job.job, extraction: job.extraction } : null,
    tailoring,
    base: baseInfo,
    drafts,
    email: emailContext({
      stored: null,
      updatedAt: row.updated_at,
      job: job.ok ? { description: job.description, company: job.job.company, extraction: { ...job.extraction, role: job.extraction.role ?? jobRole(job.job) } } : null,
      ownEmail: options.ownEmail ?? null,
      usage: options.emailUsage ?? null,
    }),
  };
}

/** Only draft columns (metadata; never `data`). Null when unreadable. */
async function readDrafts(userId: string, id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("resumes").select("application_email, cover_letter").eq("id", id).eq("user_id", userId).maybeSingle();
  if (error) console.error("draft read failed", error.code);
  return data ? { application_email: data.application_email, letter: CoverLetterSchema.safeParse(data.cover_letter).data ?? null } : null;
}
