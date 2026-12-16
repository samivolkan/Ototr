import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { actors, fixture, installOrg, orgCall } from './fixture.mjs';
import { demoUnits as u, seedDemoUnits } from './demo-units.mjs';
import { agentReport } from '../../ajan-ofisi/task2-agent-policy.mjs';

test('Canlı kaynak kuralları: tek görev, gecikme, erişim, yönlendirme ve kaynak kapanışı', async () => {
  const { db }=await fixture();
  try {
    await installOrg(db);
    await db.exec(await readFile(new URL('../../supabase/migrations/20261211012839_task2_agent_intake.sql',import.meta.url),'utf8'));
    await seedDemoUnits(db);
    await db.exec(`
      create table public.google_review_work_items(id uuid primary key,branch_id text,status text,review_snapshot jsonb);
      create table app_private.review_ops_cases(work_item_id uuid,state text,opened_at timestamptz);
      create table public.saha_visit_tasks(id uuid primary key,branch text,state text,due_on date,created_at timestamptz,title text);
    `);
    await db.exec(await readFile(new URL('../../supabase/migrations/20261211182737_task2_live_source_bridge.sql',import.meta.url),'utf8'));
    await db.query("insert into app_private.task2_source_scope(category,scope,desk_id) values('review','demo-review',$1),('sales','demo-sales',$1)",[u.hq]);
    await db.exec(`
      insert into public.google_review_work_items values
        ('00000000-0000-0000-0000-000000000001','demo-review','approval_pending','{"secret":"TEST PRIVATE"}'),
        ('00000000-0000-0000-0000-000000000002','demo-review','approval_pending','{}');
      insert into app_private.review_ops_cases values
        ('00000000-0000-0000-0000-000000000001','coordinator',now()-interval '10 hours'),
        ('00000000-0000-0000-0000-000000000002','automatic',now());
      insert into public.saha_visit_tasks values
        ('00000000-0000-0000-0000-000000000003','demo-sales','open',current_date-1,now()-interval '3 days','TEST PRIVATE'),
        ('00000000-0000-0000-0000-000000000004','outside-scope','open',current_date-1,now()-interval '3 days','TEST PRIVATE');
    `);
    const sync = async () => (await db.query('select app_private.task2_sync_live_sources() n')).rows[0].n;
    const call=(actor,action,data={})=>db.transaction(async tx=>{
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[actor]]);
      await tx.exec('set local role authenticated');
      return (await tx.query('select public.task2_agent_intake($1,$2) as data',[action,data])).rows[0].data;
    });
    assert.equal(await sync(),2);
    assert.equal(await sync(),0);
    const queue = await call('admin','list');
    assert.deepEqual(queue.map(row=>row.category).sort(),['review','sales']);
    const sales=queue.find(row=>row.category==='sales'), review=queue.find(row=>row.category==='review');
    assert.match(agentReport(review).state,/gecikti/);
    assert.doesNotMatch(JSON.stringify(await orgCall(db,'admin','list')),/TEST PRIVATE/);
    assert.deepEqual(await call('worker','list'),[]);
    await assert.rejects(call('worker','read',{id:sales.id}),{code:'42501'});
    await assert.rejects(call('admin','submit',{category:'sales'}),{code:'42501'});
    const triage=await db.query('select triage_task_id from app_private.task2_agent_cases where id=$1',[sales.id]);
    await assert.rejects(orgCall(db,'admin','accept',{id:triage.rows[0].triage_task_id,version:1}),{code:'22023'});
    const routed=await call('admin','route',{id:sales.id,target_id:u.service});
    assert.equal((await orgCall(db,'admin','read',{id:triage.rows[0].triage_task_id})).status,'cancelled');
    assert.equal((await orgCall(db,'worker','read',{id:routed.task_id})).status,'pending');
    await db.exec("update app_private.review_ops_cases set state='resolved'; update public.saha_visit_tasks set state='done';");
    await assert.rejects(call('admin','route',{id:review.id,target_id:u.service}),{code:'22023'});
    await sync();
    const open=await call('admin','list');
    assert.deepEqual(open.map(row=>row.id),[sales.id]);
    assert.equal(open[0].source_resolved,true);
  }finally{await db.close();}
});

