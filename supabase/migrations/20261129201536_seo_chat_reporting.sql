create table public.seo_chat_report_cache (
 id text primary key check (id='openai'),
 credential_updated_at timestamptz,
 payload jsonb,
 last_attempt_at timestamptz,
 last_success_at timestamptz,
 last_error text,
 lease_until timestamptz
);
alter table public.seo_chat_report_cache enable row level security;
revoke all on public.seo_chat_report_cache from public, anon, authenticated;
grant select, insert, update, delete on public.seo_chat_report_cache to service_role;
insert into public.seo_chat_report_cache(id) values ('openai');
create function public.claim_seo_chat_sync(p_credential_updated_at timestamptz) returns boolean
language plpgsql security invoker set search_path='' as $$
declare claimed boolean;
begin
 update public.seo_chat_report_cache set
 payload=case when credential_updated_at is distinct from p_credential_updated_at then null else payload end,
 last_success_at=case when credential_updated_at is distinct from p_credential_updated_at then null else last_success_at end,
 last_error=null, credential_updated_at=p_credential_updated_at,
 last_attempt_at=now(),lease_until=now()+interval '3 minutes'
 where id='openai' and (lease_until is null or lease_until<now())
 and (last_attempt_at is null or last_attempt_at<now()-interval '1 minute' or credential_updated_at is distinct from p_credential_updated_at)
 and exists(select 1 from public.seo_api_credentials where id='openai' and updated_at=p_credential_updated_at)
 returning true into claimed;
 return coalesce(claimed,false);
end $$;
revoke all on function public.claim_seo_chat_sync(timestamptz) from public,anon,authenticated;
grant execute on function public.claim_seo_chat_sync(timestamptz) to service_role;
