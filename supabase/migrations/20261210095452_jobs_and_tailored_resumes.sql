-- Step 2.5 (tailoring), part 2 of 2: jobs, tailored resumes and their limits.
--
-- 1. public.jobs: one row per job description (JD) a user tailored to. Same
--    JD = same job: `description_hash` (the app's jdHash() of the lowercased,
--    whitespace-collapsed text) is unique per user, so a second tailoring for
--    the same JD, from any base resume, reuses the row and its saved
--    extraction (`analysis`) at no AI cost. Owner-only (RLS). 200 per user.
-- 2. resumes: `job_id` and `base_resume_id` mark a tailored copy (a NEW row
--    copied from a base resume; tailoring never writes the base), `tailoring`
--    holds its match scores and the base's content hash at tailoring time, and
--    `content_hash` (every resume) is the app's hashResumeContent(data), so the
--    dashboard can say "Base updated since tailoring" without reading `data`.
--    Both links must point at the same user's rows (trigger).
-- 3. Resume caps (B7): 50 base resumes and 200 tailored copies per user,
--    replacing the single 50 cap. Also checked when job_id changes, so a row
--    can't move between the pools to dodge a cap.
-- 4. plans.hourly_job_matches and reserve_usage: `job_match` (added by the
--    previous migration) is unmetered monthly but limited per hour.
--
-- content_hash backfill: done by the app, not here (the hash is a JS function
-- of canonical JSON that SQL can't reproduce exactly). Every write of `data`
-- sets it; creating a tailored copy sets the base's hash (it reads the base
-- anyway); the dashboard fills it for older rows when it rebuilds their card.
-- So every base that HAS a tailored copy has a hash from the moment the copy
-- exists, and "Base updated since tailoring" is exact from day one. Rows
-- without a hash simply never show that note.
--
-- Rollback (if this must be undone before any tailored copy exists):
--   drop trigger resumes_same_owner_links on public.resumes;
--   drop function public.check_resume_links();
--   alter table public.resumes drop column job_id, drop column base_resume_id,
--     drop column tailoring, drop column content_hash;
--   drop table public.jobs;  -- cascades its policies, trigger and index
--   drop function public.enforce_job_limit();
--   restore enforce_resume_limit() and its insert-only trigger from
--     20261202051525_limits_and_hardening.sql;
--   restore reserve_usage() from 20261204105201_cancel_counts_daily.sql;
--   alter table public.plans drop column hourly_job_matches;
-- Tailored copies would then become ordinary resumes (their data is kept).

-- ---------------------------------------------------------------------------
-- 1. jobs
-- ---------------------------------------------------------------------------
create table public.jobs (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 200),
  company          text check (char_length(company) between 1 and 150),
  -- The JD as pasted (trimmed). JD_MIN_CHARS / JD_MAX_CHARS in shared.
  description      text not null check (char_length(description) between 300 and 15000),
  description_hash text not null check (description_hash ~ '^[0-9a-f]{14}$'),
  -- StoredJobAnalysisSchema (the Match step's extraction); null until extracted.
  analysis         jsonb check (
                     analysis is null
                     or coalesce(jsonb_typeof(analysis) = 'object' and octet_length(analysis::text) <= 65536, false)
                   ),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  constraint jobs_user_description_unique unique (user_id, description_hash)
);

create trigger jobs_set_updated_at
  before update on public.jobs
  for each row execute function public.set_updated_at();

alter table public.jobs enable row level security;

create policy "Users can view their own jobs"
  on public.jobs for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "Users can create their own jobs"
  on public.jobs for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Users can update their own jobs"
  on public.jobs for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Users can delete their own jobs"
  on public.jobs for delete to authenticated
  using ((select auth.uid()) = user_id);

revoke all on table public.jobs from anon, authenticated;
grant select, delete on table public.jobs to authenticated;
grant insert (user_id, title, company, description, description_hash, analysis) on table public.jobs to authenticated;
grant update (title, company, description, description_hash, analysis) on table public.jobs to authenticated;

-- At most 200 jobs per user (like enforce_resume_limit).
create or replace function public.enforce_job_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.jobs where user_id = new.user_id) >= 200 then
    raise exception 'Job limit reached (200 per account)'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger jobs_enforce_limit
  before insert on public.jobs
  for each row execute function public.enforce_job_limit();

