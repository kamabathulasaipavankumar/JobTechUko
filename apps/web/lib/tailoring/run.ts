import "server-only";
import { jobMatchTask, resumeTailoringTask, tailorWithRepair, type TailoringTaskOutput } from "@jobtechuko/ai";
import {
  type AnalysisStep,
  type DropReasons,
  groundExtraction,
  jdHash,
  type JobExtraction,
  jobRole,
  nextMonthlyReset,
  postFilterTailoring,
  type ProposalsDebug,
  type Resume,
  type StoredJobAnalysis,
  StoredJobAnalysisSchema,
  storedJobTitle,
  type StoredSuggestion,
  tailoringReorders,
  tailoringWording,
  type TailorJob,
} from "@jobtechuko/shared";
import { aiErrorAttempts, aiErrorCode, aiErrorMessage } from "@/lib/ai/messages";
import { runAi } from "@/lib/ai/run";
import { dbErrorSummary } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

/**
 * Server side of tailoring (Step 2.5, the editor's Tailoring mode). Called after getApiUser() /
 * getCurrentUser(); every query also filters on the user id (RLS too).
 * Neither function writes resumes.data (B8): the tailored copy is created by
 * createTailoredResume from what the student accepted.
 */

export type JobLoad = { ok: true; job: TailorJob; extraction: JobExtraction; description: string } | { ok: false; status: 404 | 500; error: string };

const JOB_NOT_FOUND = "This job wasn't found. Paste the job description again.";
export const NOT_A_JD =
  "This doesn't look like a job description. Paste the job posting itself: the role, what you'd do and what they ask for.";

/** The user's own job with its stored extraction. */
export async function loadJob(userId: string, jobId: string): Promise<JobLoad> {
  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("jobs")
    .select("id, title, company, description, analysis")
    .eq("id", jobId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("job read failed", dbErrorSummary(error));
    return { ok: false, status: 500, error: "Couldn't load the job. Check your connection and try again." };
  }
  const analysis = StoredJobAnalysisSchema.safeParse(row?.analysis);
  if (!row || !analysis.success) return { ok: false, status: 404, error: JOB_NOT_FOUND };
  // Jobs extracted before grounding existed may hold a phrase their JD doesn't say: dropped here too.
  const extraction = groundExtraction(analysis.data.extraction, row.description).extraction;
  return { ok: true, job: { id: row.id, title: row.title, company: row.company }, extraction, description: row.description };
}

export type MatchRunResult =
  | { ok: true; job: TailorJob; extraction: JobExtraction; reused: boolean }
  | { ok: false; error: string; code: string };

const clip = (text: string | null | undefined, max: number) => {
  const t = text?.trim();
  return t ? t.slice(0, max).trim() : null;
};

/**
 * Match step: the JD's extraction, from the user's saved job for the same JD
 * (normalized hash; no AI call, nothing counted) when it was made by the
 * current prompt version, or from jobMatchTask (metered as job_match; an
 * older extraction of the same JD is replaced). A text the model says isn't a JD is not stored, but counts.
 */
export async function runJobMatch({
  userId,
  input,
  signal,
  onStep,
}: {
  userId: string;
  /** Validated with JobInputSchema (trimmed; empty title/company are undefined). */
  input: { description: string; title?: string; company?: string };
  signal?: AbortSignal;
  onStep?: (step: AnalysisStep) => void;
}): Promise<MatchRunResult> {
  const supabase = await createClient();
  const hash = jdHash(input.description);
  const { data: existing, error: readError } = await supabase
    .from("jobs")
    .select("id, title, company, analysis")
    .eq("user_id", userId)
    .eq("description_hash", hash)
    .maybeSingle();
  if (readError) {
    console.error("job lookup failed", readError.code);
    return { ok: false, code: "read_failed", error: "Couldn't check the job. Check your connection and try again." };
  }

  const stored = StoredJobAnalysisSchema.safeParse(existing?.analysis);
  // An extraction by an older prompt version is made again (and replaces it): no reuse.
  if (existing && stored.success && stored.data.promptVersion >= jobMatchTask.version) {
    // Same JD = same job: reuse it at no cost. A newly typed title or company replaces the saved one.
    const title = clip(input.title, 200) ?? existing.title;
    const company = input.company !== undefined ? clip(input.company, 150) : existing.company;
    if (title !== existing.title || company !== existing.company) {
      const { error } = await supabase.from("jobs").update({ title, company }).eq("id", existing.id).eq("user_id", userId);
      if (error) console.error("job relabel failed", dbErrorSummary(error));
    }
    return { ok: true, job: { id: existing.id, title, company }, extraction: groundExtraction(stored.data.extraction, input.description).extraction, reused: true };
  }

  let outcome!: MatchRunResult;
  let writeFailure: unknown;
  async function saveMatch(extraction: JobExtraction): Promise<MatchRunResult> {
    // Counted (the model answered), but nothing to store or score.
    if (!extraction.isJobDescription) return { ok: false, code: "not_a_jd", error: NOT_A_JD };

    const analysis: StoredJobAnalysis = { v: 1, extraction, promptVersion: jobMatchTask.version, createdAt: new Date().toISOString() };
    const company = clip(input.company, 150) ?? clip(extraction.company, 150);
    // Never "Untitled job": the typed title, the JD's role, else a stand-in that jobRole() reads as no role.
    const title = storedJobTitle(clip(input.title, 200), clip(extraction.role, 200), company);
    const row = { title, company, description: input.description, description_hash: hash, analysis };

    const saved = existing
      ? await supabase.from("jobs").update(row).eq("id", existing.id).eq("user_id", userId).select("id").single()
      : await supabase.from("jobs").insert({ user_id: userId, ...row }).select("id").single();
    if (saved.error || !saved.data) {
      writeFailure = saved;
      if (saved.error) console.error("job store failed", dbErrorSummary(saved.error));
      const full = saved.error?.message?.includes("Job limit");
      return {
        ok: false,
        code: full ? "job_limit" : "store_failed",
        error: full
          ? "You've saved 200 jobs. Delete tailored resumes you don't need, then try again."
          : "Couldn't save the job. Check your connection and try again.",
      };
    }
    onStep?.("stored");
    return { ok: true, job: { id: saved.data.id, title, company }, extraction, reused: false };
  }

  try {
    await runAi(jobMatchTask, { description: input.description, title: input.title, company: input.company }, {
      signal,
      onProgress: (step) => onStep?.(step === "reserved" ? "started" : step === "answered" ? "answered" : "checked"),
      persist: async (result) => {
        // Only terms the JD really contains: the model must copy, never add ("feedback orientation").
        const grounded = groundExtraction(result.data, input.description);
        if (grounded.dropped > 0) console.info("job match dropped terms not in the JD", grounded.dropped);
        outcome = await saveMatch(grounded.extraction);
        if (!outcome.ok && outcome.code !== "not_a_jd") throw writeFailure;
      },
    });
    return outcome;
  } catch (error) {
    if (outcome && !outcome.ok && outcome.code !== "not_a_jd") return outcome;
    const code = aiErrorCode(error);
    if (code === "ai:cancelled") console.info("job match cancelled");
    else console.error("job match failed", code, aiErrorAttempts(error));
    return { ok: false, code, error: aiErrorMessage(error, nextMonthlyReset(new Date())) };
  }

}

