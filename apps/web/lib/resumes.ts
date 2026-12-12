import "server-only";
import {
  DASHBOARD_PAGE_SIZE,
  RECENT_DAYS,
  RenameResumeSchema,
  ResumeIdSchema,
  BASE_RESUME_REF_SELECT,
  RESUME_LIST_SELECT,
  ResumeTailoringSchema,
  ilikeContains,
  parseStoredResume,
  readResumeCard,
  storedPageCount,
  atsBand,
  type DashboardQuery,
  type ResumeCard,
  type AtsBand,
} from "@jobtechuko/shared";
import { z } from "zod";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { resumeMetadata } from "@/lib/resume-card";
import { dbErrorSummary } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export type ResumeListItem = {
  id: string;
  title: string;
  updatedAt: string;
  atsScore: number | null;
  /** Null only when the stored resume can't be read (the card shows a plain fallback). */
  card: ResumeCard | null;
  /** From the stored page breaks, when they were measured on this exact layout; else null. */
  pages: number | null;
  /** A tailored copy (Step 2.5): its job, its base and the match; null for a base resume. */
  tailored: TailoredInfo | null;
};

export type TailoredInfo = {
  job: { id: string; title: string; company: string | null };
  /** Null when the base was deleted. */
  base: { id: string; title: string } | null;
  matchBefore: number | null;
  matchAfter: number | null;
  /** The base changed after this copy was made. */
  baseUpdated: boolean;
};

type BaseRef = { id: string; title: string; content_hash: string | null };

/** A dashboard row's tailoring details (metadata columns, the job embed and its base from a second query; never `data`). */
function tailoredInfo(
  row: { tailoring: unknown; base_resume_id: string | null; job: { id: string; title: string; company: string | null } | null },
  bases: ReadonlyMap<string, BaseRef>,
): TailoredInfo | null {
  if (!row.job) return null;
  const base = row.base_resume_id ? (bases.get(row.base_resume_id) ?? null) : null;
  const tailoring = ResumeTailoringSchema.safeParse(row.tailoring).data;
  return {
    job: { id: row.job.id, title: row.job.title, company: row.job.company },
    base: base ? { id: base.id, title: base.title } : null,
    matchBefore: tailoring?.matchBefore ?? null,
    matchAfter: tailoring?.matchAfter ?? null,
    baseUpdated: Boolean(tailoring && base?.content_hash && base.content_hash !== tailoring.baseHash),
  };
}

/**
 * The bases of the tailored copies on this page, by id: a second small query,
 * because PostgREST doesn't resolve a resumes → resumes embed (see selects.ts).
 * A failure only hides "From <base>" (logged), never the dashboard.
 */
async function loadBaseRefs(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  rows: ReadonlyArray<{ job: unknown; base_resume_id: string | null }>,
): Promise<Map<string, BaseRef>> {
  const ids = [...new Set(rows.filter((r) => r.job && r.base_resume_id).map((r) => r.base_resume_id as string))];
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase.from("resumes").select(BASE_RESUME_REF_SELECT).eq("user_id", userId).in("id", ids);
  if (error) console.error("base resumes read failed", dbErrorSummary(error));
  return new Map((data ?? []).map((b) => [b.id, b]));
}

/**
 * One page of the current user's resumes for the dashboard: searched by title,
 * filtered, sorted, at most `limit`. Never selects `data`, except to rebuild
 * missing or outdated cards (older CARD_VERSION), at most a page's worth per
 * load, written back so the next load is cheap.
 */
export async function listResumes(query: DashboardQuery): Promise<{ items: ResumeListItem[]; hasMore: boolean }> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  let request = supabase
    .from("resumes")
    .select(RESUME_LIST_SELECT)
    .eq("user_id", user.id);
  if (query.q) request = request.ilike("title", ilikeContains(query.q));
  if (query.kind === "base") request = request.is("job_id", null);
  else if (query.kind === "tailored") request = request.not("job_id", "is", null);
  if (query.filter === "recent") {
    request = request.gte("updated_at", new Date(Date.now() - RECENT_DAYS * 86_400_000).toISOString());
  } else if (query.filter === "strong") {
    // The ATS score's bands (atsBand): the one score the dashboard shows.
    request = request.gte("ats_score", 80);
  } else if (query.filter === "needs_work") {
    request = request.lt("ats_score", 60);
  }
  request =
    query.sort === "name"
      ? request.order("title", { ascending: true }).order("updated_at", { ascending: false })
      : request.order("updated_at", { ascending: false });
  const { data, error } = await request.order("id").limit(query.limit + 1);
  if (error) throw new Error(`Could not load resumes: ${dbErrorSummary(error)}`);

  const rows = data.slice(0, query.limit);
  const bases = await loadBaseRefs(supabase, user.id, rows);
  const cards = new Map(rows.map((r) => [r.id, readResumeCard(r.card)]));
  const stale = rows.filter((r) => !cards.get(r.id)).slice(0, DASHBOARD_PAGE_SIZE).map((r) => r.id);
  if (stale.length > 0) {
    for (const [id, card] of await rebuildCards(user.id, stale)) cards.set(id, card);
  }

  return {
    items: rows.map((r) => {
      const card = cards.get(r.id) ?? null;
      return {
        id: r.id,
        title: r.title,
        updatedAt: r.updated_at,
        atsScore: r.ats_score,
        card,
        pages: card ? storedPageCount(r.page_breaks, card.layoutKey) : null,
        tailored: tailoredInfo(r, bases),
      };
    }),
    hasMore: data.length > query.limit,
  };
}

