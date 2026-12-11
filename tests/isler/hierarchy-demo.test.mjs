import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { actors, fixture, installOrg, orgCall } from './fixture.mjs';
import { hierarchy as h, seedHierarchy } from './hierarchy-demo.mjs';

test('Dokuz demo rolü: dikey ve izinli yatay görev, bağımsız kapanış ve gizlilik',async()=>{
  const {db}=await fixture();
  try{
    await installOrg(db);
    await db.exec(await readFile(new URL('../../supabase/migrations/20261211012839_task2_agent_intake.sql',import.meta.url),'utf8'));
    await seedHierarchy(db);
    const call=(who,action,data)=>orgCall(db,who,action,data);
    const task=(from,to,extra={})=>({
      id:randomUUID(),source_id:h[from].unit,target_id:h[to].unit,title:`${h[from].name} → ${h[to].name}`,
      due_on:'2030-01-31',...extra,
    });
    const directions=[
      ['ceo','gm'],['gm','franchise'],['gm','hr'],['gm','finance'],['gm','manager'],
      ['manager','sales'],['manager','secretary'],['manager','master'],
      ['master','manager'],['secretary','gm'],['sales','secretary'],['secretary','master'],
      ['finance','manager'],['manager','finance'],['hr','manager'],['franchise','manager'],
    ];
    for(const [from,to] of directions){
      const created=await call(from,'create',task(from,to,{restricted:true}));
      const accepted=await call(to,'accept',{id:created.id,version:1});
      assert.equal(accepted.owner_name,h[to].name);
      await call(to,'submit',{id:created.id,version:2,note:'Demo teslimi'});
      assert.equal((await call(from,'close',{id:created.id,version:3})).status,'closed');
    }
    for(const [from,to] of [['sales','finance'],['master','secretary'],['finance','master'],['manager','hr']]){
      await assert.rejects(call(from,'create',task(from,to)),{code:'42501'});
    }
    await assert.rejects(call('sales','create',task('gm','sales')),{code:'42501'});
    const finance=await call('gm','create',task('gm','finance',{restricted:true}));
    await assert.rejects(call('secretary','read',{id:finance.id}),{code:'42501'});
    await assert.rejects(call('hr','accept',{id:finance.id,version:1}),{code:'42501'});
    const coordinator=async (who,action,data)=>db.transaction(async tx=>{
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[who]]);
      await tx.exec('set local role authenticated');
      return (await tx.query('select public.task2_agent_intake($1,$2) as data',[action,data])).rows[0].data;
    });
    await coordinator('secretary','submit',{
      category:'complaint',source_unit:h.secretary.unit,desk_id:h.gm.unit,source_ref:'DEMO-HIERARCHY',summary:'Demo şube kontrolü',
    });
    const [record]=await coordinator('gm','list',{});
    await assert.rejects(coordinator('sales','route',{id:record.id,target_id:h.master.unit}),{code:'42501'});
    const assigned=await coordinator('gm','route',{id:record.id,target_id:h.manager.unit});
    assert.equal((await call('manager','read',{id:assigned.task_id})).status,'pending');
  }finally{await db.close();}
});
