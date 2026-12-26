import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const dir=new URL('../supabase/migrations/',import.meta.url);
const migration=readFileSync(new URL(readdirSync(dir).find(n=>n.endsWith('_reporter_observed_run_health.sql')),dir),'utf8');
const mockRPCs=`
 create function public.office_reporter(text,jsonb,uuid) returns jsonb language plpgsql as $rpc$
 begin
  if not app_private.franchise_office_manager() then raise exception 'denied'; end if;
  return jsonb_build_object('scheduler',jsonb_build_object('active',exists(select 1 from cron.job where jobname='ototr-reporter' and active),'last_run',(select end_time from cron.job_run_details where jobid=(select jobid from cron.job where jobname='ototr-reporter') and end_time is not null order by runid desc limit 1)));
 end $rpc$;
 create function public.office_review_operations(text,uuid,integer,text) returns jsonb language plpgsql as $rpc$
 declare coordinator boolean:=true;management boolean:=false;
 begin
  if not (coordinator or management) then raise exception 'denied'; end if;
  return jsonb_build_object('health',(select jsonb_build_object('last_finished_at',last_finished_at)
        from public.google_review_automation where branch_id='branch-google-nilufer'));
 end $rpc$;
`;
const schema=`
create role anon; create role authenticated;
create schema cron; create schema app_private; create schema auth;
create function auth.uid() returns uuid language sql as $$select '00000000-0000-0000-0000-000000000001'::uuid$$;
create function app_private.franchise_office_manager() returns boolean language sql as $$select true$$;
create table public.app_users(id uuid,auth_user_id uuid,is_active boolean,role text,full_name text);
insert into public.app_users values(auth.uid(),auth.uid(),true,'GENERAL_MANAGER','test');
create table app_private.reporter_settings(singleton boolean,owner_id uuid,config jsonb,version integer);
insert into app_private.reporter_settings values(true,auth.uid(),'{}',1);
create table app_private.reporter_reports(id uuid,period text,period_start date,created_at timestamptz,status text);
create table app_private.reporter_events(id uuid);
create table app_private.reporter_actions(status text,due_date date,created_at timestamptz);
create table app_private.office_decision_desks(owner_id uuid);
create table app_private.review_ops_cases(work_item_id uuid,state text,reason text,revision integer,attempts integer,opened_at timestamptz,decision_note text,next_attempt_at timestamptz,last_attempt_at timestamptz,assigned_approver_id uuid);
create table app_private.review_ops_daily(local_date date,management_presented_at timestamptz);
create table app_private.review_ops_events(id uuid,work_item_id uuid,action text,state text,at timestamptz);
create table public.google_review_work_items(id uuid,status text,review_snapshot jsonb,connection_id text,branch_id text,kind text);
create table public.google_review_automation(branch_id text,enabled boolean,status text,last_started_at timestamptz,last_finished_at timestamptz,last_success_at timestamptz,last_google_success_at timestamptz,next_run_at timestamptz,reviewed integer,interval_minutes int);
create table public.google_review_automation_runs(branch_id text,status text,finished_at timestamptz,error text);
create table cron.job(jobid bigint,jobname text,active boolean,database text default current_database(),username text default current_user);
create table cron.job_run_details(runid bigint primary key,jobid bigint,start_time timestamptz,end_time timestamptz,status text,return_message text);
create function cron.schedule(text,text,text) returns bigint language sql as $$insert into cron.job(jobid,jobname,active) values(2,$1,true) returning jobid$$;
insert into cron.job(jobid,jobname,active) values(1,'ototr-reporter',true);
insert into cron.job_run_details values(101,1,'2026-12-01 10:00Z','2026-12-01 10:01Z','succeeded','private-value'),(102,9,now(),now(),'failed','foreign');
insert into public.google_review_automation(branch_id,enabled,status,last_finished_at) values('branch-google-nilufer',true,'succeeded',now());
insert into public.google_review_automation_runs values('branch-google-nilufer','failed','2026-12-01 10:07Z','private-value'),('other','failed',now(),'foreign'),('branch-google-nilufer','succeeded',now(),null);
`;
test('Raportör gerçek çalışma sözleşmesi • bellek içi PostgreSQL',async t=>{
 const {PGlite}=await import(process.env.OTOTR_PGLITE_MODULE||'@electric-sql/pglite');
 const db=new PGlite();
 const one=async q=>(await db.query(q)).rows[0];
 const read=async()=> (await one("select public.office_reporter('read','{}',null)->'scheduler' as s")).s;
 try {
  await db.exec(schema);
  await db.exec(process.env.LOCAL_OFFICE_FIXTURE ? readFileSync(process.env.LOCAL_OFFICE_FIXTURE,'utf8'):mockRPCs);
  await db.exec('begin;\n'+migration+'\ncommit;');
  await t.test('yalnız ilgili iş ve bitmiş kayıtlar',async()=>{
   const s=await read();assert.equal(s.last_run,s.last_success_at);assert.equal(s.last_failure_at,null);assert.equal(s.active,true);
   assert.equal(s.health_version,1);assert.ok(!JSON.stringify(s).includes('private-value'));
  });
  await t.test('hata özet saatini beklemez, başlangıç başarıyı değiştirmez',async()=>{
   await db.exec("insert into cron.job_run_details values(156,1,'2026-12-01 10:05Z','2026-12-01 10:06Z','failed',null),(240,1,'2026-12-01 10:10Z',null,'running',null)");
   const s=await read();assert.equal(s.last_status,'running');assert.equal(s.last_completed_status,'failed');assert.equal(s.last_failure_at,s.last_run);assert.notEqual(s.last_success_at,s.last_run);
   await db.exec('select app_private.reporter_health_rollup()');
   assert.deepEqual(await read(),s);
  });
  await t.test('sonradan tamamlanan çalışma ve toparlanma',async()=>{
   await db.exec("update cron.job_run_details set status='succeeded',end_time='2026-12-01 10:11Z' where runid=240;select app_private.reporter_health_rollup()");
   const s=await read();assert.equal(s.last_status,'succeeded');assert.equal(s.last_success_at,s.last_run);
   assert.match(s.last_failure_at,/10:06/);
   await db.exec("delete from cron.job_run_details where runid<190");
   assert.equal((await read()).last_failure_at,s.last_failure_at);
  });
  await t.test('Nilüfer geçmişinde son hata ayrıdır',async()=>{
   const r=await one("select public.office_review_operations('read',null,null,null)->'health' as h");
   assert.match(r.h.last_failure_at,/10:07/);assert.ok(!JSON.stringify(r.h).includes('private-value'));
  });
  await t.test('özel özet doğrudan istemciye açılmaz',async()=>{
   for(const role of ['anon','authenticated']){
    const r=await one("select has_function_privilege('"+role+"','app_private.reporter_health_read()','execute') as a,has_function_privilege('"+role+"','app_private.reporter_health_rollup()','execute') as b,has_table_privilege('"+role+"','app_private.reporter_health_checkpoint','select') as c");
    assert.deepEqual(r,{a:false,b:false,c:false});
   }
  });
  await t.test('kayıt bulunamadı ve devre dışı farklıdır',async()=>{
   await db.exec('update cron.job set active=false where jobid=1');assert.equal((await read()).active,false);assert.equal((await read()).job_found,true);
   await db.exec('delete from cron.job where jobid=1');assert.equal((await read()).job_found,false);
  });
 }finally{await db.close()}
});
