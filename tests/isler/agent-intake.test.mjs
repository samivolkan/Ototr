import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { actors, fixture, installOrg, orgCall } from './fixture.mjs';
import { agentReport } from '../../ajan-ofisi/task2-agent-policy.mjs';
import { demoUnits as u, seedDemoUnits } from './demo-units.mjs';

test('Talimat → ajan kuyruğu → koordinatör → yetkili ekip ve süre takibi', async () => {
  const { db }=await fixture();
  const hq='30000000-0000-0000-0000-000000000001', branch='30000000-0000-0000-0000-000000000002';
  try {
    await installOrg(db);
    await db.exec(await readFile(new URL('../../supabase/migrations/20261211012839_task2_agent_intake.sql', import.meta.url),'utf8'));
    await db.query("insert into app_private.task2_org_units(id,parent_id,name,kind) values($1,null,'Koordinatör','headquarters'),($2,$1,'Şube','branch')",[hq,branch]);
    await db.query("insert into app_private.task2_org_members values($1,$2,'manage'),($3,$4,'manage'),($3,$5,'view')",[hq,actors.admin,branch,actors.worker,actors.viewer]);
    await db.query('insert into app_private.task2_agent_desks values($1)',[hq]);
    const call=(name,action,payload={},role='authenticated')=>db.transaction(async tx=>{
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[name]]);
      await tx.exec(role==='anon'?'set local role anon':'set local role authenticated');
      return (await tx.query('select public.task2_agent_intake($1,$2) as data',[action,payload])).rows[0].data;
    });
    const request={desk_id:hq,source_unit:branch,category:'complaint',source_ref:'S-100',summary:'Fren kontrolü istendi',safety:true};
    assert.equal((await call('worker','directory')).sources[0].desks[0].id,hq);
    await assert.rejects(call('admin','list',{},'anon'),{code:'42501'});
    await assert.rejects(call('viewer','submit',request),{code:'42501'});
    assert.deepEqual(await call('worker','submit',request),{received:true,duplicate:false,risk_upgraded:false});
    assert.equal((await call('worker','submit',request)).duplicate,true);
    assert.deepEqual(await call('worker','list'),[]);
    const [row]=await call('admin','list');
    assert.equal(row.stage,'direct');
    assert.equal('summary' in row,false);
    await assert.rejects(call('worker','read',{id:row.id}),{code:'42501'});
    const detail=await call('admin','read',{id:row.id});
    assert.equal(detail.summary,request.summary);
    assert.equal(Date.parse(detail.progress_due)-Date.parse(detail.response_due),23*3600000);
    assert.match(agentReport(row,Date.parse(detail.response_due)+1).state,/gecikti/);
    await assert.rejects(call('admin','route',{id:row.id,target_id:'40000000-0000-0000-0000-000000000001'}),{code:'42501'});
    let assigned=await call('admin','route',{id:row.id,target_id:branch});
    await assert.rejects(call('admin','route',{id:row.id,target_id:branch}),{code:'22023'});
    assert.equal((await call('admin','list'))[0].stage,'ack');
    await orgCall(db,'worker','decline',{id:assigned.task_id,version:1,note:'Düzeltme gerekli'});
    assert.equal((await call('admin','list'))[0].stage,'reroute');
    assigned=await call('admin','route',{id:row.id,target_id:branch});
    assert.equal((await db.query('select count(*)::int as count from app_private.task2_agent_routes')).rows[0].count,2);
    await orgCall(db,'worker','accept',{id:assigned.task_id,version:1});
    assert.equal((await call('admin','list'))[0].stage,'progress');
    await orgCall(db,'worker','submit',{id:assigned.task_id,version:2,note:'Kontrol edildi'});
    assert.equal((await call('admin','list'))[0].stage,'review');
    await orgCall(db,'admin','close',{id:assigned.task_id,version:3});
    assert.deepEqual(await call('admin','list'),[]);
  } finally {await db.close();}
});

