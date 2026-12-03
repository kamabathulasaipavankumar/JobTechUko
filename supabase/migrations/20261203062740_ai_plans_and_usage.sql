-- Step 2.2: plans and quotas, AI usage ledger, consent.
-- See docs/requirements.md §3 (plans and quotas) and §5 (data model).
--
-- Quotas are counted from ai_usage rows; months and days are India time
-- (Asia/Kolkata), so nothing needs a cron job to "reset".
-- Only trusted server code (the secret key / service_role) can reserve,
-- complete or refund usage. Signed-in users can read their own usage only.

-- ---------------------------------------------------------------------------
-- India-time period helpers (pure; also used by the tests)
-- ---------------------------------------------------------------------------
create or replace function public.ist_month_start(ts timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('month', ts at time zone 'Asia/Kolkata')::date;
$$;

create or replace function public.ist_day(ts timestamptz)
returns date
language sql
immutable
set search_path = ''
as $$
  select (ts at time zone 'Asia/Kolkata')::date;
$$;

-- ---------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------
create type public.ai_feature as enum (
  'tailoring',
  'analysis',
  'cover_letter',
  'import',
  'chat',
  'health_check'
);

-- pending:   reserved, call in progress (counts toward quotas for 15 minutes)
-- succeeded: completed (counts)
-- failed:    abandoned pending row (server died), expired by reserve_usage (doesn't count)
-- refunded:  the call failed or its output was invalid; quota given back (doesn't count)
create type public.ai_usage_status as enum ('pending', 'succeeded', 'failed', 'refunded');

-- ---------------------------------------------------------------------------
-- plans
-- ---------------------------------------------------------------------------
create table public.plans (
  id                     text primary key check (id ~ '^[a-z][a-z0-9_]{1,30}$'),
  name                   text not null check (char_length(name) between 1 and 50),
  monthly_tailorings     int not null check (monthly_tailorings >= 0),
  monthly_analyses       int not null check (monthly_analyses >= 0),
  monthly_cover_letters  int not null check (monthly_cover_letters >= 0),
  monthly_imports        int not null check (monthly_imports >= 0),
  daily_chat_messages    int not null check (daily_chat_messages >= 0),
  -- Safety cap per user per day across all AI features (including chat).
  daily_ai_calls         int not null check (daily_ai_calls >= 0),
  active                 boolean not null default true,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

comment on table public.plans is
  'Quota limits per plan. Written by migrations only; readable by signed-in users.';

create trigger plans_set_updated_at
  before update on public.plans
  for each row execute function public.set_updated_at();

alter table public.plans enable row level security;

create policy "Signed-in users can view plans"
  on public.plans for select
  to authenticated
  using (true);

revoke all on table public.plans from anon, authenticated;
grant select on table public.plans to authenticated;

insert into public.plans
  (id, name, monthly_tailorings, monthly_analyses, monthly_cover_letters, monthly_imports, daily_chat_messages, daily_ai_calls)
values
  ('free', 'Free', 5, 5, 3, 3, 20, 50);

-- ---------------------------------------------------------------------------
-- profiles: plan, top-up credits, consent
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column plan_id text not null default 'free' references public.plans (id),
  add column consent_version text check (consent_version ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  add column consented_at timestamptz,
  add constraint profiles_consent_pair check ((consent_version is null) = (consented_at is null));

-- `credits` becomes the top-up balance: extra uses of monthly features after
-- the plan quota is used up. Decision (requirements §9): reset to 0 for everyone.
update public.profiles set credits = 0 where credits <> 0;
alter table public.profiles alter column credits set default 0;

comment on column public.profiles.credits is
  'Top-up credits (purchased). Used only after a monthly plan quota is exhausted; never for chat. '
  'Not writable by users; changed only by reserve_usage/refund_usage or trusted server code.';
comment on column public.profiles.plan_id is 'Not writable by users.';
comment on column public.profiles.consent_version is
  'Privacy notice version the user accepted (YYYY-MM-DD). Set at sign-up or via record_consent().';

-- The column-level UPDATE grant from the first migration (full_name, college,
-- graduation_year) is unchanged: users can't write plan_id, credits or consent.

-- ---------------------------------------------------------------------------
-- ai_usage: quota ledger and cost log (no prompt or output text, ever)
-- ---------------------------------------------------------------------------
create table public.ai_usage (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users (id) on delete cascade,
  feature        public.ai_feature not null,
  status         public.ai_usage_status not null default 'pending',
  source         text not null check (source in ('plan', 'topup', 'unmetered')),
  period_month   date not null,
  period_day     date not null,
  provider       text check (char_length(provider) <= 40),
  model          text check (char_length(model) <= 100),
  input_tokens   int check (input_tokens >= 0),
  output_tokens  int check (output_tokens >= 0),
  latency_ms     int check (latency_ms >= 0),
  -- Error code or class only (e.g. 'invalid_output'), never prompt or resume text.
  error          text check (char_length(error) <= 500),
  created_at     timestamptz not null default now(),
  settled_at     timestamptz
);

create index ai_usage_user_feature_month_idx on public.ai_usage (user_id, feature, period_month);
create index ai_usage_user_day_idx on public.ai_usage (user_id, period_day);
create index ai_usage_day_idx on public.ai_usage (period_day);

alter table public.ai_usage enable row level security;

create policy "Users can view their own AI usage"
  on public.ai_usage for select
  to authenticated
  using (user_id = (select auth.uid()));

-- Read-only for users: no insert/update/delete policies or grants.
revoke all on table public.ai_usage from anon, authenticated;
grant select on table public.ai_usage to authenticated;

-- ---------------------------------------------------------------------------
-- reserve_usage: atomically check quotas and insert a pending row.
-- Order: plan quota -> top-up credits -> daily limits -> global daily cap.
-- Rows count toward limits while succeeded, or pending for < 15 minutes.
-- p_now exists for tests (India-midnight boundaries); the app never passes it.
-- ---------------------------------------------------------------------------
create or replace function public.reserve_usage(
  p_user uuid,
  p_feature public.ai_feature,
  p_global_daily_cap int,
  p_now timestamptz default now()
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

  -- 4. Global daily cap (all users). Null or <= 0 means AI is off.
  if p_global_daily_cap is null or p_global_daily_cap <= 0 then
    return jsonb_build_object('ok', false, 'reason', 'global_cap');
  end if;
  perform pg_advisory_xact_lock(hashtext('resumora.ai_usage.global'));
  select count(*) into v_used
    from public.ai_usage u
   where u.period_day = v_day
     and (u.status = 'succeeded' or (u.status = 'pending' and u.created_at >= v_fresh));
  if v_used >= p_global_daily_cap then
    return jsonb_build_object('ok', false, 'reason', 'global_cap');
  end if;

  -- All checks passed: take the top-up credit (if any) and record the reservation.
  if v_source = 'topup' then
    update public.profiles set credits = credits - 1 where id = p_user;
  end if;

  insert into public.ai_usage (user_id, feature, status, source, period_month, period_day, created_at)
  values (p_user, p_feature, 'pending', v_source, v_month, v_day, p_now)
  returning id into v_id;

  return jsonb_build_object('ok', true, 'id', v_id, 'source', v_source);
end;
$$;

-- ---------------------------------------------------------------------------
-- complete_usage: pending -> succeeded, with cost data.
-- ---------------------------------------------------------------------------
create or replace function public.complete_usage(
  p_id uuid,
  p_provider text,
  p_model text,
  p_input_tokens int,
  p_output_tokens int,
  p_latency_ms int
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
         settled_at = now()
   where id = p_id
     and status = 'pending';
  return found;
end;
$$;

-- ---------------------------------------------------------------------------
-- refund_usage: pending -> refunded, at most once; returns a top-up credit.
-- ---------------------------------------------------------------------------
create or replace function public.refund_usage(p_id uuid, p_error text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user   uuid;
  v_source text;
begin
  update public.ai_usage
     set status = 'refunded',
         error = left(p_error, 500),
         settled_at = now()
   where id = p_id
     and status = 'pending'
  returning user_id, source into v_user, v_source;

  if not found then
    return false; -- already refunded, completed or expired
  end if;
  if v_source = 'topup' then
    update public.profiles set credits = credits + 1 where id = v_user;
  end if;
  return true;
end;
$$;

-- Server-only: callable with the secret key (service_role), never by users.
revoke execute on function public.reserve_usage(uuid, public.ai_feature, int, timestamptz) from public, anon, authenticated;
revoke execute on function public.complete_usage(uuid, text, text, int, int, int) from public, anon, authenticated;
revoke execute on function public.refund_usage(uuid, text) from public, anon, authenticated;
grant execute on function public.reserve_usage(uuid, public.ai_feature, int, timestamptz) to service_role;
grant execute on function public.complete_usage(uuid, text, text, int, int, int) to service_role;
grant execute on function public.refund_usage(uuid, text) to service_role;

-- ---------------------------------------------------------------------------
-- get_my_usage: the signed-in user's usage for the header display.
-- security invoker: RLS limits it to the caller's own profile and rows.
-- ---------------------------------------------------------------------------
create or replace function public.get_my_usage(p_now timestamptz default now())
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_uid    uuid := auth.uid();
  v_month  date := public.ist_month_start(p_now);
  v_day    date := public.ist_day(p_now);
  v_fresh  timestamptz := p_now - interval '15 minutes';
  v_plan   public.plans%rowtype;
  v_credits int;
  v_counts jsonb;
  v_chat   int;
begin
  if v_uid is null then
    return null;
  end if;

  select pl.* into v_plan
    from public.profiles p
    join public.plans pl on pl.id = p.plan_id
   where p.id = v_uid;
  if not found then
    return null;
  end if;
  select credits into v_credits from public.profiles where id = v_uid;

  select coalesce(jsonb_object_agg(feature, n), '{}'::jsonb) into v_counts
    from (
      select u.feature, count(*) as n
        from public.ai_usage u
       where u.user_id = v_uid
         and u.period_month = v_month
         and u.feature in ('tailoring', 'analysis', 'cover_letter', 'import')
         and (u.status = 'succeeded' or (u.status = 'pending' and u.created_at >= v_fresh))
       group by u.feature
    ) t;

  select count(*) into v_chat
    from public.ai_usage u
   where u.user_id = v_uid
     and u.feature = 'chat'
     and u.period_day = v_day
     and (u.status = 'succeeded' or (u.status = 'pending' and u.created_at >= v_fresh));

  return jsonb_build_object(
    'planId', v_plan.id,
    'planName', v_plan.name,
    'credits', v_credits,
    'periodMonth', v_month,
    'nextMonthlyReset', (v_month + interval '1 month')::date,
    'monthly', jsonb_build_object(
      'tailoring', jsonb_build_object('used', coalesce((v_counts ->> 'tailoring')::int, 0), 'limit', v_plan.monthly_tailorings),
      'analysis', jsonb_build_object('used', coalesce((v_counts ->> 'analysis')::int, 0), 'limit', v_plan.monthly_analyses),
      'cover_letter', jsonb_build_object('used', coalesce((v_counts ->> 'cover_letter')::int, 0), 'limit', v_plan.monthly_cover_letters),
      'import', jsonb_build_object('used', coalesce((v_counts ->> 'import')::int, 0), 'limit', v_plan.monthly_imports)
    ),
    'chat', jsonb_build_object('used', v_chat, 'limit', v_plan.daily_chat_messages)
  );
end;
$$;

revoke execute on function public.get_my_usage(timestamptz) from public, anon;
grant execute on function public.get_my_usage(timestamptz) to authenticated;

-- ---------------------------------------------------------------------------
-- record_consent: the signed-in user accepts a privacy notice version.
-- Users can't write the consent columns directly; this sets only their own row.
-- ---------------------------------------------------------------------------
create or replace function public.record_consent(p_version text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  if p_version is null or p_version !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception 'Invalid consent version' using errcode = '22023';
  end if;
  update public.profiles
     set consent_version = p_version,
         consented_at = now()
   where id = v_uid;
end;
$$;

revoke execute on function public.record_consent(text) from public, anon;
grant execute on function public.record_consent(text) to authenticated;

-- ---------------------------------------------------------------------------
-- New-user hook: also record consent given at sign-up (options.data.consent_version).
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_consent text := new.raw_user_meta_data ->> 'consent_version';
begin
  if v_consent is null or v_consent !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    v_consent := null;
  end if;
  insert into public.profiles (id, full_name, consent_version, consented_at)
  values (
    new.id,
    left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 100),
    v_consent,
    case when v_consent is not null then now() end
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
