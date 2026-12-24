-- Keep reads from locking settings and avoid scanning the entire pg_cron history.
-- last_run is the completion time of the most recently started completed run.
do $migration$
declare
  definition text := pg_get_functiondef('public.office_reporter(text,jsonb,uuid)'::regprocedure);
  old_lock text := 'select * into strict settings from app_private.reporter_settings where singleton for update;';
  new_lock text := 'if p_action=''read'' then select * into strict settings from app_private.reporter_settings where singleton; else select * into strict settings from app_private.reporter_settings where singleton for update; end if;';
  old_run text := 'select max(end_time) from cron.job_run_details where jobid=(select jobid from cron.job where jobname=''ototr-reporter'')';
  new_run text := 'select end_time from cron.job_run_details where jobid=(select jobid from cron.job where jobname=''ototr-reporter'') and end_time is not null order by runid desc limit 1';
begin
  if position(old_lock in definition)=0 or position(old_run in definition)=0 then
    raise exception 'Raportör fonksiyonu beklenen sürümde değil';
  end if;
  definition := replace(replace(definition, old_lock, new_lock), old_run, new_run);
  execute definition;
end
$migration$;
