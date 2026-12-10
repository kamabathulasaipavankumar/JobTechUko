-- Step 2.5 (tailoring), part 1 of 2: the `job_match` AI feature.
--
-- Tailoring is two AI calls. "Match" reads only the job description (JD) and
-- extracts its role, skills and keywords; "Tailor" proposes changes to the
-- resume. Only Tailor costs one of the plan's monthly tailorings. Match is
-- `job_match`: no monthly quota, at most `plans.hourly_job_matches` per user
-- per hour (next migration), plus the existing per-user daily cap and the
-- global daily cap.
--
-- Its own migration because a new enum value can't be used in the same
-- transaction that adds it (the next migration's reserve_usage compares
-- against it).
--
-- Rollback: Postgres can't drop an enum value. To undo, leave the value in
-- place (nothing uses it once the app code is reverted), or recreate the type
-- without it after deleting every ai_usage row with feature = 'job_match'.

alter type public.ai_feature add value if not exists 'job_match';
