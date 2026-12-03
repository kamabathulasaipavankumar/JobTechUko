-- Step 2.3: resume analysis storage, ATS score, internal test plan,
-- calls that don't count toward the global daily cap, dropped-suggestion metric.
-- See docs/requirements.md §5 and the Step 2.3 plan.

-- ---------------------------------------------------------------------------
-- resumes: latest AI analysis + content hash, and the rule-based ATS score.
-- `data` stays the only resume content; the analysis is metadata about it.
-- ---------------------------------------------------------------------------
alter table public.resumes
  add column analysis jsonb
    check (analysis is null or (jsonb_typeof(analysis) = 'object' and octet_length(analysis::text) <= 65536)),
  add column analysis_hash text check (char_length(analysis_hash) <= 64),
  add column analyzed_at timestamptz,
  -- Rule-based score (0-100) written by saveResumeData, so the dashboard
  -- can show it without selecting `data`.
  add column ats_score smallint check (ats_score between 0 and 100);

-- Existing RLS and grants on resumes apply (users update only their own rows).

-- ---------------------------------------------------------------------------
-- plans: whether usage counts toward the global daily cap.
-- `internal` is for the dedicated e2e/test accounts only; never assigned at
-- sign-up (the profiles.plan_id default stays 'free').
-- ---------------------------------------------------------------------------
alter table public.plans
  add column counts_toward_global boolean not null default true;

insert into public.plans
  (id, name, monthly_tailorings, monthly_analyses, monthly_cover_letters, monthly_imports,
   daily_chat_messages, daily_ai_calls, counts_toward_global)
values
  ('internal', 'Internal (testing)', 1000, 1000, 1000, 1000, 1000, 2000, false);

-- ---------------------------------------------------------------------------
-- ai_usage: did this call count toward the global cap? How many AI
-- suggestions did the never-invent post-filter drop? (A number only.)
-- ---------------------------------------------------------------------------
alter table public.ai_usage
  add column counts_toward_global boolean not null default true,
  add column dropped_suggestions smallint check (dropped_suggestions >= 0);

create index ai_usage_global_day_idx on public.ai_usage (period_day) where counts_toward_global;

-- ---------------------------------------------------------------------------
-- reserve_usage: new p_counts_toward_global (false for fake-provider calls).
-- A call counts toward (and is limited by) the global daily cap only when
-- the caller says so AND the user's plan counts. Everything else unchanged.
-- ---------------------------------------------------------------------------
drop function public.reserve_usage(uuid, public.ai_feature, int, timestamptz);

create function public.reserve_usage(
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
  else
    v_source := 'unmetered'; -- health_check: no feature quota, still capped below
  end if;

  -- 3. Per-user daily safety cap across all features.
  select count(*) into v_used
    from public.ai_usage u
   where u.user_id = p_user
     and u.period_day = v_day
     and (u.status = 'succeeded' or (u.status = 'pending' and u.created_at >= v_fresh));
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

-- ---------------------------------------------------------------------------
-- complete_usage: also records how many suggestions the post-filter dropped.
-- ---------------------------------------------------------------------------
drop function public.complete_usage(uuid, text, text, int, int, int);

create function public.complete_usage(
  p_id uuid,
  p_provider text,
  p_model text,
  p_input_tokens int,
  p_output_tokens int,
  p_latency_ms int,
  p_dropped_suggestions int default null
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.ai_usage
     set status = 'succeeded',
         provider = left(p_provider, 40),
         model = left(p_model, 100),
         input_tokens = greatest(p_input_tokens, 0),
         output_tokens = greatest(p_output_tokens, 0),
         latency_ms = greatest(p_latency_ms, 0),
         dropped_suggestions = case when p_dropped_suggestions is null then null
                                    else least(greatest(p_dropped_suggestions, 0), 32767) end,
         settled_at = now()
   where id = p_id
     and status = 'pending';
  return found;
end;
$$;

-- Server-only, as before: callable with the secret key (service_role), never by users.
revoke execute on function public.reserve_usage(uuid, public.ai_feature, int, timestamptz, boolean) from public, anon, authenticated;
revoke execute on function public.complete_usage(uuid, text, text, int, int, int, int) from public, anon, authenticated;
grant execute on function public.reserve_usage(uuid, public.ai_feature, int, timestamptz, boolean) to service_role;
grant execute on function public.complete_usage(uuid, text, text, int, int, int, int) to service_role;
