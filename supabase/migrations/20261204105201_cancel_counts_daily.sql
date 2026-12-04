-- ---------------------------------------------------------------------------
-- Cancelled AI calls count toward the per-user daily safety cap (Step 2.4b).
--
-- A user can now cancel an analysis while it runs. The call is refunded with
-- error code 'cancelled', so it costs no monthly quota or top-up credit. But
-- the model may already have been called, so start/cancel loops could burn
-- the provider's rate limit for everyone. Step 3 (the per-user daily cap
-- across all features) therefore also counts today's refunded rows whose
-- error is 'cancelled'.
--
-- Unchanged: the monthly quota (steps 1-2), the daily chat limit and the
-- global daily cap still count only succeeded and fresh pending rows. Other
-- refunds (provider errors, invalid output, ...) don't count anywhere: those
-- are our failures, not the user's. refund_usage is executable only by the
-- service role, so the 'cancelled' code can't be written by users.
--
-- Same signature, so the existing grants (service_role only) are kept; they
-- are restated below anyway.
-- ---------------------------------------------------------------------------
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
