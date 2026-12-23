create table public.tracked_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  company text not null check (char_length(btrim(company)) between 1 and 150),
  role text not null check (char_length(btrim(role)) between 1 and 200),
  location text check (char_length(location) <= 150),
  work_mode text check (work_mode in ('onsite','hybrid','remote')),
  url text check (char_length(url) <= 2048 and url ~* '^https?://[^[:space:]/?#@]+([/?#][^[:space:]]*)?$'),
  source text not null default 'other'
    check (source in ('linkedin','naukri','indeed','hiringcafe','company','other')),
  description text check (char_length(description) between 1 and 15000),
  notes text check (char_length(notes) <= 4000),
  status text not null default 'saved'
    check (status in ('saved','applied','interview','offer','rejected','withdrawn')),
  applied_on date,
  follow_up_on date,
  copy_id uuid unique references public.resumes(id) on delete set null,
  revision bigint not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'applied' or applied_on is not null)
);
create index tracked_owner_recent on public.tracked_jobs(user_id,updated_at desc,id);
create index tracked_owner_status on public.tracked_jobs(user_id,status,updated_at desc,id);

create table public.tracked_job_events (
  tracked_id uuid not null references public.tracked_jobs(id) on delete cascade,
  revision bigint not null,
  status text not null check (status in ('saved','applied','interview','offer','rejected','withdrawn')),
  changed_at timestamptz not null default clock_timestamp(),
  primary key (tracked_id, revision)
);

alter table public.tracked_jobs enable row level security;
alter table public.tracked_job_events enable row level security;
revoke all on public.tracked_jobs, public.tracked_job_events from public, anon, authenticated;
grant select, delete on public.tracked_jobs to authenticated;
grant insert (id, company, role, location, work_mode, url, source, description,
              notes, status, applied_on, follow_up_on, copy_id)
  on public.tracked_jobs to authenticated;
grant update (company, role, location, work_mode, url, source, description,
              notes, status, applied_on, follow_up_on, copy_id)
  on public.tracked_jobs to authenticated;
grant select on public.tracked_job_events to authenticated;
create policy tracked_read on public.tracked_jobs for select to authenticated
  using (user_id = (select auth.uid()));
create policy tracked_insert on public.tracked_jobs for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy tracked_update on public.tracked_jobs for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy tracked_delete on public.tracked_jobs for delete to authenticated
  using (user_id = (select auth.uid()));
create policy event_owner on public.tracked_job_events for select to authenticated
  using (exists (select 1 from public.tracked_jobs t
                 where t.id = tracked_id and t.user_id = (select auth.uid())));

create function public.guard_tracked_job() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('tracker:' || new.user_id::text, 0));
    if (select count(*) from public.tracked_jobs where user_id = new.user_id) >= 500 then
      raise exception 'Tracker limit reached' using errcode = '23514';
    end if;
  else
    new.revision := old.revision + 1;
    new.updated_at := clock_timestamp();
  end if;
  if tg_op = 'INSERT' or new.copy_id is distinct from old.copy_id then
    if new.copy_id is not null and not exists (
      select 1 from public.resumes r where r.id = new.copy_id
        and r.user_id = new.user_id and r.tailoring is not null
    ) then
      raise exception 'Tailored copy unavailable' using errcode = '23503';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function public.guard_tracked_job() from public, anon, authenticated;
create trigger tracked_guard before insert or update on public.tracked_jobs
  for each row execute function public.guard_tracked_job();

create function public.record_tracked_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    insert into public.tracked_job_events(tracked_id,revision,status)
      values(new.id,new.revision,new.status);
  end if;
  return new;
end;
$$;
revoke execute on function public.record_tracked_status() from public, anon, authenticated;
create trigger tracked_history after insert or update on public.tracked_jobs
  for each row execute function public.record_tracked_status();
