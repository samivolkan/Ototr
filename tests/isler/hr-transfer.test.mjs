import {before,after,test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
import {fixture,actors,installOrg} from './fixture.mjs';import {seedDemoUnits} from './demo-units.mjs';import {setupHrFixture} from './hr-directory-fixture.mjs';
const migration='20261218204703_task2_transferred_person_history.sql',branch='20000000-0000-0000-0000-000000000001';let f;
before(async()=>{
 Object.assign(actors,{hq:'10000000-0000-0000-0000-000000000007',hr:'10000000-0000-0000-0000-000000000008',hqworker:'10000000-0000-0000-0000-000000000009'});
 f=await fixture();await installOrg(f.db);await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/20261211012839_task2_agent_intake.sql',import.meta.url),'utf8'));await seedDemoUnits(f.db);
 for(const name of ['20261216003944_task2_workspace_client_identity.sql','20261216014248_task2_roles_and_assignment_integrity.sql','20261216014305_task2_private_visibility_and_preferences.sql','20261216014713_task2_pending_account_assignment_guard.sql','20261216020019_task2_preserve_filtered_history_on_write.sql','20261217025016_task2_workspace_controlled_closure.sql'])await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
 await setupHrFixture(f.db,actors);
 if(process.env.HR_TRANSFER_BEFORE_FIX!=='1')await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/'+migration,import.meta.url),'utf8'));
});
after(async()=>f?.db.close());
const record=(id,assignee=actors.hq)=>({id,key:id,title:id,project:'p',creator:actors.hq,assignee,status:'progress',priority:'high',desc:'İK geçmiş kontrolü',labels:[],helpers:[],subtasks:[],attachments:[],deps:[],created:Date.now()});
async function current(){const w=await f.workspace('hq','GET');w.data.members=w.directory.map(p=>({id:p.id,name:p.name}));return w;}
test('HR branch transfer preserves old associations without blocking new work, edits and archive history',async()=>{
 const initial=await f.workspace('hq','GET');
 await f.workspace('hq','PUT',{version:initial.version,data:{members:[{id:actors.hq,name:'Merkez'},{id:actors.hqworker,name:'Çalışan'}],projects:[{id:'p',name:'Ortak proje',members:[actors.hq,actors.hqworker],private:false}],tasks:[{...record('historical',actors.hqworker),helpers:[actors.hqworker]}],comments:[],activity:[]}});
 await f.db.query('update public.app_users set branch_id=$1 where id=$2',[branch,actors.hqworker]);
 let w=await current();assert.equal(w.directory.some(p=>p.id===actors.hqworker),false);w.data.tasks.push(record('after-transfer'));
 await f.workspace('hq','PUT',{version:w.version,data:w.data});w=await current();assert.equal(w.data.tasks.find(t=>t.id==='historical').assignee,actors.hqworker);assert.ok(w.data.tasks.some(t=>t.id==='after-transfer'));
 w.data.tasks.find(t=>t.id==='historical').archived=true;await f.workspace('hq','PUT',{version:w.version,data:w.data});w=await current();assert.equal(w.data.tasks.find(t=>t.id==='historical').archived,true);assert.deepEqual(w.data.tasks.find(t=>t.id==='historical').helpers,[actors.hqworker]);
 const moved=await f.workspace('hqworker','GET');assert.equal(moved.identity.scope,branch);assert.equal((moved.data.tasks||[]).some(t=>t.id==='historical'),false);
});
test('new out-of-scope assignments, helpers, project memberships and forged closure stay rejected',async()=>{
 for(const mode of ['assignee','helpers','project','done']){
  const w=await current(),t=record('forged-'+mode);
  if(mode==='assignee')t.assignee=actors.hqworker;
  if(mode==='helpers')t.helpers=[actors.hqworker];
  if(mode==='done')t.status='done';
  if(mode==='project'){w.data.projects.push({id:'new-private',name:'Yeni gizli proje',private:true,members:[actors.hq,actors.hqworker]});t.project='new-private';}
  w.data.tasks.push(t);await assert.rejects(f.workspace('hq','PUT',{version:w.version,data:w.data}));assert.equal((await current()).data.tasks.some(x=>x.id===t.id),false);
 }
});
test('history migration is repeatable and preserves validator privileges and task data',async()=>{
 const before=await current();const acl=(await f.db.query("select prosecdef,proacl::text from pg_proc where oid='app_private.task2_workspace_dispatch(text,jsonb)'::regprocedure")).rows[0];
 await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/'+migration,import.meta.url),'utf8'));const after=await current();assert.deepEqual(after.data.tasks,before.data.tasks);assert.equal(after.version,before.version);assert.deepEqual((await f.db.query("select prosecdef,proacl::text from pg_proc where oid='app_private.task2_workspace_dispatch(text,jsonb)'::regprocedure")).rows[0],acl);
});