test('Dokuz demo biriminde şikâyet, finans, franchise ve yönetim akışları', async () => {
  const { db } = await fixture();
  try {
    await installOrg(db);
    await db.exec(await readFile(new URL('../../supabase/migrations/20261211012839_task2_agent_intake.sql', import.meta.url),'utf8'));
    await seedDemoUnits(db);
    const send = (actor, action, data = {}) => db.transaction(async tx => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [actors[actor]]);
      await tx.exec('set local role authenticated');
      return (await tx.query('select public.task2_agent_intake($1,$2) as data',[action,data])).rows[0].data;
    });
    const input = (category, ref, extras = {}) => ({
      category, source_ref: ref, summary: 'Demo inceleme kaydı',
      desk_id: u.coordinator, source_unit: u.branch, ...extras,
    });
    const request = input('complaint','SIK-DEMO-1');
    await send('worker','submit',request);
    const complaint = (await send('admin','list'))[0];
    const complaintTask = (await send('admin','route',{id:complaint.id,target_id:u.service})).task_id;
    const regular = await send('admin','read',{id:complaint.id});
    assert.equal((await send('worker','submit',{...request,safety:true,summary:'Fren kontrolü gerekli'})).risk_upgraded,true);
    const upgraded = await send('admin','read',{id:complaint.id});
    assert.equal(upgraded.summary,request.summary);
    assert.equal(upgraded.risk_note,'Fren kontrolü gerekli');
    assert.ok(Date.parse(upgraded.response_due) < Date.parse(regular.response_due));
    assert.equal((await orgCall(db,'worker','read',{id:complaintTask})).priority,'urgent');
    await assert.rejects(orgCall(db,'viewer','read',{id:complaintTask}),{code:'42501'});
    await assert.rejects(orgCall(db,'worker','accept',{id:complaintTask,version:1}),{code:'40001'});
    await orgCall(db,'worker','accept',{id:complaintTask,version:2});
    await orgCall(db,'worker','submit',{id:complaintTask,version:3,note:'Kontrol tamamlandı'});
    await orgCall(db,'admin','close',{id:complaintTask,version:4});
    assert.equal((await send('admin','list')).some(row=>row.id===complaint.id),false);

    const reopenedRequest = input('complaint','SIK-DEMO-2');
    await send('worker','submit',reopenedRequest);
    const reopenedId = (await send('admin','list'))[0].id;
    const closedTask = (await send('admin','route',{id:reopenedId,target_id:u.service})).task_id;
    await orgCall(db,'worker','accept',{id:closedTask,version:1});
    await orgCall(db,'worker','submit',{id:closedTask,version:2,note:'Kontrol tamamlandı'});
    await orgCall(db,'admin','close',{id:closedTask,version:3});
    assert.equal((await send('worker','submit',{...reopenedRequest,safety:true})).risk_upgraded,true);
    assert.equal((await send('admin','list')).find(row=>row.id===reopenedId).stage,'direct');
    assert.equal((await orgCall(db,'worker','read',{id:closedTask})).status,'closed');

    const scenarios = [
      {category:'finance', unit:u.finance, owner:'other', ref:'FIN-DEMO-1'},
      {category:'franchise', unit:u.franchise, owner:'other', ref:'FRA-DEMO-1'},
      {category:'directive', unit:u.service, owner:'worker', ref:'YON-DEMO-1'},
    ];
    for (const item of scenarios) {
      await send('worker','submit',input(item.category,item.ref));
      const record = (await send('admin','list')).find(row=>row.category===item.category);
      await assert.rejects(send('admin','route',{id:record.id,target_id:u.peerBranch}),{code:'42501'});
      const task = (await send('admin','route',{id:record.id,target_id:item.unit})).task_id;
      await orgCall(db,item.owner,'accept',{id:task,version:1});
      if (item.category==='finance') {
        await db.query("update app_private.task2_org_members set permission='view' where unit_id=$1 and user_id=$2",[item.unit,actors.other]);
        assert.equal((await send('admin','list')).find(row=>row.id===record.id).stage,'unassigned');
        await db.query("update app_private.task2_org_members set permission='manage' where unit_id=$1 and user_id=$2",[item.unit,actors.other]);
      }
      await orgCall(db,item.owner,'submit',{id:task,version:2,note:'Sonuç hazır'});
      await orgCall(db,'admin','return',{id:task,version:3,note:'Kayıt referansını ekle'});
      assert.equal((await send('admin','list')).find(row=>row.id===record.id).stage,'correction');
      await orgCall(db,item.owner,'submit',{id:task,version:4,note:'Referans tamamlandı'});
      await orgCall(db,'admin','close',{id:task,version:5});
      assert.equal((await send('admin','list')).some(row=>row.id===record.id),false);
    }
  } finally { await db.close(); }
});
