alter table public.seo_report_cache
  drop constraint seo_report_cache_source_check,
  add constraint seo_report_cache_source_check check (source in ('gbp', 'ads', 'gsc', 'technical'));

insert into public.seo_report_cache (source, enabled, token_digest)
select sources.new_source, true, gbp.token_digest
from public.seo_report_cache gbp
cross join (values ('gsc'), ('technical')) sources(new_source)
where gbp.source = 'gbp';

create function app_private.dispatch_nilufer_daily_seo()
returns bigint language plpgsql security definer set search_path = '' as $$
declare request_id bigint;
begin
  if not exists (select 1 from public.seo_report_cache where source = 'technical' and enabled) then
    return null;
  end if;
  select net.http_post(
    url := 'https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-reporting',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-seo-worker', (select decrypted_secret from vault.decrypted_secrets where name = 'ototr_seo_worker')
    ),
    body := '{"action":"daily"}'::jsonb,
    timeout_milliseconds := 60000
  ) into request_id;
  return request_id;
end;
$$;

revoke all on function app_private.dispatch_nilufer_daily_seo() from public, anon, authenticated, service_role;
select cron.schedule('ototr-nilufer-seo-daily', '30 3 * * *', 'select app_private.dispatch_nilufer_daily_seo()');
