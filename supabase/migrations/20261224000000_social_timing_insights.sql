create table app_private.social_timing_insights (
  platform text primary key check (platform in ('instagram','linkedin','facebook','x')),
  captured_at timestamptz not null,
  posts jsonb not null check (jsonb_typeof(posts)='array')
);
alter table app_private.social_timing_insights enable row level security;
revoke all on app_private.social_timing_insights from public,anon,authenticated;

create function public.social_timing_insights() returns jsonb
language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null or not exists (
    select 1 from public.app_users u join app_private.office_decision_desks d on d.owner_id=u.id
    where u.auth_user_id=auth.uid() and u.is_active
  ) then raise exception 'SOCIAL_OWNER_REQUIRED' using errcode='42501'; end if;
  return jsonb_build_object('source','social_timing_insights','timezone','Europe/Istanbul',
    'channels',coalesce((select jsonb_agg(jsonb_build_object('platform',platform,
      'captured_at',captured_at,'posts',posts) order by platform)
      from app_private.social_timing_insights),'[]'::jsonb));
end $$;
revoke all on function public.social_timing_insights() from public,anon,authenticated;
grant execute on function public.social_timing_insights() to authenticated;