-- ---------------------------------------------------------------------------
-- 2. resumes: tailored copies
-- ---------------------------------------------------------------------------
alter table public.resumes
  add column job_id uuid references public.jobs (id) on delete set null,
  add column base_resume_id uuid references public.resumes (id) on delete set null,
  add column tailoring jsonb
    check (
      tailoring is null
      or coalesce(
        jsonb_typeof(tailoring) = 'object'
        and jsonb_typeof(tailoring -> 'v') = 'number'
        and octet_length(tailoring::text) <= 8192,
        false
      )
    ),
  add column content_hash text check (content_hash ~ '^[0-9a-f]{14}$'),
  add constraint resumes_base_not_self check (base_resume_id is distinct from id);

create index resumes_job_id_idx on public.resumes (job_id) where job_id is not null;
create index resumes_base_resume_id_idx on public.resumes (base_resume_id) where base_resume_id is not null;

-- A foreign key alone would accept another user's job or resume id (FK checks
-- ignore RLS). This checks the owner explicitly, as the caller (RLS hides
-- other users' rows anyway).
create or replace function public.check_resume_links()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.job_id is not null
     and not exists (select 1 from public.jobs j where j.id = new.job_id and j.user_id = new.user_id) then
    raise exception 'Job not found' using errcode = 'foreign_key_violation';
  end if;
  if new.base_resume_id is not null
     and not exists (select 1 from public.resumes r where r.id = new.base_resume_id and r.user_id = new.user_id) then
    raise exception 'Base resume not found' using errcode = 'foreign_key_violation';
  end if;
  return new;
end;
$$;

create trigger resumes_same_owner_links
  before insert or update of job_id, base_resume_id, user_id on public.resumes
  for each row execute function public.check_resume_links();

-- ---------------------------------------------------------------------------
-- 3. Resume caps: 50 base resumes + 200 tailored copies (B7)
-- ---------------------------------------------------------------------------
create or replace function public.enforce_resume_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    -- An update that keeps the row in the same pool needs no check.
    if (old.job_id is null) = (new.job_id is null) then
      return new;
    end if;
    -- Deleting a job sets job_id to null on its copies (on delete set null),
    -- which runs from the foreign key's own trigger (depth > 1). That must
    -- never fail (it would block deleting a job or an account); the copies
    -- simply become base resumes. A user's own update runs at depth 1.
    if pg_trigger_depth() > 1 then
      return new;
    end if;
  end if;
  if new.job_id is null then
    if (select count(*) from public.resumes
         where user_id = new.user_id and job_id is null and id <> new.id) >= 50 then
      raise exception 'Resume limit reached (50 per account)'
        using errcode = 'check_violation';
    end if;
  elsif (select count(*) from public.resumes
          where user_id = new.user_id and job_id is not null and id <> new.id) >= 200 then
    raise exception 'Tailored resume limit reached (200 per account)'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

drop trigger if exists resumes_enforce_limit on public.resumes;
create trigger resumes_enforce_limit
  before insert or update of job_id on public.resumes
  for each row execute function public.enforce_resume_limit();

-- ---------------------------------------------------------------------------
-- 4. job_match: at most N per user per hour
-- ---------------------------------------------------------------------------
alter table public.plans
  add column hourly_job_matches int not null default 10 check (hourly_job_matches >= 0);

-- The internal (e2e) plan runs Match many times per hour.
update public.plans set hourly_job_matches = 1000 where id = 'internal';

-- Same as 20261204105201_cancel_counts_daily.sql, plus the job_match branch
-- (marked NEW). Same signature, so the service-role-only grants are kept;
-- they are restated below anyway.
create or replace function public.reserve_usage(
  p_user uuid,
  p_feature public.ai_feature,
  p_global_daily_cap int,
  p_now timestamptz default now(),
  p_counts_toward_global boolean default true
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_plan_id   text;
  v_credits   int;
  v_consent   text;
  v_plan      public.plans%rowtype;
  v_month     date := public.ist_month_start(p_now);
  v_day       date := public.ist_day(p_now);
  v_fresh     timestamptz := p_now - interval '15 minutes';
  v_limit     int;
  v_used      int;
  v_source    text;
  v_restored  int;
  v_global    boolean;
  v_id        uuid;
begin
  -- Row lock: reservations for the same user run one at a time.
  select p.plan_id, p.credits, p.consent_version
    into v_plan_id, v_credits, v_consent
    from public.profiles p
   where p.id = p_user
     for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'no_profile');
  end if;
  if v_consent is null then
    return jsonb_build_object('ok', false, 'reason', 'consent_required');
  end if;

  -- Expire abandoned pending rows (server died mid-call) and give back any top-up credit they held.
  with expired as (
    update public.ai_usage u
       set status = 'failed', error = 'expired', settled_at = p_now
     where u.user_id = p_user
       and u.status = 'pending'
       and u.created_at < v_fresh
    returning u.source
  )
  select count(*) filter (where source = 'topup') into v_restored from expired;
  if v_restored > 0 then
    update public.profiles set credits = credits + v_restored where id = p_user;
    v_credits := v_credits + v_restored;
  end if;

  select * into v_plan from public.plans where id = v_plan_id;
  v_global := coalesce(p_counts_toward_global, true) and v_plan.counts_toward_global;

  -- 1-2. Plan quota, then top-up credits (monthly features); chat has a daily limit.
  if p_feature in ('tailoring', 'analysis', 'cover_letter', 'import') then
    v_limit := case p_feature
      when 'tailoring' then v_plan.monthly_tailorings
      when 'analysis' then v_plan.monthly_analyses
      when 'cover_letter' then v_plan.monthly_cover_letters
      when 'import' then v_plan.monthly_imports
    end;
    select count(*) into v_used
      from public.ai_usage u
     where u.user_id = p_user
       and u.feature = p_feature
       and u.period_month = v_month
       and (u.status = 'succeeded' or (u.status = 'pending' and u.created_at >= v_fresh));
    if v_used < v_limit then
      v_source := 'plan';
    elsif v_credits > 0 then
      v_source := 'topup';
    else
      return jsonb_build_object('ok', false, 'reason', 'quota_exhausted');
    end if;
  elsif p_feature = 'chat' then
    select count(*) into v_used
      from public.ai_usage u
     where u.user_id = p_user
       and u.feature = 'chat'
       and u.period_day = v_day
       and (u.status = 'succeeded' or (u.status = 'pending' and u.created_at >= v_fresh));
    if v_used >= v_plan.daily_chat_messages then
      return jsonb_build_object('ok', false, 'reason', 'daily_limit');
    end if;
    v_source := 'plan';
  elsif p_feature = 'job_match' then
    -- NEW: no monthly quota; at most hourly_job_matches in the last hour.
    -- Cancelled calls count (the model may have been called), as in step 3.
    select count(*) into v_used
      from public.ai_usage u
     where u.user_id = p_user
       and u.feature = 'job_match'
       and u.created_at > p_now - interval '1 hour'
       and u.created_at <= p_now
       and (u.status = 'succeeded'
            or (u.status = 'pending' and u.created_at >= v_fresh)
            or (u.status = 'refunded' and u.error = 'cancelled'));
    if v_used >= v_plan.hourly_job_matches then
      return jsonb_build_object('ok', false, 'reason', 'hourly_limit');
    end if;
    v_source := 'unmetered';
  else
    v_source := 'unmetered'; -- health_check: no feature quota, still capped below
  end if;

  -- 3. Per-user daily safety cap across all features. Calls the user cancelled
  --    (refunded with error 'cancelled') count here too, so start/cancel loops
  --    are bounded; they still cost no monthly quota.
  select count(*) into v_used
    from public.ai_usage u
   where u.user_id = p_user
     and u.period_day = v_day
     and (u.status = 'succeeded'
          or (u.status = 'pending' and u.created_at >= v_fresh)
          or (u.status = 'refunded' and u.error = 'cancelled'));
  if v_used >= v_plan.daily_ai_calls then
    return jsonb_build_object('ok', false, 'reason', 'user_daily_cap');
  end if;

  -- 4. Global daily cap (all users), only for calls that count toward it.
  --    Null or <= 0 means AI is off for counting calls.
  if v_global then
    if p_global_daily_cap is null or p_global_daily_cap <= 0 then
      return jsonb_build_object('ok', false, 'reason', 'global_cap');
    end if;
    perform pg_advisory_xact_lock(hashtext('resumora.ai_usage.global'));
    select count(*) into v_used
      from public.ai_usage u
     where u.period_day = v_day
       and u.counts_toward_global
       and (u.status = 'succeeded' or (u.status = 'pending' and u.created_at >= v_fresh));
    if v_used >= p_global_daily_cap then
      return jsonb_build_object('ok', false, 'reason', 'global_cap');
    end if;
  end if;

  -- All checks passed: take the top-up credit (if any) and record the reservation.
  if v_source = 'topup' then
    update public.profiles set credits = credits - 1 where id = p_user;
  end if;

  insert into public.ai_usage (user_id, feature, status, source, period_month, period_day, created_at, counts_toward_global)
  values (p_user, p_feature, 'pending', v_source, v_month, v_day, p_now, v_global)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'source', v_source);
end;
$$;

revoke execute on function public.reserve_usage(uuid, public.ai_feature, int, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.reserve_usage(uuid, public.ai_feature, int, timestamptz, boolean) to service_role;
