-- Step 2.4b: "Report a bug" feedback.
--
-- Signed-in users can only INSERT their own rows (message + page path). Nobody
-- but the service role (the secret key) can read, change or delete them.
-- The database bounds what is stored, because rows can be written directly
-- with the public key: message 5-2000 characters, page path <= 300 characters
-- (a path, never a full URL), and at most 20 rows per user per India day.

create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message    text not null check (char_length(message) between 5 and 2000),
  page_path  text check (page_path is null or (char_length(page_path) <= 300 and page_path like '/%')),
  created_at timestamptz not null default now()
);

create index feedback_user_created_idx on public.feedback (user_id, created_at);
create index feedback_created_idx on public.feedback (created_at desc);

alter table public.feedback enable row level security;

create policy "Users can send their own feedback"
  on public.feedback for insert
  to authenticated
  with check (user_id = (select auth.uid()));

-- Insert only, and only these columns: user_id comes from auth.uid() and
-- created_at from now(). No select, update or delete for users (no policies,
-- no grants), so not even their own rows can be read back.
revoke all on table public.feedback from anon, authenticated;
grant insert (message, page_path) on table public.feedback to authenticated;

-- At most 20 feedback rows per user per India day. Security definer, because
-- the user can't read the table to count; the advisory lock serializes one
-- user's concurrent inserts so the limit can't be raced.
create or replace function public.feedback_daily_limit()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count int;
begin
  perform pg_advisory_xact_lock(hashtext('resumora.feedback'), hashtext(new.user_id::text));
  select count(*) into v_count
    from public.feedback f
   where f.user_id = new.user_id
     and public.ist_day(f.created_at) = public.ist_day(now());
  if v_count >= 20 then
    raise exception 'feedback limit' using errcode = 'P0001', hint = 'At most 20 reports per day.';
  end if;
  return new;
end;
$$;

revoke all on function public.feedback_daily_limit() from public, anon, authenticated;

create trigger feedback_daily_limit
  before insert on public.feedback
  for each row execute function public.feedback_daily_limit();
