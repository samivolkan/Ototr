import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

const engine = process.env.OTOTR_TEST_PGLITE;
const coordinator = '10000000-0000-4000-8000-000000000001';
const management = '10000000-0000-4000-8000-000000000002';
const outsider = '10000000-0000-4000-8000-000000000003';

test('review operations isolate authorization, cap retries, keep replies, and deliver a single local-day report', {
  skip: !engine && 'Set OTOTR_TEST_PGLITE to an installed PGlite entry point',
}, async t => {
  const { PGlite } = await import(pathToFileURL(engine));
  const db = new PGlite();
  t.after(() => db.close());
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema app_private; create schema auth; create schema cron;
    create function cron.schedule(text,text,text) returns bigint language sql as $$select 1::bigint$$;
    create function auth.uid() returns uuid language sql as $$select nullif(current_setting('app.test_actor', true),'')::uuid$$;
    create table public.app_users(id uuid primary key,auth_user_id uuid unique,is_active boolean,role text);
    create table app_private.reporter_settings(singleton boolean,owner_id uuid);
    insert into public.app_users values
      ('${coordinator}','${coordinator}',true,'OPERATIONS'),
      ('${management}','${management}',true,'GENERAL_MANAGER'),
      ('${outsider}','${outsider}',true,'BRANCH_MANAGER');
    insert into app_private.reporter_settings values(true,'${coordinator}');
    create table public.google_review_policies(connection_id text primary key, auto_reply_enabled boolean);
    insert into public.google_review_policies values('ototr-primary',true);
    create table public.google_review_work_items(
      id uuid primary key, connection_id text default 'ototr-primary', branch_id text default 'branch-google-nilufer',
      account_id text default '1', location_id text default '2', review_id text not null,
      kind text not null default 'reply', status text not null, review_snapshot jsonb default '{}',
      draft_source text not null default 'manual', reply_text text not null default '', approved_by uuid, approved_at timestamptz,
      published_at timestamptz, attempt_id uuid, updated_at timestamptz default now(), updated_by uuid,
      version integer not null default 1, last_error text, constraint google_review_work_status check(true)
    );
    create table public.google_review_ai_generations(
      connection_id text, branch_id text, review_id text, failure_code text, created_at timestamptz default now(), status text default 'failed'
    );
    create table public.google_review_audit_log(
      entity_id text, connection_id text, action text, before_state jsonb, after_state jsonb, created_at timestamptz
    );
    create table public.google_review_automation(
      branch_id text, enabled boolean, status text, last_success_at timestamptz, last_google_success_at timestamptz,
      reviewed integer, next_run_at timestamptz, last_finished_at timestamptz
    );
  `);
  await db.exec(await readFile(new URL('../supabase/migrations/20261207221446_review_operations.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261207223837_review_recovery_followup.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261207230750_review_close_unanswered.sql', import.meta.url), 'utf8'));
  await db.exec(await readFile(new URL('../supabase/migrations/20261207231100_review_reopen_thanks.sql', import.meta.url), 'utf8'));
  const conflict = '20000000-0000-4000-8000-000000000001';
  const unknown = '20000000-0000-4000-8000-000000000002';
  const transient = '20000000-0000-4000-8000-000000000003';
  const permanent = '20000000-0000-4000-8000-000000000004';
  await db.exec(`
    insert into public.google_review_ai_generations(connection_id,branch_id,review_id,failure_code) values
      ('ototr-primary','branch-google-nilufer','transient','validation_502'),
      ('ototr-primary','branch-google-nilufer','permanent','provider_401');
    insert into public.google_review_work_items(id,review_id,status,review_snapshot,reply_text,approved_by,approved_at) values
      ('${conflict}','conflict','publish_failed','{"reply_conflict":true,"current_reply":"Existing Google answer"}','Draft',null,null),
      ('${unknown}','unknown','publish_unknown','{}','Draft','${coordinator}',now()),
      ('${transient}','transient','draft_failed','{}','',null,null),
      ('${permanent}','permanent','draft_failed','{}','',null,null);
    select app_private.review_ops_refresh();
    select app_private.review_ops_refresh();
  `);
  assert.equal((await db.query('select * from app_private.review_ops_cases')).rows.length, 4);
  assert.equal((await db.query("select * from app_private.review_ops_events where action='coordinator_assigned'")).rows.length, 2);
  for (const [kind, id, cap] of [['draft', transient, 2], ['verify', unknown, 6]]) {
    for (let attempt = 0; attempt < cap; attempt++) {
      const claim = await db.query('select * from public.google_review_ops_claim($1)', [kind]);
      assert.equal(claim.rows[0]?.id, id);
      assert.equal((await db.query('select * from public.google_review_ops_claim($1)', [kind])).rows.length, 0);
      await db.query('update app_private.review_ops_cases set next_attempt_at=now() where work_item_id=$1', [id]);
    }
    assert.equal((await db.query('select * from public.google_review_ops_claim($1)', [kind])).rows.length, 0);
    assert.deepEqual((await db.query('select state,attempts from app_private.review_ops_cases where work_item_id=$1',[id])).rows[0],
      { state:'coordinator',attempts:cap });
  }
  const activate = actor => db.query("select set_config('app.test_actor',$1,false)", [actor]);
  const rpc = (action, id = null, revision = null, note = null) =>
    db.query('select public.office_review_operations($1,$2,$3,$4) as result', [action,id,revision,note])
      .then(value => value.rows[0].result);
  await activate(outsider);
  await assert.rejects(rpc('read'), { code:'42501' });
  await activate(management);
  assert.deepEqual((await rpc('read')).cases, []);
  await assert.rejects(rpc('preserve',conflict,1), { code:'42501' });
  await activate(coordinator);
  assert.equal((await rpc('escalate',conflict,1,'Onaylı mevcut Google yanıtı korunsun mu?')).state,'management');
  await assert.rejects(rpc('escalate',conflict,1,'Repeated request should fail'), { code:'40001' });
  await activate(management);
  assert.equal((await rpc('read')).cases[0].work_item_id,conflict);
  assert.equal((await rpc('preserve',conflict,2)).state,'resolved');
  const work = (await db.query('select status,review_snapshot,published_at from public.google_review_work_items where id=$1',[conflict])).rows[0];
  assert.deepEqual(work, { status:'reply_preserved',review_snapshot:{reply_conflict:true,current_reply:'Existing Google answer'},published_at:null });
  await db.exec("insert into public.google_review_ai_generations(connection_id,branch_id,review_id,failure_code,created_at) values ('ototr-primary','branch-google-nilufer','other','',now());");
  await db.exec("update public.google_review_ai_generations set status='succeeded',created_at=now()+interval '1 second' where review_id='other';");
  assert.equal((await db.query("select * from public.google_review_ops_claim('draft')")).rows[0]?.id, permanent);
  await db.query("update public.google_review_work_items set status='preparing',attempt_id=gen_random_uuid() where id=$1",[permanent]);
  await db.query(`update public.google_review_work_items set status='approval_pending',attempt_id=null,reply_text='Draft only',
    draft_source='openai',review_snapshot='{"ai_analysis":{"requires_human_review":false}}' where id=$1`,[permanent]);
  assert.equal((await db.query("select review_snapshot#>>'{ai_analysis,requires_human_review}' held from public.google_review_work_items where id=$1",[permanent])).rows[0].held,'true');
  const declined = '20000000-0000-4000-8000-000000000005';
  await db.query(`insert into public.google_review_work_items(id,review_id,status,reply_text,review_snapshot)
    values ($1,'declined','publish_failed','Draft','{"rating":5,"rejection":{"reason":"iptal"}}')`,[declined]);
  await db.exec('select app_private.review_ops_refresh()');
  await activate(coordinator);
  await rpc('escalate',declined,1,'Whether to close without responding');
  await assert.rejects(rpc('close_unanswered',declined,2,'Close without sending a reply'),{code:'42501'});
  await activate(management);
  assert.equal((await rpc('close_unanswered',declined,2,'Close without sending a reply')).state,'resolved');
  assert.equal((await db.query('select status from public.google_review_work_items where id=$1',[declined])).rows[0].status,'cancelled');
  assert.equal((await rpc('reopen_thanks',declined,3,'Prepare a fresh positive reply for coordinator review')).state,'automatic');
  assert.equal((await db.query('select status from public.google_review_work_items where id=$1',[declined])).rows[0].status,'draft_failed');
  await assert.rejects(rpc('reopen_thanks',declined,3,'Repeated request should fail'), {code:'40001'});
  const prior = '2026-12-07';
  await db.query(`insert into app_private.review_ops_events(work_item_id,action,at) values
    ($1,'published','2026-12-06T21:00:00Z'),
    ($2,'published','2026-12-07T20:59:59Z'),
    ($3,'published','2026-12-07T21:00:00Z'),
    ($3,'verification_attempt','2026-12-07T20:59:00Z')`,[conflict,unknown,transient]);
  await db.exec(`insert into public.google_review_audit_log values
    ('${unknown}','ototr-primary','verify_reply','{"status":"publish_unknown"}','{"status":"published"}','2026-12-07T20:50:00Z');
    select app_private.review_ops_day('${prior}');`);
  const first = (await db.query('select * from app_private.review_ops_daily')).rows[0];
  await db.exec(`select app_private.review_ops_day('${prior}');`);
  assert.deepEqual((await db.query('select * from app_private.review_ops_daily')).rows, [first]);
  assert.equal(first.snapshot.verified, 2);
  assert.equal(first.snapshot.actions.verification_attempt, 1);
  assert.ok(first.generated_at <= first.coordinator_processed_at &&
    first.coordinator_processed_at <= first.management_presented_at);
});
