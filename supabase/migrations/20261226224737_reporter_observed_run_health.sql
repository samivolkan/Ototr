-- Keep the read path lock-free. The extension owns cron.job_run_details and
-- indexes runid, not (jobid, status). Checkpoint completed history once per hour
-- and include newer runs at read time, without touching the reporting job.
set local lock_timeout = '3s';
create table app_private.reporter_health_checkpoint (
  job_id bigint primary key,
  through_id bigint not null,
  success_at timestamptz,
  failure_at timestamptz,
  observed_at timestamptz not null
);
alter table app_private.reporter_health_checkpoint enable row level security;
revoke all on app_private.reporter_health_checkpoint from public,anon,authenticated;

create function app_private.reporter_health_rollup() returns void
language sql security invoker set search_path='' as $rollup$
  with job as (
    select jobid from cron.job
    where jobname='ototr-reporter' and database=current_database() and username=current_user
  ), batch as (
    select j.jobid,c.through_id,c.success_at,c.failure_at,b.*
    from job j left join app_private.reporter_health_checkpoint c on c.job_id=j.jobid
    cross join lateral (
      select max(d.runid) as newest,
        min(d.runid) filter (where d.end_time is null) as unfinished,
        max(d.end_time) filter(where d.status='succeeded') as ok_at,
        max(d.end_time) filter(where d.status='failed') as failed_at
      from cron.job_run_details d
      where d.runid>coalesce(c.through_id,0) and d.jobid=j.jobid
    ) b
  )
  insert into app_private.reporter_health_checkpoint as old
    (job_id,through_id,success_at,failure_at,observed_at)
  -- Do not cross unfinished runs. Keep an overlap for out-of-order commits.
  select jobid,greatest(coalesce(through_id,0),least(newest-50,unfinished-1)),
         greatest(success_at,ok_at),greatest(failure_at,failed_at),statement_timestamp()
  from batch
  on conflict (job_id) do update set
    through_id=greatest(old.through_id,excluded.through_id),
    success_at=greatest(old.success_at,excluded.success_at),
    failure_at=greatest(old.failure_at,excluded.failure_at),
    observed_at=greatest(old.observed_at,excluded.observed_at)
$rollup$;
revoke all on function app_private.reporter_health_rollup() from public,anon,authenticated;
select app_private.reporter_health_rollup();

create function app_private.reporter_health_read() returns jsonb
language sql stable security invoker set search_path='' as $health$
  with job as (
    select jobid,active from cron.job where jobname='ototr-reporter'
      and database=current_database() and username=current_user
  )
  select jsonb_build_object(
    'health_version',1,'job_found',j.jobid is not null,'active',coalesce(j.active,false),
    'last_run',done.end_time,'last_completed_status',done.status,
    'last_attempt_at',a.start_time,'last_status',a.status,
    'last_success_at',greatest(c.success_at,b.ok_at),
    'last_failure_at',greatest(c.failure_at,b.failed_at),
    'latest_daily_at',(select r.created_at from app_private.reporter_reports r
      where r.period='daily' order by r.period_start desc limit 1),
    'latest_daily_for',(select r.period_start from app_private.reporter_reports r
      where r.period='daily' order by r.period_start desc limit 1))
  from (values(1)) as one(n) left join job j on true
  left join app_private.reporter_health_checkpoint c on c.job_id=j.jobid
  left join lateral (
    select d.start_time,d.status from cron.job_run_details d
    where d.jobid=j.jobid order by d.runid desc limit 1
  ) a on true
  left join lateral (
    select d.end_time,d.status from cron.job_run_details d
    where d.jobid=j.jobid and d.end_time is not null order by d.runid desc limit 1
  ) done on true
  left join lateral (
    select max(d.end_time) filter(where d.status='succeeded') as ok_at,
           max(d.end_time) filter(where d.status='failed') as failed_at
    from cron.job_run_details d
    where d.runid>coalesce(c.through_id,0) and d.jobid=j.jobid
  ) b on true
$health$;
revoke all on function app_private.reporter_health_read() from public,anon,authenticated;

create index google_review_runs_failed_finished_v1
 on public.google_review_automation_runs(branch_id,status,finished_at desc);

-- Only replace the two existing projections. Keep identity checks, role gates,
-- grants, workflow transitions, request deduplication and all writes intact.
do $patch$
declare
  rep text := pg_get_functiondef('public.office_reporter(text,jsonb,uuid)'::regprocedure);
  rev text := pg_get_functiondef('public.office_review_operations(text,uuid,integer,text)'::regprocedure);
  before_rep text := $old$'scheduler',jsonb_build_object('active',exists(select 1 from cron.job where jobname='ototr-reporter' and active),'last_run',(select end_time from cron.job_run_details where jobid=(select jobid from cron.job where jobname='ototr-reporter') and end_time is not null order by runid desc limit 1))$old$;
  before_rev text := $old$'last_finished_at',last_finished_at)
        from public.google_review_automation where branch_id='branch-google-nilufer'$old$;
  after_rev text := $new$'last_finished_at',last_finished_at,'health_version',1,
        'last_started_at',last_started_at,'interval_minutes',interval_minutes,
        'last_failure_at',(select ar.finished_at from public.google_review_automation_runs ar
          where ar.branch_id='branch-google-nilufer' and ar.status='failed' and ar.finished_at is not null
          order by ar.finished_at desc limit 1))
        from public.google_review_automation where branch_id='branch-google-nilufer'$new$;
begin
  if array_length(string_to_array(rep,before_rep),1) is distinct from 2
    or array_length(string_to_array(rev,before_rev),1) is distinct from 2
    or position('app_private.franchise_office_manager()' in rep)=0
    or position('if not (coordinator or management)' in rev)=0 then
    raise exception 'Office projections changed. Review before applying.';
  end if;
  execute replace(rep,before_rep,$new$'scheduler',app_private.reporter_health_read()$new$);
  execute replace(rev,before_rev,after_rev);
  if exists(select 1 from cron.job where jobname='ototr-reporter-health-rollup') then
    raise exception 'Health checkpoint job already exists';
  end if;
  perform cron.schedule('ototr-reporter-health-rollup','7 * * * *','select app_private.reporter_health_rollup()');
end
$patch$;
