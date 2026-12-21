"use server";

import {
  hashResumeContent,
  jobRole,
  isJobSkill,
  tailoringChanges,
  matchJob,
  ResumeIdSchema,
  ResumeSchema,
  ResumeTailoringSchema,
  SCORE_VERSION,
  tailoredTitle,
  UserAddedSchema,
} from "@jobtechuko/shared";
import { z } from "zod";
import { loadResumeForAnalysis } from "@/lib/ai/analysis-run";
import { rejectReview, saveReviewed } from "@/lib/ai/ledger";
import { getCurrentUser } from "@/lib/auth";
import { actionConsent, type ConsentRequired } from "@/lib/consent";
import { resumeMetadata } from "@/lib/resume-card";
import { createClient } from "@/lib/supabase/server";
import { loadJob } from "@/lib/tailoring/run";

const CreateTailoredSchema = z.object({
  usageId: z.uuid().optional(),
  baseId: ResumeIdSchema,
  jobId: z.uuid(),
  /** The tailored document: the base with the changes the student accepted (and anything they typed). */
  data: ResumeSchema,
  /** "I know this": the student's own skills, kept on the copy's tailoring metadata (shown as "Added by you"). */
  userAdded: UserAddedSchema.optional(),
});

const TAILORING_MAX_BYTES = 8_000;

export type CreateTailoredResult = { ok: true; id: string } | { ok: false; error: string };

/**
 * Tailoring's "Save as new resume": inserts the tailored copy as a NEW row linked
 * to its base and its job (B8: the base is never written, except its
 * content_hash metadata when it had none). Validates the whole document again
 * and computes both match scores here, from the stored job, never trusting
 * the client's numbers. No AI call: the tailoring was counted when the
 * proposals were made. Counts toward the 200 tailored copies (a trigger).
 */
export async function createTailoredResume(input: unknown): Promise<CreateTailoredResult | ConsentRequired> {
  const user = await getCurrentUser();
  const denial = await actionConsent(user.id);
  if (denial) return denial;
  const parsed = CreateTailoredSchema.safeParse(input);
  if (!parsed.success) {
    await rejectReview(user.id, "tailoring", input);
    return { ok: false, error: "Some details still need fixing. Check the highlighted fields." };
  }
  const { baseId, jobId, data, userAdded } = parsed.data;

  const [base, job] = await Promise.all([loadResumeForAnalysis(user.id, baseId), loadJob(user.id, jobId)]);
  if (!base.ok) {
    if (base.status < 500) await rejectReview(user.id, "tailoring", input);
    return { ok: false, error: base.error };
  }
  if (!job.ok) {
    if (job.status < 500) await rejectReview(user.id, "tailoring", input);
    return { ok: false, error: job.error };
  }

  const additions = tailoringChanges(base.resume, data).skillsAdded;
  if (userAdded?.some((skill) => !isJobSkill(job.extraction, skill)) ||
      additions.some((name) => !isJobSkill(job.extraction, { term: name.replace(/ \(basic\)$/i, "") }))) {
    await rejectReview(user.id, "tailoring", input);
    return { ok: false, error: "Only skills listed for this job can be added." };
  }

  const baseHash = hashResumeContent(base.resume);
  const tailoring = ResumeTailoringSchema.parse({
    v: 1,
    scoreVersion: SCORE_VERSION,
    matchBefore: matchJob(base.resume, job.extraction).score,
    matchAfter: matchJob(data, job.extraction).score,
    baseHash,
    tailoredAt: new Date().toISOString(),
    ...(userAdded?.length ? { userAdded } : {}),
  });
  // resumes.tailoring is capped at 8 KB: keep the terms, drop the lines when it would be over (rare: 20 long lines).
  if (tailoring.userAdded && new TextEncoder().encode(JSON.stringify(tailoring)).length > TAILORING_MAX_BYTES) {
    tailoring.userAdded = tailoring.userAdded.map((u) => (u.entry ? { ...u, entry: { ...u.entry, line: u.entry.line.slice(0, 40) } } : u));
    if (new TextEncoder().encode(JSON.stringify(tailoring)).length > TAILORING_MAX_BYTES) delete tailoring.userAdded;
  }

  const supabase = await createClient();
  const { data: row, error } = await saveReviewed(user.id, "tailoring", parsed.data.usageId, () =>
    supabase
      .from("resumes")
      .insert({
        user_id: user.id,
        title: tailoredTitle(data, { role: jobRole(job.job), company: job.job.company }),
        data,
        ...resumeMetadata(data),
        job_id: job.job.id,
        base_resume_id: base.id,
        tailoring,
      })
      .select("id")
      .single(),
  );
  if (error) {
    console.error("createTailoredResume failed", error.code);
    return {
      ok: false,
      error: error.message?.includes("Tailored resume limit")
        ? "You've reached 200 tailored resumes. Delete ones you don't need, then try again."
        : "Couldn't save the tailored resume. Check your connection and try again.",
    };
  }

  // The base's hash, so the dashboard can tell when the base changes later (metadata: updated_at stays).
  const { error: hashError } = await supabase
    .from("resumes")
    .update({ content_hash: baseHash })
    .eq("id", base.id)
    .eq("user_id", user.id)
    .is("content_hash", null);
  if (hashError) console.error("base content_hash write failed", hashError.code);

  return { ok: true, id: row.id };
}
