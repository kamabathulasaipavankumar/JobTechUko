-- Application email (docs/application-email.md, Phase 2).
--
-- 1. resumes.application_email: the draft email for a tailored copy
--    (ApplicationEmailSchema in @jobtechuko/shared). Metadata like `analysis`
--    and `card`: autosave never writes it, and it doesn't bump updated_at (the
--    trigger only watches data, title and template_id). No "copies only" rule
--    here: deleting a job empties job_id on its copies, which would then fail
--    such a check. The route checks that the resume is a tailored copy.
-- 2. ai_usage.resource_id: which resume a call is about (null for every
--    existing feature). No foreign key: usage history outlives resumes.
--    A partial unique index allows one pending call per (user, feature, resource).
-- 3. reserve_usage gains p_resource (default null): copied from
--    20261215065413_enforce_current_ai_consent.sql with three changes, marked
--    NEW: the in_progress check (before any credit change), the credit
--    deduction and the insert in one exception block, and resource_id in the
--    insert. Callers that don't pass p_resource behave exactly as before.
--
-- Rollback (if ever needed):
--   drop function public.reserve_usage(uuid, public.ai_feature, int, timestamptz, boolean, uuid);
--   -- then re-run the function from 20261215065413 and its revoke/grant
--   drop index public.ai_usage_one_pending_per_resource;
--   alter table public.ai_usage drop column resource_id;
--   alter table public.resumes drop column application_email;

-- 1. The draft
alter table public.resumes
  add column application_email jsonb
    check (
      application_email is null
      or coalesce(
        jsonb_typeof(application_email) = 'object'
        and jsonb_typeof(application_email -> 'v') = 'number'
        and octet_length(application_email::text) <= 8192,
        false
      )
    );

comment on column public.resumes.application_email is
  'Draft application email for a tailored copy (ApplicationEmailSchema). Metadata: never written by autosave, never bumps updated_at.';

-- 2. Which resource a usage row is about
alter table public.ai_usage add column resource_id uuid;

comment on column public.ai_usage.resource_id is
  'The resume (or other object) a call is about, for one-call-at-a-time features. Null for the others. No FK: usage outlives resumes.';

create unique index ai_usage_one_pending_per_resource
  on public.ai_usage (user_id, feature, resource_id)
  where status = 'pending' and resource_id is not null;

-- 3. reserve_usage with p_resource. Dropped first: adding a parameter would
--    otherwise create a second overload, and PostgREST couldn't choose.
drop function public.reserve_usage(uuid, public.ai_feature, int, timestamptz, boolean);

-- Keep in sync with CURRENT_CONSENT_VERSION. Save failures still consume safety caps.
create function public.reserve_usage(
  p_user uuid,
  p_feature public.ai_feature,
  p_global_daily_cap int,
  p_now timestamptz default now(),
  p_counts_toward_global boolean default true,
  p_resource uuid default null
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
  if v_consent is distinct from '2026-12-14' then
    return jsonb_build_object('ok', false, 'reason', 'consent_required');
  end if;

  -- NEW: one call at a time per resource (e.g. one application email per tailored copy).
  -- Checked before ANY credit change (the expiry refund below included): a refused
  -- call changes nothing. Under the profile lock, so a concurrent second call for the
  -- same resource waits for the first to commit, then sees its pending row here.
  if p_resource is not null and exists (
    select 1
      from public.ai_usage u
     where u.user_id = p_user
       and u.feature = p_feature
       and u.resource_id = p_resource
       and u.status = 'pending'
       and u.created_at >= v_fresh
  ) then
    return jsonb_build_object('ok', false, 'reason', 'in_progress');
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
    -- Cancelled calls and failed saves still use the hourly limit.
    select count(*) into v_used
      from public.ai_usage u
     where u.user_id = p_user
       and u.feature = 'job_match'
       and u.created_at > p_now - interval '1 hour'
       and u.created_at <= p_now
       and (u.status = 'succeeded'
            or (u.status = 'pending' and u.created_at >= v_fresh)
            or (u.status = 'refunded' and u.error in ('cancelled', 'save_failed')));
    if v_used >= v_plan.hourly_job_matches then
      return jsonb_build_object('ok', false, 'reason', 'hourly_limit');
    end if;
    v_source := 'unmetered';
  else
    v_source := 'unmetered'; -- health_check: no feature quota, still capped below
  end if;

  -- 3. The per-user daily cap includes cancellations and failed saves.
  select count(*) into v_used
    from public.ai_usage u
   where u.user_id = p_user
     and u.period_day = v_day
     and (u.status = 'succeeded'
          or (u.status = 'pending' and u.created_at >= v_fresh)
          or (u.status = 'refunded' and u.error in ('cancelled', 'save_failed')));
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
       and (u.status = 'succeeded'
            or (u.status = 'pending' and u.created_at >= v_fresh)
            or (u.status = 'refunded' and u.error = 'save_failed'));
    if v_used >= p_global_daily_cap then
      return jsonb_build_object('ok', false, 'reason', 'global_cap');
    end if;
  end if;

  -- All checks passed: take the top-up credit (if any) and record the reservation.
  -- NEW: both in one block. If the insert hits ai_usage_one_pending_per_resource
  -- (a second pending call for the same resource), the block's subtransaction
  -- rolls back the credit too, and the call is refused as in_progress.
  begin
    if v_source = 'topup' then
      update public.profiles set credits = credits - 1 where id = p_user;
    end if;

    insert into public.ai_usage (user_id, feature, status, source, period_month, period_day, created_at, counts_toward_global, resource_id)
    values (p_user, p_feature, 'pending', v_source, v_month, v_day, p_now, v_global, p_resource)
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'reason', 'in_progress');
  end;

  return jsonb_build_object('ok', true, 'id', v_id, 'source', v_source);
end;
$$;

revoke execute on function public.reserve_usage(uuid, public.ai_feature, int, timestamptz, boolean, uuid) from public, anon, authenticated;
grant execute on function public.reserve_usage(uuid, public.ai_feature, int, timestamptz, boolean, uuid) to service_role;
