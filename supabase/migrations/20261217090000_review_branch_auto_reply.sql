-- Per-branch automatic replies. Existing Nilüfer behavior is preserved.
create table public.google_review_branch_reply_settings (
 branch_id text primary key,
 auto_reply_enabled boolean not null default false,
 updated_at timestamptz not null default clock_timestamp(),
 updated_by uuid
);
alter table public.google_review_branch_reply_settings enable row level security;
revoke all on public.google_review_branch_reply_settings from public, anon, authenticated;
grant all on public.google_review_branch_reply_settings to service_role;
insert into public.google_review_branch_reply_settings(branch_id,auto_reply_enabled)
select 'branch-google-nilufer',auto_reply_enabled from public.google_review_policies where connection_id='ototr-primary';

alter table public.google_review_automation drop constraint google_review_automation_branch_id_check;
alter table public.google_review_automation add constraint google_review_automation_branch_id_check
 check (branch_id='branch-google-nilufer' or branch_id ~ '^branch-custom-[A-Za-z0-9-]{8,80}$');

create function public.set_google_review_branch_auto_reply(p_branch text,p_enabled boolean,p_expected timestamptz,p_actor uuid)
returns public.google_review_branch_reply_settings
language plpgsql security invoker set search_path='' as $$
declare current_row public.google_review_branch_reply_settings; saved public.google_review_branch_reply_settings;
begin
 if p_enabled is null or p_actor is null then raise exception 'INVALID_BRANCH_SETTING'; end if;
 if p_branch <> 'branch-google-nilufer' and not exists (
   select 1 from public.google_review_branch_registry r where r.connection_id='ototr-primary'
   and r.id=p_branch and r.active and r.lifecycle in ('live','active')
   and r.google_verified_at is not null and r.account_id is not null and r.location_id is not null
   and coalesce(r.onboarding->>'test','false') <> 'true'
 ) then raise exception 'BRANCH_NOT_LIVE'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_branch,0));
 select * into current_row from public.google_review_branch_reply_settings where branch_id=p_branch;
 if (current_row.branch_id is null and p_expected is not null) or
    (current_row.branch_id is not null and current_row.updated_at is distinct from p_expected) then
   raise exception 'SETTING_CHANGED';
 end if;
 insert into public.google_review_branch_reply_settings(branch_id,auto_reply_enabled,updated_at,updated_by)
 values(p_branch,p_enabled,clock_timestamp(),p_actor)
 on conflict(branch_id) do update set auto_reply_enabled=excluded.auto_reply_enabled,
 updated_at=excluded.updated_at,updated_by=excluded.updated_by returning * into saved;
 if p_branch='branch-google-nilufer' then
   update public.google_review_policies set auto_reply_enabled=p_enabled,updated_by=p_actor,updated_at=clock_timestamp()
   where connection_id='ototr-primary';
 elsif p_enabled then
   insert into public.google_review_automation(branch_id,enabled,token_digest,interval_minutes,status,next_run_at)
   select p_branch,true,a.token_digest,coalesce(r.interval_minutes,5),'ready',now()
   from public.google_review_automation a join public.google_review_branch_registry r
   on r.id=p_branch and r.connection_id='ototr-primary' where a.branch_id='branch-google-nilufer'
   on conflict(branch_id) do update set enabled=true,next_run_at=now();
 end if;
 return saved;
end $$;
revoke all on function public.set_google_review_branch_auto_reply(text,boolean,timestamptz,uuid) from public,anon,authenticated;
grant execute on function public.set_google_review_branch_auto_reply(text,boolean,timestamptz,uuid) to service_role;

create function public.claim_google_review_branch_automation(p_branch text,p_lease uuid)
returns setof public.google_review_automation language sql security invoker set search_path='' as $$
 update public.google_review_automation set lease_id=p_lease,lease_until=now()+interval '4 minutes',
 last_started_at=now(),status='running',next_run_at=now()+make_interval(mins=>interval_minutes)
 where branch_id=p_branch and enabled and (lease_until is null or lease_until<now())
 and (next_run_at is null or next_run_at<=now()) returning *;
$$;
revoke all on function public.claim_google_review_branch_automation(text,uuid) from public,anon,authenticated;
grant execute on function public.claim_google_review_branch_automation(text,uuid) to service_role;

create or replace function app_private.dispatch_google_review_automation()
returns bigint language plpgsql security definer set search_path='' as $$
declare b record; request_id bigint; last_id bigint;
begin
 for b in select branch_id from public.google_review_automation where enabled
 and (next_run_at is null or next_run_at<=now()) and (lease_until is null or lease_until<now())
 loop
  select net.http_post(
   url:='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth',
   headers:=jsonb_build_object('Content-Type','application/json','x-ototr-worker-token',
    (select decrypted_secret from vault.decrypted_secrets where name='ototr_google_review_worker')),
   body:=jsonb_build_object('action','automation_tick','branch_id',b.branch_id),timeout_milliseconds:=150000)
   into request_id;
  last_id:=request_id;
 end loop;
 return last_id;
end $$;
revoke all on function app_private.dispatch_google_review_automation() from public,anon,authenticated,service_role;
