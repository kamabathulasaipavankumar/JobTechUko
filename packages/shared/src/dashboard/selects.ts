/**
 * PostgREST selects with embedded relations, shared by the web app and the
 * database tests (packages/db-tests runs each one through PostgREST on the
 * local stack, so a relationship PostgREST can't resolve fails there, not in
 * e2e). Embed only many-to-one relations to another table, hinted by table
 * name (`job:jobs(…)`); never a self-reference (resumes → resumes): PostgREST
 * doesn't resolve `resumes!resumes_base_resume_id_fkey` (PGRST200), so a
 * base resume is read in a second query by id.
 */

/** The dashboard's resume list: card metadata, a tailored copy's job and its base id. Never `data`. */
export const RESUME_LIST_SELECT =
  "id, title, updated_at, ats_score, card, page_breaks, tailoring, base_resume_id, job:jobs(id, title, company)" as const;

/** The bases of tailored copies on a dashboard page (by id, second query). */
export const BASE_RESUME_REF_SELECT = "id, title, content_hash" as const;

/** A base resume's tailored copies, for the editor's Tailoring mode. Never `data`. */
export const TAILORED_COPIES_SELECT = "id, title, updated_at, tailoring, job_id, job:jobs(title, company)" as const;
