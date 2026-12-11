import "server-only";

import {
  ResumeTailoringSchema,
  TAILORED_COPIES_SELECT,
  hashResumeContent,
  parseStoredResume,
  type JobExtraction,
  type Resume,
  type ResumeTailoring,
  type TailorJob,
} from "@jobtechuko/shared";
import { dbErrorSummary } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";
import { loadJob } from "./run";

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
 * - base: its tailored copies (newest first)
 * - copy: its job (with the stored extraction, so the match updates live),
 *   the base it came from (null when it was deleted), and whether the base
 *   changed since tailoring ("Base updated since tailoring").
 */
export type TailoringContext =
  | { kind: "base"; copies: TailoredCopy[] }
  | {
      kind: "copy";
      job: { job: TailorJob; extraction: JobExtraction } | null;
      tailoring: ResumeTailoring | null;
      base: { id: string; title: string; resume: Resume | null; updatedSince: boolean } | null;
    };

const MAX_COPIES = 20;

/** Called after getCurrentUser(); every query filters on the user id (RLS too). Never reads a copy's `data`. */
export async function loadTailoringContext(
  userId: string,
  row: { id: string; job_id: string | null; base_resume_id: string | null; tailoring?: unknown },
): Promise<TailoringContext> {
  const supabase = await createClient();

  if (!row.job_id) {
    const { data, error } = await supabase
      .from("resumes")
      .select(TAILORED_COPIES_SELECT)
      .eq("user_id", userId)
      .eq("base_resume_id", row.id)
      .order("updated_at", { ascending: false })
      .limit(MAX_COPIES);
    if (error) console.error("tailored copies read failed", dbErrorSummary(error));
    return {
      kind: "base",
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

  return {
    kind: "copy",
    job: job.ok ? { job: job.job, extraction: job.extraction } : null,
    tailoring,
    base: baseInfo,
  };
}
