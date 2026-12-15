-- Imported resumes and tailored copies are saved after a separate review.
-- Existing charges predate review receipts and must stay closed.
alter table public.ai_usage add column review_closed boolean not null default true;
alter table public.ai_usage alter column review_closed set default false;

create function public.settle_review_save(
  p_user uuid, p_feature public.ai_feature, p_id uuid, p_saved boolean
) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_source text;
begin
  if p_saved is null or p_feature not in ('import', 'tailoring') then
    return false;
  end if;

  -- The first server-observed save outcome wins, including concurrent retries.
  update public.ai_usage
     set review_closed = true,
         status = case when p_saved then status else 'refunded' end,
         error = case when p_saved then error else 'save_failed' end,
         settled_at = case when p_saved then settled_at else now() end
   where id = p_id and user_id = p_user and feature = p_feature
     and status = 'succeeded' and not review_closed
     and created_at > now() - interval '24 hours'
  returning source into v_source;
  if not found then
    return false;
  end if;
  if not p_saved and v_source = 'topup' then
    update public.profiles set credits = credits + 1 where id = p_user;
  end if;
  return true;
end;
$$;

revoke execute on function public.settle_review_save(uuid, public.ai_feature, uuid, boolean) from public, anon, authenticated;
grant execute on function public.settle_review_save(uuid, public.ai_feature, uuid, boolean) to service_role;
