select cron.schedule('ototr-seo-mcp-daily','0 3,4,5 * * *',$job$
 select net.http_post(
  url:='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-mcp-sync',
  headers:=jsonb_build_object('Content-Type','application/json','x-ototr-cron',
   (select decrypted_secret from vault.decrypted_secrets where name='ototr_seo_mcp_cron' limit 1)),
  body:='{"action":"scheduled"}'::jsonb,timeout_milliseconds:=180000)
 where not exists(select 1 from public.seo_mcp_sync_state
  where id=true and last_success >= date_trunc('day',now() at time zone 'UTC') at time zone 'UTC');
$job$);
