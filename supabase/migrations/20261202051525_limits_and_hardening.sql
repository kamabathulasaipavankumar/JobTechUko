-- Hardening from the Step 8 security review (S2).
-- RLS already limits every user to their own rows, but with the public key a
-- user can write to the tables directly (bypassing the app's zod validation).
-- These constraints bound what can be stored that way.

-- ---------------------------------------------------------------------------
-- resumes: cap document size (256 KB of JSON text) and resumes per user.
-- A full resume is a few KB; ResumeSchema still validates shape in the app.
-- ---------------------------------------------------------------------------
alter table public.resumes
  add constraint resumes_data_size_check check (octet_length(data::text) <= 262144);

create or replace function public.enforce_resume_limit()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.resumes where user_id = new.user_id) >= 50 then
    raise exception 'Resume limit reached (50 per account)'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger resumes_enforce_limit
  before insert on public.resumes
  for each row execute function public.enforce_resume_limit();

-- ---------------------------------------------------------------------------
-- profiles: bound free-text lengths (match the app's limits).
-- ---------------------------------------------------------------------------
alter table public.profiles
  add constraint profiles_full_name_length check (char_length(full_name) <= 100),
  add constraint profiles_college_length check (char_length(college) <= 150);

-- Sign-up metadata comes straight from the client: trim it and keep at most
-- 100 characters so the new length check can never block account creation.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''), 100));
  return new;
end;
$$;