test('Şikâyet, finans ve franchise: test kaydı ayrımı, gecikme ve ekip sınırı', async () => {
  const {db}=await fixture();
  const migrations='../../supabase/migrations/';
  const apply=async name=>db.exec(await readFile(new URL(migrations+name,import.meta.url),'utf8'));
  try{
    await installOrg(db);
    await apply('20261211012839_task2_agent_intake.sql');
    await seedDemoUnits(db);
    await db.exec(`
      create table public.google_review_work_items(id uuid primary key,branch_id text,status text);
      create table app_private.review_ops_cases(work_item_id uuid,state text,opened_at timestamptz);
      create table public.saha_visit_tasks(id uuid primary key,branch text,state text,due_on date,created_at timestamptz);
      create table public.public_complaints(id uuid primary key,source text,status text,created_at timestamptz,payload jsonb);
      create table public.support_tickets(id uuid primary key,category text,severity text,status text,sla_due_at timestamptz,created_at timestamptz);
      create table public.finance_transactions(id uuid primary key,status text,due_date date,created_at timestamptz);
      create schema finance;
      create table finance.dispute_work_items(id uuid primary key,legal_entity_id uuid,status text,created_at_utc timestamptz,response_due_at_utc timestamptz,resolution_due_at_utc timestamptz);
      create table public.public_franchise_applications(id uuid primary key,source text,status text,created_at timestamptz,payload jsonb);
      create table app_private.franchise_web_demo_tasks(application_id uuid);
      create table public.franchise_cases(id uuid primary key,created_at timestamptz);
      create table public.franchise_followup_tasks(id uuid primary key,franchise_case_id uuid,status text,due_at timestamptz);
    `);
    await apply('20261211182737_task2_live_source_bridge.sql');
    await apply('20261211184927_task2_extended_sources.sql');
    await db.query(`insert into app_private.task2_source_scope(category,scope,desk_id,target_unit) values
      ('complaint','prod-form',$1,null),('complaint','support-tickets',$1,null),
      ('finance','erp-transactions',$1,$2),('finance','finance-dispute:00000000-0000-0000-0000-000000000001',$1,$2),
      ('franchise','prod-form',$1,$3),('franchise','franchise-followups',$1,$3)`,[u.hq,u.finance,u.franchise]);
    await db.exec(`
      insert into public.public_complaints values
        (gen_random_uuid(),'prod-form','new',now()-interval '9 hours','{"name":"TEST PRIVATE"}'),
        (gen_random_uuid(),'prod-form','new',now()-interval '2 days','{"test":true}'),
        (gen_random_uuid(),'qa','new',now()-interval '2 days','{}');
      insert into public.support_tickets values(gen_random_uuid(),'QUALITY','CRITICAL','OPEN',null,now()-interval '2 hours');
      insert into public.finance_transactions values
        (gen_random_uuid(),'PARTIAL',current_date-1,now()-interval '4 days'),
        (gen_random_uuid(),'PAID',current_date-2,now()-interval '4 days');
      insert into finance.dispute_work_items values
        (gen_random_uuid(),'00000000-0000-0000-0000-000000000001','IN_PROGRESS',now()-interval '3 days',now()-interval '2 days',now()+interval '2 days'),
        (gen_random_uuid(),'00000000-0000-0000-0000-000000000002','OPEN',now()-interval '3 days',now()-interval '2 days',now());
      insert into public.public_franchise_applications values
        (gen_random_uuid(),'prod-form','new',now()-interval '2 days','{"phone":"TEST PRIVATE"}'),
        (gen_random_uuid(),'prod-form','new',now()-interval '2 days','{"demo":true}');
      insert into public.franchise_cases values('00000000-0000-0000-0000-000000000003',now()-interval '40 days');
      insert into public.franchise_followup_tasks values(gen_random_uuid(),'00000000-0000-0000-0000-000000000003','open',now()-interval '1 day');
    `);
    const sync=async()=> (await db.query('select app_private.task2_sync_live_sources() n')).rows[0].n;
    const call=(action,data={})=>db.transaction(async tx=>{
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors.admin]);
      await tx.exec('set local role authenticated');
      return (await tx.query('select public.task2_agent_intake($1,$2) as data',[action,data])).rows[0].data;
    });
    assert.equal(await sync(),6);
    assert.equal(await sync(),0);
    const list=await call('list');
    const records=await Promise.all(list.map(item=>call('read',{id:item.id})));
    assert.doesNotMatch(JSON.stringify(records),/TEST PRIVATE/);
    const finance=records.find(item=>item.source_ref.startsWith('FIN-'));
    const dispute=records.find(item=>item.source_ref.startsWith('FDW-'));
    assert.equal(finance.target_unit,u.finance);
    assert.ok(Date.parse(dispute.response_due)>Date.now());
    await assert.rejects(call('route',{id:finance.id,target_id:u.franchise}),{code:'42501'});
    await assert.rejects(call('submit',{category:'finance',source_ref:finance.source_ref}),{code:'42501'});
    await db.exec("create table public.branches(id uuid primary key,name text,is_active boolean,manager_user_id uuid)");
    await apply('20261212163500_hr_personnel_organization.sql');
    await db.query("update public.app_users set role='CEO',branch_id=null where id=$1",[actors.admin]);
    await db.query("update app_private.task2_org_members set user_id=$1 where unit_id=$2 and user_id=$3",
      [actors.worker,u.franchise,actors.other]);
    const roster=async()=> (await db.query('select public.hr_personnel_organization($1) data',[actors.admin])).rows[0].data.people;
    const employees=await roster();
    assert.ok(employees.find(p=>p.name==='Çalışan').units.some(m=>m.path.at(-1)==='Franchise'));
    assert.ok(employees.find(p=>p.name==='other').units.some(m=>m.path.at(-1)==='Finans'));
    const financeTask=(await call('route',{id:finance.id,target_id:u.finance})).task_id;
    for(const item of records.filter(r=>r.category==='franchise')){
      assert.equal(item.target_unit,u.franchise);
      assert.match(agentReport(list.find(row=>row.id===item.id)).state,/gecikti/);
      await assert.rejects(call('route',{id:item.id,target_id:u.service}),{code:'42501'});
    }
    const application=records.find(item=>item.source_ref.startsWith('FRA-'));
    const franchiseTask=(await call('route',{id:application.id,target_id:u.franchise})).task_id;
    for(const [id,owner,unauthorized,name] of [
      [financeTask,'other','worker','other'],
      [franchiseTask,'worker','other','Çalışan'],
    ]){
      await assert.rejects(orgCall(db,unauthorized,'read',{id}),{code:'42501'});
      const accepted=await orgCall(db,owner,'accept',{id,version:1});
      assert.equal(accepted.owner_name,name);
      const submitted=await orgCall(db,owner,'submit',{id,version:2,note:'Sentetik doğrulama tamamlandı'});
      assert.equal(submitted.status,'submitted');
      assert.equal((await orgCall(db,'admin','close',{id,version:3})).status,'closed');
    }
    await db.query('update public.app_users set is_active=false where id=$1',[actors.worker]);
    assert.equal((await roster()).some(p=>p.name==='Çalışan'),false);
    await assert.rejects(orgCall(db,'worker','read',{id:franchiseTask}),{code:'42501'});
    await db.exec("update public.public_complaints set status='resolved'; update public.support_tickets set status='RESOLVED';");
    await sync();
    assert.equal((await call('list')).filter(row=>row.category==='complaint').length,0);
  }finally{await db.close();}
});
