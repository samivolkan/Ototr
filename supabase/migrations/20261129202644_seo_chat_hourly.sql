alter table public.seo_chat_report_cache
 add column worker_enabled boolean not null default false,
 add column worker_token_digest text,
 add column last_worker_attempt_at timestamptz,
 add column last_worker_success_at timestamptz,
 add column last_worker_error text,
 add column last_worker_status text;
do $$ declare s text:=encode(extensions.gen_random_bytes(32),'hex'); begin
 perform vault.create_secret(s,'ototr_seo_chat_worker');
 update public.seo_chat_report_cache set worker_token_digest=encode(extensions.digest(s,'sha256'),'hex') where id='openai';
end $$;
create function app_private.dispatch_seo_chat_sync() returns bigint
language plpgsql security invoker set search_path='' as $$
declare r bigint; begin
 if not exists(select 1 from public.seo_chat_report_cache where id='openai' and worker_enabled) then return null;end if;
 select net.http_post(
 url:='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-chat-settings',
 headers:=jsonb_build_object('Content-Type','application/json','x-chat-worker',(select decrypted_secret from vault.decrypted_secrets where name='ototr_seo_chat_worker')),
 body:='{"action":"worker"}'::jsonb,timeout_milliseconds:=120000) into r;
 return r;
end $$;
revoke all on function app_private.dispatch_seo_chat_sync() from public,anon,authenticated,service_role;
create function public.seo_chat_schedule_status() returns jsonb
language sql security definer set search_path='' as $$
 select jsonb_build_object(
 'active',coalesce((select active from cron.job where jobname='ototr-seo-chat-hourly'),false) and c.worker_enabled,
 'schedule',(select schedule from cron.job where jobname='ototr-seo-chat-hourly'),
 'lastAttemptAt',c.last_worker_attempt_at,'lastSuccessAt',c.last_worker_success_at,
 'lastError',c.last_worker_error,'status',c.last_worker_status)
 from public.seo_chat_report_cache c where id='openai';
$$;
revoke all on function public.seo_chat_schedule_status() from public,anon,authenticated;
grant execute on function public.seo_chat_schedule_status() to service_role;
update public.seo_chat_report_cache set worker_enabled=true where id='openai';
select cron.schedule('ototr-seo-chat-hourly','30 * * * *','select app_private.dispatch_seo_chat_sync()');
