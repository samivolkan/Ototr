-- Taslak / yalnız boş, geçici PostgreSQL laboratuvarı. Son komut ROLLBACK.
-- Gerçek tabloları, RPC'leri, rollerini ve cron görevlerini değiştirmez.
begin;
create schema ototr_ops_lab;
revoke all on schema ototr_ops_lab from public;
set local search_path=ototr_ops_lab,pg_catalog;
create table monitor (
  id text primary key, scope text not null, agent text not null, owner_team text not null,
  enabled boolean, expects_delivery boolean not null default false, first_due_at timestamptz not null,
  cadence int not null check(cadence>0), grace int not null check(grace>=0),
  success_limit int not null check(success_limit>0), runtime_limit int not null check(runtime_limit>0),
  ttl int not null check(ttl>0), unique(scope,agent)
);
-- external_id = iş kimliği + cron runid veya sağlayıcı çalışma UUID'si.
-- seq, eşzamanlı başlangıçlarda kaynağın kararlı sırasıdır. Ham hata metni alınmaz.
create table attempt (
  monitor_id text references monitor, external_id text not null, seq bigint not null,
  started_at timestamptz not null, finished_at timestamptz,
  result text not null check(result in ('running','failed','succeeded','unknown')),
  fault text check(fault in ('TIMEOUT','AUTH','SOURCE','OTHER')),
  primary key(monitor_id,external_id), unique(monitor_id,seq),
  check(finished_at is null or finished_at>=started_at),
  check(result='unknown' or (result='running')=(finished_at is null)),
  check(fault is null or result='failed')
);
create index attempt_start on attempt(monitor_id,started_at desc,seq desc);
create index attempt_end on attempt(monitor_id,finished_at desc,seq desc) where result in ('failed','succeeded');
create index attempt_kind on attempt(monitor_id,result,finished_at desc,seq desc);
-- Her zorunlu bağımlılık için önceden satır açılır. Eksik kaynak "şimdi" ile doldurulmaz.
create table dependency (
  monitor_id text references monitor, source_key text, source_at timestamptz,
  coverage text not null check(coverage in ('complete','partial','missing')),
  primary key(monitor_id,source_key)
);
-- Her dönem bağımsız izlenir. Yalnız beklenen dönemle eşleşen çıktı yazılır.
create table delivery (
  monitor_id text references monitor, period text check(period in ('daily','weekly','monthly')),
  period_start date not null, period_end date not null, due_at timestamptz not null,
  report_id uuid, output_at timestamptz,
  primary key(monitor_id,period,period_start,period_end),
  check(period_end>period_start), check((report_id is null)=(output_at is null))
);
create index delivery_open on delivery(monitor_id,due_at) where output_at is null;
create index delivery_recent on delivery(monitor_id,due_at desc);
-- En eski kaçırılan teslimi, yoksa en son vadesi gelen dönemi gösterir.
-- Gelecek dönemler bugünün çıktısını gölgelemez. Tüm takvim delivery'de saklanır.
create function snapshot(t timestamptz)
returns table (id text,scope text,agent text,owner_team text,enabled boolean,expects_delivery boolean,first_due_at timestamptz,
 cadence int,grace int,success_limit int,runtime_limit int,ttl int,
 last_attempt_at timestamptz,last_outcome text,last_completed_at timestamptz,last_completed_result text,
 last_success_at timestamptz,last_failure_at timestamptz,fault text,source_at timestamptz,coverage text,
 output_required boolean,output_due_at timestamptz,output_at timestamptz,checked_at timestamptz)
language sql stable security invoker set search_path=pg_catalog,ototr_ops_lab as $$
 select m.*,a.started_at,coalesce(a.result,'never'),c.finished_at,c.result,
        s.finished_at,f.finished_at,f.fault,d.oldest,coalesce(d.cov,'missing'),
        (m.expects_delivery or miss.due_at is not null or latest.due_at is not null),coalesce(miss.due_at,latest.due_at),
        case when miss.due_at is null then latest.output_at end,t
 from monitor m
 left join lateral (select * from attempt where monitor_id=m.id order by started_at desc,seq desc limit 1) a on true
 left join lateral (select * from attempt where monitor_id=m.id and result in ('failed','succeeded')
    order by finished_at desc,seq desc limit 1) c on true
 left join lateral (select finished_at from attempt where monitor_id=m.id and result='succeeded'
    order by finished_at desc,seq desc limit 1) s on true
 left join lateral (select finished_at,fault from attempt where monitor_id=m.id and result='failed'
    order by finished_at desc,seq desc limit 1) f on true
 left join lateral (select case when count(*)=count(source_at) and max(source_at)<=t then min(source_at) end oldest,
    case when count(*)=0 or bool_or(coverage='missing') then 'missing'
         when bool_and(coverage='complete') then 'complete' else 'partial' end cov
    from dependency where monitor_id=m.id) d on true
 left join lateral (select due_at from delivery where monitor_id=m.id and due_at<=t and output_at is null
    order by due_at limit 1) miss on true
 left join lateral (select due_at,output_at from delivery where monitor_id=m.id and due_at<=t
    order by due_at desc,period,period_start limit 1) latest on true
$$;
revoke all on function snapshot(timestamptz) from public;
-- Eşikler dakika. Eşitlik sınırın içindedir. Boş, gelecekteki veya çelişkili kanıtla yeşil verilmez.
create function health(t timestamptz) returns table(
 monitor_id text,execution text,has_error boolean,timing text,freshness text,output_state text,
 blocked boolean,all_clear boolean,details jsonb)
