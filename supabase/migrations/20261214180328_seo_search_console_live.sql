-- Private domain report. No branch or Business Profile credential is re-used.
create table public.seo_search_private (
  property text primary key check (property='sc-domain:ototr.com'),
  owner_id uuid, encrypted_token text, scopes text, connected_at timestamptz,
  nonce_hash text, verifier text, expires_at timestamptz, pending_by uuid,
  ga_property text,
  inventory jsonb, performance jsonb, inspections jsonb, analytics jsonb,
  errors jsonb not null default '{}', last_attempt timestamptz, lease_until timestamptz,
  last_auth_error text
);
alter table public.seo_search_private enable row level security;
revoke all on public.seo_search_private from public,anon,authenticated;
grant select,update on public.seo_search_private to service_role;
insert into public.seo_search_private(property) values ('sc-domain:ototr.com');

create function app_private.dispatch_search_daily() returns bigint language sql security invoker set search_path='' as $$
select net.http_post(url:='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-search',
 headers:=jsonb_build_object('Content-Type','application/json','x-seo-worker',
 (select decrypted_secret from vault.decrypted_secrets where name='ototr_seo_worker')),
 body:='{"action":"daily"}'::jsonb,timeout_milliseconds:=110000)
where exists (select 1 from public.seo_report_cache where source='technical' and enabled);
$$;
revoke all on function app_private.dispatch_search_daily() from public,anon,authenticated,service_role;
select cron.schedule('ototr-search-daily','45 3 * * *','select app_private.dispatch_search_daily()');
