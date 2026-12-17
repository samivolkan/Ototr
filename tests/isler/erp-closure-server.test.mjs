import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {fixture,actors} from './fixture.mjs';
let f;
const migration='20261217025016_task2_workspace_controlled_closure.sql';
before(async()=>{
 f=await fixture();
 for(const name of ['20261124002206_task2_assignment_acceptance.sql','20261124003416_task2_semantic_assignment_revision.sql','20261124003803_task2_delivery_review.sql','20261216003944_task2_workspace_client_identity.sql','20261216014248_task2_roles_and_assignment_integrity.sql','20261216014305_task2_private_visibility_and_preferences.sql','20261216014713_task2_pending_account_assignment_guard.sql','20261216020019_task2_preserve_filtered_history_on_write.sql'])await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
 const start=await f.workspace('admin','GET');
 const task=(id,status)=>({id,key:id,title:id,project:'erp',assignee:actors.worker,creator:actors.admin,status,priority:'high',desc:'Kontrollü iş',labels:[],helpers:[],subtasks:[],attachments:[],deps:[],created:Date.now()});
 await f.workspace('admin','PUT',{version:start.version,data:{members:[{id:actors.admin,name:'Yönetici'},{id:actors.worker,name:'Çalışan'},{id:actors.viewer,name:'İzleyici'}],projects:[{id:'erp',name:'ERP',members:[actors.admin,actors.worker],private:false}],tasks:[task('active','progress'),task('history','done')],comments:[],activity:[]}});
 await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/'+migration,import.meta.url),'utf8'));
});
after(async()=>f?.db.close());
const rpc=(actor,sql,args=[])=>f.db.transaction(async tx=>{await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[actor]]);await tx.exec('set local role authenticated');return (await tx.query(sql,args)).rows[0].data;});
test('workspace API rejects raw new/bulk closure while preserving historical records and archive edits',async()=>{
 const unchanged=await f.workspace('admin','GET');
 for(const actor of ['worker','admin']){
  const w=await f.workspace(actor,'GET');w.data.tasks.find(t=>t.id==='active').status='done';
  await assert.rejects(f.workspace(actor,'PUT',{version:w.version,data:w.data}),/bağımsız inceleme/);
 }
 let w=await f.workspace('admin','GET');assert.equal(w.version,unchanged.version);assert.equal(w.data.tasks.find(t=>t.id==='active').status,'progress');
 w.data.tasks.push({...w.data.tasks[0],id:'forged-new',key:'FORGED',status:'done'});await assert.rejects(f.workspace('admin','PUT',{version:w.version,data:w.data}),/bağımsız inceleme/);
 w=await f.workspace('admin','GET');w.data.tasks.find(t=>t.id==='history').archived=true;await f.workspace('admin','PUT',{version:w.version,data:w.data});
 w=await f.workspace('admin','GET');assert.equal(w.data.tasks.find(t=>t.id==='history').status,'done');assert.equal(w.data.tasks.find(t=>t.id==='history').archived,true);
 // Applying the same policy twice neither duplicates checks nor rewrites data.
 await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/'+migration,import.meta.url),'utf8'));assert.equal((await f.workspace('admin','GET')).version,w.version);
});
test('existing acceptance and independent delivery RPC can still close and synchronize the same task',async()=>{
 const receipt=await rpc('worker',"select public.get_task2_assignment_receipt('active') as data");
 await rpc('worker',"select public.accept_task2_assignment('active',$1,$2) as data",[receipt.source_revision,randomUUID()]);
 let state=await rpc('worker',"select public.task2_delivery_action('active') as data");
 const act=(actor,action,payload)=>rpc(actor,'select public.task2_delivery_action($1,$2,$3,$4,$5,$6) as data',['active',action,state.source_revision,state.version,randomUUID(),payload]);
 state=await act('worker','submit',{reference:'record:isolated-closure'});
 await assert.rejects(act('worker','review',{decision:'approve',note:'Kendi onayım'}),/Yönetici|farklı/);
 state=await act('admin','review',{decision:'approve',note:'Güncel kanıt bağımsız incelendi'});
 state=await act('admin','close',{});assert.equal(state.state,'closed');
 const w=await f.workspace('worker','GET');assert.equal(w.data.tasks.find(t=>t.id==='active').status,'done');assert.equal(w.data.tasks.find(t=>t.id==='history').status,'done');
});
