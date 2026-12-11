import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { actors, fixture, installOrg, orgCall } from './fixture.mjs';
import { agentReport } from '../../ajan-ofisi/task2-agent-policy.mjs';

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
    assert.deepEqual(await call('worker','submit',request),{received:true,duplicate:false});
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
