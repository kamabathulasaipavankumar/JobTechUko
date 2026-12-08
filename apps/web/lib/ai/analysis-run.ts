import "server-only";
import { resumeAnalysisTask } from "@resumora/ai";
import {
  ResumeIdSchema,
  StoredAnalysisSchema,
  hashResumeContent,
  nextMonthlyReset,
  parseStoredResume,
  type AnalysisResult,
  type AnalysisStep,
  type InvalidTargetCounts,
  type Resume,
  type StoredAnalysis,
} from "@resumora/shared";
import { addInvalidTargets, filterSuggestions, totalDropped } from "@/lib/ai/analysis";
import { aiErrorAttempts, aiErrorCode, aiErrorMessage } from "@/lib/ai/messages";
import { runAi } from "@/lib/ai/run";
import { createClient } from "@/lib/supabase/server";

export type AnalysisLoad =
  | { ok: true; id: string; resume: Resume }
  | { ok: false; status: 404 | 422 | 500; error: string };

export type AnalysisRunResult = { ok: true; analysis: StoredAnalysis } | { ok: false; error: string; code: string };

/**
 * The SAVED resume to analyze (the editor flushes autosave first), owner-checked
 * on top of RLS. Called after getApiUser()/getCurrentUser().
 */
export async function loadResumeForAnalysis(userId: string, id: string): Promise<AnalysisLoad> {
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) return { ok: false, status: 404, error: "Resume not found." };

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .from("resumes")
    .select("data")
    .eq("id", parsedId.data)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) {
    console.error("analysis read failed", error.code);
    return { ok: false, status: 500, error: "Couldn't load your resume. Check your connection and try again." };
  }
  if (!row) return { ok: false, status: 404, error: "Resume not found. It may have been deleted." };

  const parsed = parseStoredResume(row.data);
  if (!parsed.success) return { ok: false, status: 422, error: "This resume's saved data couldn't be read." };
  return { ok: true, id: parsedId.data, resume: parsed.data };
}

/**
 * "Get AI feedback", using the analysis quota:
 * reserve -> model -> validate -> post-filter -> complete, or refund (runAi).
 * - `signal` (the request's): Cancel before the model answers refunds with
 *   code "cancelled" (no monthly quota; counts toward the daily cap).
 * - `onStep` reports REAL progress: started, answered, checked, stored.
 * - The post-filter cuts outcome clauses the resume doesn't state, and drops
 *   proposals that are stale, invalid, invent facts, add unverifiable praise
 *   or drop the student's skills, organizations or numbers; counts only (total
 *   on the usage row; per reason in the log and the stored analysis).
 * - Stores the result in resumes.analysis with the content hash it was made
 *   from. NEVER writes resumes.data (B8): accepted changes go through the
 *   editor and autosave.
 */
export async function runResumeAnalysis({
  userId,
  id,
  resume,
  signal,
  onStep,
}: {
  userId: string;
  id: string;
  resume: Resume;
  signal?: AbortSignal;
  onStep?: (step: AnalysisStep) => void;
}): Promise<AnalysisRunResult> {
  let analysis: StoredAnalysis;
  try {
    const result = await runAi(resumeAnalysisTask, { resume }, {
      signal,
      onProgress: (step) => {
        if (step === "reserved") onStep?.("started");
        else if (step === "answered") onStep?.("answered");
        else onStep?.("checked");
      },
      postProcess: ({ discarded, addedItems, ...data }: AnalysisResult & { discarded: InvalidTargetCounts; addedItems: number }) => {
        const filtered = filterSuggestions(resume, data.suggestions);
        // `discarded`: proposals that weren't usable as returned (non-editable section/field, bad shape), by reason.
        const invalidTargets = addInvalidTargets(filtered.invalidTargets, discarded);
        // `addedItems`: new items / sections the model tried to add where nothing can be added (e.g. a new achievement).
        const dropReasons = {
          ...filtered.reasons,
          invalidTarget: filtered.reasons.invalidTarget + totalDropped(discarded),
          addedItem: filtered.reasons.addedItem + addedItems,
        };
        return {
          data: { ...data, suggestions: filtered.kept, dropReasons, invalidTargets, neverInventChecks: filtered.neverInventChecks },
          // Removed suggestions only: a cut outcome clause keeps its suggestion.
          droppedSuggestions: filtered.dropped + totalDropped(discarded) + addedItems,
        };
      },
    });
    // Counts only, never content: what the post-filter removed and why.
    if (result.droppedSuggestions || result.data.dropReasons.unverifiedOutcome) {
      console.info(
        "analysis dropped suggestions",
        result.data.dropReasons,
        "invalid targets",
        result.data.invalidTargets,
        "never-invent checks",
        result.data.neverInventChecks,
      );
    }
    analysis = StoredAnalysisSchema.parse({
      version: 1,
      summary: result.data.summary,
      strengths: result.data.strengths,
      gaps: result.data.gaps,
      sections: result.data.sections,
      suggestions: result.data.suggestions,
      dropped: result.droppedSuggestions ?? 0,
      dropReasons: result.data.dropReasons,
      invalidTargets: result.data.invalidTargets,
      neverInventChecks: result.data.neverInventChecks,
      hash: hashResumeContent(resume),
      model: result.model,
      createdAt: new Date().toISOString(),
    });
  } catch (error) {
    const code = aiErrorCode(error);
    if (code === "ai:cancelled") console.info("analysis cancelled");
    else console.error("analysis failed", code, aiErrorAttempts(error));
    return { ok: false, code, error: aiErrorMessage(error, nextMonthlyReset(new Date())) };
  }

  const supabase = await createClient();
  const { error: writeError } = await supabase
    .from("resumes")
    .update({ analysis, analysis_hash: analysis.hash, analyzed_at: analysis.createdAt })
    .eq("id", id)
    .eq("user_id", userId);
  // The feedback was produced (and counted); show it even if storing it failed.
  if (writeError) console.error("analysis store failed", writeError.code);
  else onStep?.("stored");
  return { ok: true, analysis };
}
