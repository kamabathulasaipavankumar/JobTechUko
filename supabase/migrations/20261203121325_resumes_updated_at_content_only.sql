-- resumes.updated_at means "the resume itself last changed": its content
-- (data), its title or its template. Metadata written beside it (the AI
-- analysis columns, ats_score) must not bump it, otherwise running an analysis
-- moves a resume to the top of the dashboard and shows a misleading
-- "Updated" time.
--
-- The trigger only fires when one of those columns actually differs.
-- `is distinct from` treats NULLs as values; jsonb compares semantically, so a
-- re-save of identical data doesn't bump it either.

drop trigger if exists resumes_set_updated_at on public.resumes;

create trigger resumes_set_updated_at
  before update on public.resumes
  for each row
  when (
    old.data is distinct from new.data
    or old.title is distinct from new.title
    or old.template_id is distinct from new.template_id
  )
  execute function public.set_updated_at();