/** Recomputes the cards of these rows from their data and stores them (metadata only: `updated_at` stays). */
async function rebuildCards(userId: string, ids: string[]): Promise<Map<string, ResumeCard>> {
  const supabase = await createClient();
  const built = new Map<string, ResumeCard>();
  const { data, error } = await supabase.from("resumes").select("id, data").eq("user_id", userId).in("id", ids);
  if (error) {
    console.error("rebuildCards read failed", dbErrorSummary(error));
    return built;
  }
  await Promise.all(
    data.map(async (row) => {
      const parsed = parseStoredResume(row.data);
      if (!parsed.success) return;
      // content_hash too: rows saved before it existed get it here (metadata only).
      const { card, ats_score, content_hash } = resumeMetadata(parsed.data);
      built.set(row.id, readResumeCard(card)!);
      const { error: writeError } = await supabase
        .from("resumes")
        .update({ card, ats_score, content_hash })
        .eq("id", row.id)
        .eq("user_id", userId);
      if (writeError) console.error("rebuildCards write failed", writeError.code);
    }),
  );
  return built;
}

export type DashboardStats = {
  total: number;
  /** Most recently changed resume. */
  latest: { id: string; title: string } | null;
  /** Highest strength (null until any card exists): internal, for Getting started only. */
  best: { id: string; strength: number } | null;
  /** Highest ATS score: the score the dashboard shows. */
  bestAts: { id: string; score: number } | null;
  /** Resumes per ATS band. */
  bands: Record<AtsBand, number>;
  /** Mean of the rule-based ATS scores, and the resume with the lowest one. */
  averageAts: number | null;
  lowestAts: { id: string; score: number } | null;
  placeholders: number;
  /** At least one resume has an AI analysis. */
  analyzed: boolean;
  /** Tailored copies (rows with a base resume). */
  tailored: number;
  /** The base resume to tailor first: the strongest, else the latest. */
  tailorTarget: { id: string } | null;
};

/**
 * Numbers across ALL of the user's resumes (≤ 50): reads only small fields of
 * each card (never the thumbnail or `data`). Cards from an older CARD_VERSION
 * still count until they're rebuilt.
 */
export async function getDashboardStats(): Promise<DashboardStats> {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .select(
      "id, title, updated_at, ats_score, analyzed_at, base_resume_id, strength:card->strength, placeholders:card->placeholders, v:card->v",
    )
    .eq("user_id", user.id)
    .order("updated_at", { ascending: false });
  if (error) throw new Error(`Could not load resume stats: ${dbErrorSummary(error)}`);

  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
  const stats: DashboardStats = {
    total: data.length,
    latest: data[0] ? { id: data[0].id, title: data[0].title } : null,
    best: null,
    bestAts: null,
    bands: { strong: 0, good: 0, needs_work: 0 },
    averageAts: null,
    lowestAts: null,
    placeholders: 0,
    analyzed: data.some((r) => r.analyzed_at !== null),
    tailored: data.filter((r) => r.base_resume_id !== null).length,
    tailorTarget: null,
  };
  let bestBase: { id: string; strength: number } | null = null;
  let atsSum = 0;
  let atsCount = 0;
  for (const row of data) {
    const strength = num(row.strength);
    const placeholders = num(row.placeholders) ?? 0;
    if (strength !== null && num(row.v) !== null) {
      if (!stats.best || strength > stats.best.strength) stats.best = { id: row.id, strength };
      if (row.base_resume_id === null && (!bestBase || strength > bestBase.strength)) bestBase = { id: row.id, strength };
    }
    stats.placeholders += placeholders;
    if (row.ats_score !== null) {
      stats.bands[atsBand(row.ats_score)] += 1;
      if (!stats.bestAts || row.ats_score > stats.bestAts.score) stats.bestAts = { id: row.id, score: row.ats_score };
      atsSum += row.ats_score;
      atsCount += 1;
      if (!stats.lowestAts || row.ats_score < stats.lowestAts.score) stats.lowestAts = { id: row.id, score: row.ats_score };
    }
  }
  stats.averageAts = atsCount > 0 ? Math.round(atsSum / atsCount) : null;
  const latestBase = data.find((r) => r.base_resume_id === null);
  stats.tailorTarget = bestBase ? { id: bestBase.id } : latestBase ? { id: latestBase.id } : null;
  return stats;
}

/** One resume owned by the current user, or a 404. */
export async function getResume(id: string) {
  const parsedId = ResumeIdSchema.safeParse(id);
  if (!parsedId.success) notFound();

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .select("id, title, data, template_id, updated_at, analysis, page_breaks, base_resume_id, job_id, tailoring")
    .eq("id", parsedId.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) throw new Error(`Could not load resume: ${error.message}`);
  if (!data) notFound();
  return data;
}

export type RenameResult =
  | { ok: true; title: string }
  | { ok: false; error?: string; fieldErrors?: Partial<Record<string, string[]>> };

/**
 * Renames one of the current user's resumes (dashboard dialog and the
 * editor's inline rename). Validates with RenameResumeSchema (1-200 chars,
 * as the DB checks) and filters by user_id on top of RLS.
 */
export async function renameResumeForCurrentUser(input: { id: unknown; title: unknown }): Promise<RenameResult> {
  const parsed = RenameResumeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: z.flattenError(parsed.error).fieldErrors };

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("resumes")
    .update({ title: parsed.data.title })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .select("id");

  if (error) {
    console.error("renameResume failed", dbErrorSummary(error));
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  if (data.length === 0) return { ok: false, error: "Resume not found. It may have been deleted." };
  return { ok: true, title: parsed.data.title };
}

const updatedAtFormat = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  dateStyle: "medium",
  timeStyle: "short",
});

/** Formats a timestamp in India time (servers run in UTC). */
export function formatUpdatedAt(iso: string) {
  return updatedAtFormat.format(new Date(iso));
}
