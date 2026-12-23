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
  perform pg_advisory_xact_lock(hashtextextended('resumes:' || new.user_id, 0));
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
