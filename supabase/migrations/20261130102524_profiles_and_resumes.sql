-- Profiles and resumes.
-- Resume content lives in resumes.data as JSON matching ResumeSchema
-- (packages/shared/src/schemas/resume.ts). Validate in app code before writing.

-- ---------------------------------------------------------------------------
-- Shared: updated_at trigger function
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  full_name       text,
  college         text,
  graduation_year int check (graduation_year between 1950 and 2100),
  credits         int not null default 3 check (credits >= 0),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on column public.profiles.credits is
  'AI credits. Not writable by users; change only via service role or a security definer function.';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;

create policy "Users can view their own profile"
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- No insert/delete policies for profiles, on purpose:
--   * rows are created by handle_new_user() below
--   * rows are deleted by the cascade when the auth user is deleted
-- Letting users delete and re-insert their profile would reset credits to the default.

-- Column-level privileges: users can never write `credits` (or id/timestamps).
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (full_name, college, graduation_year) on table public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- resumes
-- ---------------------------------------------------------------------------
create table public.resumes (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 200),
  data        jsonb not null check (jsonb_typeof(data) = 'object'),
  template_id text default 'classic',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index resumes_user_id_idx on public.resumes (user_id);

create trigger resumes_set_updated_at
  before update on public.resumes
  for each row execute function public.set_updated_at();

alter table public.resumes enable row level security;

create policy "Users can view their own resumes"
  on public.resumes for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy "Users can create their own resumes"
  on public.resumes for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy "Users can update their own resumes"
  on public.resumes for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "Users can delete their own resumes"
  on public.resumes for delete
  to authenticated
  using (user_id = (select auth.uid()));

revoke all on table public.resumes from anon, authenticated;
grant select, insert, update, delete on table public.resumes to authenticated;

-- ---------------------------------------------------------------------------
-- New-user hook: create a profile for every auth user
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, new.raw_user_meta_data ->> 'full_name');
  return new;
end;
$$;

-- Only the trigger should run this.
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
