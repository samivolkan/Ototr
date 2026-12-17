import {before,after,test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fixture,actors} from './fixture.mjs';
let f;
before(async()=>{f=await fixture();for(const name of ['20261216003944_task2_workspace_client_identity.sql','20261216014248_task2_roles_and_assignment_integrity.sql','20261216014305_task2_private_visibility_and_preferences.sql','20261216014713_task2_pending_account_assignment_guard.sql','20261216020019_task2_preserve_filtered_history_on_write.sql'])await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));await f.db.exec(await fs.readFile(new URL('../../supabase/local-demo/task2_execution_guards.sql',import.meta.url),'utf8'));});
after(async()=>f?.db.close());
const rpc=(actor,action,data)=>f.db.transaction(async tx=>{await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[actor]||'']);await tx.exec('set local role authenticated');return (await tx.query('select public.task2_execution_action($1,$2) as data',[action,data])).rows[0].data;});
async function setup(kind){
 const current=await f.workspace('admin','GET');const task={id:'test-'+kind,key:'TEST',title:'Yerel '+kind,project:'project-'+kind,assignee:actors.worker,creator:actors.admin,status:'todo',priority:'high',desc:'Güncel kaynak',labels:[],helpers:[],subtasks:[],attachments:[],deps:[],created:Date.now()};
 const data=current.data?.tasks?current.data:{members:[{id:actors.admin,name:'Yönetici'},{id:actors.worker,name:'Çalışan'},{id:actors.viewer,name:'İzleyici'}],projects:[],tasks:[],comments:[],activity:[]};
 data.projects.push({id:task.project,name:'Kontrollü '+kind,team:kind,members:[actors.worker,actors.admin],private:true});data.tasks.push(task);
 await f.workspace('admin','PUT',{version:current.version,data});return task.id;
}
for(const kind of ['finance','hr','legal'])test(`G04 database ${kind} full independent evidence-bound review`,async()=>{
 const taskId=await setup(kind);
 let r=await rpc('admin','configure',{taskId,version:0,reviewerId:actors.admin});assert.equal(r.state.stage,'assigned');
 await assert.rejects(rpc('viewer','accept',{taskId,version:1}));await assert.rejects(rpc('other','read',{taskId}));
 r=await rpc('worker','accept',{taskId,version:r.state.version});assert.equal(r.state.stage,'working');
 await assert.rejects(rpc('worker','submit',{taskId,version:r.state.version,note:''}));
 r=await rpc('worker','submit',{taskId,version:r.state.version,note:'Güncel belge incelendi, sonuç kaydı'});assert.equal(r.state.stage,'review');
 await assert.rejects(rpc('worker','approve',{taskId,version:r.state.version,note:'Kendimi onayla'}));
 // Same title with a changed source invalidates the actual DB hash.
 let w=await f.workspace('admin','GET');w.data.tasks.find(t=>t.id===taskId).desc='Kaynak revizyonu 2';await f.workspace('admin','PUT',{version:w.version,data:w.data});
 await assert.rejects(rpc('admin','approve',{taskId,version:r.state.version,note:'Eski kanıtla kapanış'}),/güncel değil/);
 r=await rpc('admin','return',{taskId,version:r.state.version,note:'Yeni kaynağa göre tekrar teslim'});
 r=await rpc('worker','submit',{taskId,version:r.state.version,note:'Revizyon 2 kanıtı teslim edildi'});
 const v=r.state.version;r=await rpc('admin','approve',{taskId,version:v,note:'Güncel teslim bağımsız incelendi'});assert.equal(r.state.stage,'closed');assert.equal(r.state.submissions.length,2);
 await assert.rejects(rpc('admin','approve',{taskId,version:v,note:'Eski sürüm'}),/sürümü/);
 w=await f.workspace('admin','GET');w.data.tasks.find(t=>t.id===taskId).status='todo';await assert.rejects(f.workspace('admin','PUT',{version:w.version,data:w.data}),/İşleyiş/);
 w=await f.workspace('admin','GET');w.data.tasks.find(t=>t.id===taskId).desc='Kapalı kanıtı gizlice değiştir';await assert.rejects(f.workspace('admin','PUT',{version:w.version,data:w.data}),/Kapalı/);
});
test('G04 database rejects raw controlled closure, self-review configuration and private table access',async()=>{
 const taskId=await setup('finance-extra');let w=await f.workspace('admin','GET');w.data.tasks.find(t=>t.id===taskId).workKind='finance';await f.workspace('admin','PUT',{version:w.version,data:w.data});
 w=await f.workspace('admin','GET');w.data.tasks.find(t=>t.id===taskId).status='done';await assert.rejects(f.workspace('admin','PUT',{version:w.version,data:w.data}),/bağımsız/);
 await assert.rejects(rpc('worker','configure',{taskId,version:0,reviewerId:actors.worker}));
 await assert.rejects(f.db.transaction(async tx=>{await tx.exec('set local role authenticated');await tx.query('select * from app_private.task2_execution')}),/permission denied/);
});

test('G15 current responsibility revokes former assignee restricted file access on the server',async()=>{
 const taskId=await setup('restricted-file');let w=await f.workspace('admin','GET');w.data.tasks.find(t=>t.id===taskId).attachments=[{id:'proof-file',name:'Örnek kanıt',restricted:true}];await f.workspace('admin','PUT',{version:w.version,data:w.data});
 const file=actor=>f.db.transaction(async tx=>{await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[actors[actor]]);await tx.exec('set local role authenticated');return (await tx.query('select public.task2_attachment_access($1,$2) as data',[taskId,'proof-file'])).rows[0].data;});
 assert.equal((await file('worker')).id,'proof-file');await assert.rejects(file('viewer'));
 w=await f.workspace('admin','GET');w.data.tasks.find(t=>t.id===taskId).assignee=actors.admin;await f.workspace('admin','PUT',{version:w.version,data:w.data});await assert.rejects(file('worker'),/sona erdi/);
});