language sql stable security invoker set search_path=pg_catalog,ototr_ops_lab as $$
 with evidence as (select s.*,
  case when greatest(last_attempt_at,last_completed_at,last_success_at,last_failure_at)>t
     or (last_outcome in ('failed','succeeded') and last_completed_at<last_attempt_at)
     or (last_outcome='succeeded' and last_completed_at is distinct from last_success_at)
     or (last_outcome='failed' and last_completed_at is distinct from last_failure_at)
     then 'unknown' else last_outcome end ex,
  (last_outcome='failed' or (last_outcome='running' and coalesce(last_completed_result='failed',false))) err
  from snapshot(t) s),
 flags as (select e.*,
  case when enabled=false then 'paused' when enabled is null or ex='unknown' then 'unknown'
    when (ex='running' and t>last_attempt_at+runtime_limit*interval '1 minute')
    or (ex<>'running' and t>coalesce(last_attempt_at+cadence*interval '1 minute',first_due_at)+grace*interval '1 minute')
    or t>coalesce(last_success_at,first_due_at)+success_limit*interval '1 minute' then 'late'
    when last_success_at is null then 'waiting' else 'on_time' end tm,
  case when source_at is null or source_at>t then 'unknown'
    when t>source_at+ttl*interval '1 minute' then 'stale' else 'fresh' end fr,
  case when not output_required then 'na' when output_due_at is null or output_at>t then 'unknown'
    when output_at is not null then 'ready' when output_due_at<t then 'missing' else 'waiting' end os
  from evidence e),
 verdict as (select q.*,(fr<>'fresh' or coverage<>'complete' or os not in ('ready','na')) stop from flags q)
 select id,ex,err,tm,fr,os,stop,
  not stop and tm='on_time' and not err and ex in ('succeeded','running'),to_jsonb(v)
 from verdict v
$$;
revoke all on function health(timestamptz) from public;
revoke all on all tables in schema ototr_ops_lab from public;
-- Kapanan dönemin yerel takvimini üretir. Etkin kategoriler için çağır.
-- Hedef gün henüz gelmediyse geçmiş dönemlerin izlenmesi delivery'den sürer.
create function expected_windows(cfg jsonb, t timestamptz)
returns table(period text, period_start date, period_end date, scheduled_at timestamptz)
language sql stable security invoker set search_path=pg_catalog as $$
 with schedules as (
  select k, cfg->'schedules'->k sched,
   date_trunc(case k when 'daily' then 'day' when 'weekly' then 'week' else 'month' end,
     t at time zone 'Europe/Istanbul')::date boundary
  from unnest(array['daily','weekly','monthly']) k
 )
 select k,(boundary-case k when 'daily' then interval '1 day' when 'weekly' then interval '1 week'
      else interval '1 month' end)::date,boundary,
   ((boundary+case when k='daily' then 0 else (sched->>'day')::int-1 end)
      +(sched->>'time')::time) at time zone 'Europe/Istanbul'
 from schedules where (sched->>'enabled')::boolean
 and exists(select 1 from jsonb_each(cfg->'categories') cat
       where (cat.value->>'enabled')::boolean and (cat.value->'periods') ? k)
$$;
revoke all on function expected_windows(jsonb,timestamptz) from public;
-- Salt okunur eşleme örnekleri. Gerçek şemalar yalnız yorum içinde.
-- Her sık ekran okumasında tarihçeyi tarama. Ayrı toplayıcıda imleç ve küçük paket,
-- ilk dolumda son sayfa + geriye doğru sınırlı dilimler. Açık runid'leri ayrıca uzlaştır.
-- Başlangıcı belirsiz, eski veya eksik taramada "never" üretme, gözlemi unknown tut.
/*
select j.jobid, j.active, d.runid, d.start_time, d.end_time,
 case when d.end_time is not null and d.status in ('succeeded','failed') then d.status
      when d.end_time is null and d.status='running' then 'running' else 'unknown' end as result
from cron.job j join cron.job_run_details d on j.jobid=d.jobid
where j.jobname='ototr-reporter' and d.runid>:cursor order by d.runid limit 100;

select a.branch_id,a.enabled,a.interval_minutes,a.last_started_at,a.last_finished_at,a.status,
       a.last_success_at,a.last_google_success_at as source_at
from public.google_review_automation a where a.branch_id=:authorized_branch;
-- Hatanın gerçek bitişi için google_review_automation_runs.finished_at, status='failed'.
-- last_error, error, return_message, command, çalışma yükü ve kimlik bilgileri istemciye çıkmaz.

select w.*, r.id, r.created_at, r.snapshot->>'generated_at' as refreshed_at
from app_private.reporter_settings s
cross join lateral ototr_ops_lab.expected_windows(s.config,statement_timestamp()) w
left join app_private.reporter_reports r on r.period=w.period
 and r.period_start=w.period_start and r.period_end=w.period_end
where s.singleton;
-- due_at = scheduled_at + tanımlanan üretim toleransı; output_at = r.created_at.
-- Yenileme anı, ilk teslim ve kaynak zamanı üç ayrı kanıttır.
*/

-- LAB_ASSERTIONS
select * from health(statement_timestamp());
rollback;