export type ProposalsRunResult =
  | { ok: true; usageId: string; suggestions: StoredSuggestion[]; dropped: number; dropReasons: DropReasons; debug?: ProposalsDebug }
  | { ok: false; error: string; code: string };

/**
 * Tailor step: AI proposals for this job (metered as tailoring: 1 of the
 * month's tailorings), through the tailoring post-filter, plus reorders
 * computed in code (free, always the same). Nothing is stored: the page keeps
 * them until the student saves the tailored copy.
 */
export async function runTailoringProposals({
  resume,
  extraction,
  signal,
  onStep,
  debug = false,
}: {
  resume: Resume;
  extraction: JobExtraction;
  signal?: AbortSignal;
  onStep?: (step: AnalysisStep) => void;
  /** Dev server only: return the rejected proposals with their reasons (content; never logged). */
  debug?: boolean;
}): Promise<ProposalsRunResult> {
  try {
    const result = await runAi(resumeTailoringTask, { resume, extraction }, {
      signal,
      onProgress: (step) => onStep?.(step === "reserved" ? "started" : step === "answered" ? "answered" : "checked"),
      // Filter, then ONE repair round for what the filter rejected (same reservation, never an extra tailoring).
      postProcess: async (output: TailoringTaskOutput, { followUp }) => {
        const repaired = await tailorWithRepair(resume, extraction, output, followUp, { collectRejected: debug });
        return { data: repaired, droppedSuggestions: repaired.final.droppedSuggestions };
      },
    });
    const { final, repair, rejectedRepairs } = result.data;
    const { suggestions, dropReasons, droppedSuggestions, invalidTargets, neverInventChecks, rejected } = final;
    // Counts only, never content.
    if (droppedSuggestions || dropReasons.unverifiedOutcome || repair.sent) {
      console.info("tailoring dropped suggestions", dropReasons, "invalid targets", invalidTargets, "never-invent checks", neverInventChecks, "repair", repair);
    }
    return {
      ok: true,
      usageId: result.usageId,
      suggestions: [...suggestions, ...tailoringReorders(resume, extraction), ...tailoringWording(resume, extraction)],
      dropped: droppedSuggestions,
      dropReasons,
      ...(debug ? { debug: debugList([...rejected, ...rejectedRepairs.map((r) => ({ ...r, round: 2 as const }))], droppedSuggestions) } : {}),
    };
  } catch (error) {
    const code = aiErrorCode(error);
    if (code === "ai:cancelled") console.info("tailoring cancelled");
    else console.error("tailoring failed", code, aiErrorAttempts(error));
    return { ok: false, code, error: aiErrorMessage(error, nextMonthlyReset(new Date())) };
  }
}

const clip600 = (t: string | null) => (t === null ? null : t.slice(0, 600));

const clipTerms = (terms: readonly string[]) => terms.slice(0, 20).map((t) => t.slice(0, 600));

/** The dev-only rejected list, clipped to what ProposalsDebugSchema accepts. */
function debugList(rejected: Array<ReturnType<typeof postFilterTailoring>["rejected"][number] & { round?: 1 | 2 }>, dropped: number): ProposalsDebug {
  return {
    rejected: rejected.slice(0, 40).map((r) => ({
      ...r,
      round: r.round ?? 1,
      terms: clipTerms(r.terms),
      checks: r.checks.slice(0, 20).map((c) => ({ reason: c.reason, terms: clipTerms(c.terms) })),
      before: clip600(r.before),
      after: clip600(r.after),
    })),
    wireDropped: Math.max(0, dropped - rejected.filter((r) => r.round !== 2).length),
  };
}

/** A tailored copy's job title and company, for its PDF file name (undefined when unknown). */
export async function loadJobLabel(userId: string, jobId: string): Promise<{ role: string | null; company: string | null } | undefined> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("jobs").select("title, company").eq("id", jobId).eq("user_id", userId).maybeSingle();
  if (error) console.error("job label read failed", dbErrorSummary(error));
  return data ? { role: jobRole(data), company: data.company } : undefined;
}
