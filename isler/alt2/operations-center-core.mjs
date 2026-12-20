import {operatingContext,scopedTasks,taskStage,taskUnit,dueTime,overdue,istanbulDay,validDate} from '../gr8r/src/features/operations-context.mjs';
import {managementReport} from '../gr8r/src/features/operations-management.mjs';
import {workload} from '../gr8r/src/features/operations-pilot.mjs';
import {ensureLifecycle,ensureOperations,canReview,managesTask,stageDeadline,scanEscalations,advanceLifecycle} from '../gr8r/src/features/task-lifecycle.mjs';
import {FLOW_PLANS,startFlow,flowVisible,flowActions,advanceFlow} from '../gr8r/src/features/workflow-engine.mjs';
import {mayReadTask} from '../gr8r/src/core/task-permissions.mjs';

export const SOURCES={reviews:{label:'Google yorum',unit:'reviews',agent:'REV-01'},sales:{label:'Satış',unit:'sales',agent:'SALE-02'},complaints:{label:'Şikâyet',unit:'complaints',agent:'COM-01'},finance:{label:'Finans',unit:'finance',agent:'FIN-02'},franchise:{label:'Franchise',unit:'franchise',agent:'FRA-01'},hr:{label:'İK',unit:'hr',agent:'HR-01'},legal:{label:'Hukuk',unit:'hq',agent:'FRA-02'},marketing:{label:'Pazarlama',unit:'marketing',agent:'SEO-03'},branch:{label:'Şube operasyonu',unit:'branch',agent:'OPS-01'}};
export const centerState=d=>d.taskOperations?.smartCenter||{cases:[],schedules:[],decisions:[]};
const mutable=d=>{const ops=ensureOperations(d);return ops.smartCenter||=( {cases:[],schedules:[],decisions:[]} );};
const member=(d,id)=>d.members.find(p=>p.id===id);
const active=p=>p?.status==='active'&&p.role!=='Guest';
const admin=(d,id)=>active(member(d,id))&&['Owner','Admin'].includes(member(d,id).role);
const manager=(d,id)=>active(member(d,id))&&operatingContext(d,id).role!=='employee';
const coordinator=(d,id)=>active(member(d,id))&&operatingContext(d,id).role==='coordinator';
const teams=p=>p.demoTeams||[p.team];
const uid=prefix=>prefix+'-'+crypto.randomUUID();
const fail=m=>{throw Error(m);};
const project=(d,t)=>d.projects.find(p=>p.id===t.project);
const readable=(d,t,actor)=>!!t&&!t.archived&&!project(d,t)?.archived&&mayReadTask(t,project(d,t),member(d,actor));
const canUnit=(d,actor,unit)=>admin(d,actor)||coordinator(d,actor)||manager(d,actor)&&operatingContext(d,actor).units.includes(unit);
const authority=(d,actor)=>admin(d,actor)?actor:d.members.find(p=>admin(d,p.id)&&p.role==='Admin')?.id||d.members.find(p=>admin(d,p.id))?.id;
const reviewerFor=(d,owners)=>d.members.filter(p=>admin(d,p.id)&&!owners.includes(p.id)).sort((a,b)=>Number(b.role==='Admin')-Number(a.role==='Admin')||a.id.localeCompare(b.id))[0]?.id;
const unitName=(d,id)=>d.teams.find(t=>t.id===id)?.name||id;

export function visibleTasks(d,actor){
 const ctx=operatingContext(d,actor),base=scopedTasks(d,actor,{scope:ctx.scope});
 if(!coordinator(d,actor))return base;
 return d.tasks.filter(t=>readable(d,t,actor)&&(base.includes(t)||flowVisible(d,t,actor)||t.operationCaseId&&t.observers?.includes(actor)));
}
export function rankOwners(d,unit,excluded=[]){
 return d.members.filter(p=>active(p)&&teams(p).includes(unit)&&!excluded.includes(p.id)).map(p=>{
  const tasks=d.tasks.filter(t=>t.assignee===p.id&&!t.archived&&taskStage(t)!=='closed');
  const cap=d.taskOperations?.capacity?.[p.id],minutes=tasks.reduce((n,t)=>n+Math.max(0,Number(t.estimateMinutes)||0),0);
  return {id:p.id,name:p.name,count:tasks.length,minutes,availability:cap?.availability||'Bilinmiyor',remaining:Number.isFinite(cap?.minutes)?Math.max(0,cap.minutes-minutes):null,supervisor:manager(d,p.id)};
 }).filter(x=>x.availability!=='İzinli').sort((a,b)=>Number(a.availability==='Sınırlı')-Number(b.availability==='Sınırlı')||Number(a.remaining===0)-Number(b.remaining===0)||a.count-b.count||a.minutes-b.minutes||Number(b.supervisor)-Number(a.supervisor)||a.id.localeCompare(b.id));
}
function routePlan(d,source,branch){
 const plan=FLOW_PLANS[source],unit=SOURCES[source].unit==='branch'?branch:SOURCES[source].unit;
 const targetUnits=plan?plan.steps.map(step=>step[1]==='branch'?branch:step[1]):[unit];
 const candidates=d.members.filter(p=>admin(d,p.id));
 for(const reviewer of candidates){
  const owners=targetUnits.map(u=>rankOwners(d,u,[reviewer.id])[0]?.id);
  if(owners.every(Boolean))return {owners,reviewer:reviewer.id,targetUnits};
 }
 fail('Aktif sorumlu ve bağımsız yönetici eşlemesi bulunamadı.');
}
function makeTask(d,{id,title,unit,owner,reviewer,actor,source,sourceRef,priority,due,now,observers=[],description,recurrenceKey}){
 const p=d.projects.find(p=>p.team===unit&&!p.archived&&(!p.private||p.members?.includes(owner)||admin(d,actor)));
 if(!p)fail('Yetkili birim projesi bulunamadı.');
 const existing=d.tasks.find(t=>t.id===id);if(existing)return existing;
 const prefix=p.key+'-',max=Math.max(p.seq||200,...d.tasks.filter(t=>t.key?.startsWith(prefix)).map(t=>Number(t.key.slice(prefix.length))).filter(Number.isSafeInteger));
 const t={id,key:prefix+(max+1),title,project:p.id,creator:actor,assignee:owner,reviewerId:reviewer,status:'todo',workKind:'operation',priority,sourceType:'agent',sourceId:sourceRef,agentId:SOURCES[source]?.agent||'OPS-01',targetUnitId:unit,desc:description,due,created:now,updated:now,labels:[],subtasks:[],attachments:[],deps:[],helpers:[],participants:[],observers,order:now,recurrenceKey};
 if(!canReview(d,t,reviewer))fail('Bağımsız yetkili yönetici gerekli.');
 ensureLifecycle(d,t,now);d.tasks.push(t);
 if(!d.notifs.some(n=>n.id==='center-'+id))d.notifs.unshift({id:'center-'+id,task:id,project:p.id,recipient:owner,by:actor,type:'assign',text:'size görev atadı',snippet:'Akıllı Operasyon Merkezi',at:now,read:false});
 return t;
}
export function intake(d,actor,{source,reference,branch='branch',priority='medium'},now=Date.now()){
 if(!SOURCES[source]||!['low','medium','high','urgent'].includes(priority))fail('Geçerli kaynak ve öncelik gerekli.');
 if(!d.teams.some(t=>t.id===branch&&t.kind==='branch'))fail('Geçerli şube gerekli.');
 const unit=SOURCES[source].unit==='branch'?branch:SOURCES[source].unit;
 if(!canUnit(d,actor,unit))fail('Bu kaynak için yönetim yetkisi gerekli.');
 if(!/^[a-zA-Z0-9_-]{3,80}$/.test(reference))fail('Kaynak numarası 3–80 harf, rakam veya tire olmalı.');
 const state=mutable(d),key=source+':'+reference.toLowerCase();
 const prior=state.cases.find(c=>c.key===key);if(prior)return {record:prior,duplicate:true};
 const route=routePlan(d,source,branch),managerId=authority(d,actor);if(!managerId)fail('Otomatik atama için yetkili yönetici eşlemesi gerekli.');
 const record={id:uid('ops'),key,source,reference,unit,branch,priority,initiator:actor,authority:managerId,owners:route.owners,reviewer:route.reviewer,targetUnits:route.targetUnits,createdAt:now};
 const observers=[...new Set(['demo-volkan',actor].filter(id=>active(member(d,id))&&!route.owners.includes(id)&&id!==route.reviewer))];
 let task;
 if(FLOW_PLANS[source]){
  const result=startFlow(d,{plan:source,sourceRef:reference,summary:SOURCES[source].label+' · sentetik ajan kaydı '+reference,origin:'agent',owners:route.owners,reviewer:route.reviewer,observers},managerId,now);
  task=result.task;record.runId=task.workflowMeta.run.id;
  if(result.duplicate)record.existing=true;
  else{task.creator=actor;task.priority=priority;task.operationCaseId=record.id;task.workflowMeta.run.operationCaseId=record.id;task.workflowMeta.run.branch=branch;const entry=d.activity.find(e=>e.task===task.id);if(entry){entry.by=actor;entry.extra=(entry.extra||'')+' · Demo otomatik atama yetkisi: '+managerId;}}
 }else task=makeTask(d,{id:uid('ops-task'),title:SOURCES[source].label+' kaydını incele',unit,owner:route.owners[0],reviewer:route.reviewer,actor:managerId,source,sourceRef:reference,priority,due:istanbulDay(now+86400000),now,observers,description:'Sentetik ajan kaydı; kanıt ve bağımsız onay gerekli.'});
 task.operationCaseId=record.id;record.taskId=task.id;state.cases.push(record);return {record,duplicate:false};
}
export function caseTasks(d,c){return d.tasks.filter(t=>t.id===c.taskId||c.runId&&t.workflowMeta?.run?.id===c.runId);}
export function caseStatus(d,c){const ts=caseTasks(d,c);if(ts.some(t=>t.workflowMeta?.error||t.workflowMeta?.blocked))return 'Engel';if(ts.length&&ts.every(t=>taskStage(t)==='closed')&&(!c.runId||ts.length===FLOW_PLANS[c.source].steps.length))return 'Kapandı';if(ts.some(t=>taskStage(t)==='review'))return 'Onay bekliyor';return 'Açık';}
export function visibleCases(d,actor){return centerState(d).cases.filter(c=>admin(d,actor)||coordinator(d,actor)||caseTasks(d,c).some(t=>readable(d,t,actor)&&visibleTasks(d,actor).includes(t))||manager(d,actor)&&operatingContext(d,actor).units.includes(c.unit));}
export function createSchedule(d,actor,{unit,frequency,title},now=Date.now()){
 if(!manager(d,actor)||coordinator(d,actor)||!canUnit(d,actor,unit)||!d.teams.some(t=>t.id===unit))fail('Periyodik plan için birim yöneticisi gerekli.');
 if(!['daily','weekly','monthly'].includes(frequency)||!String(title).trim()||String(title).length>100)fail('Geçerli periyot ve başlık gerekli.');
 const owner=rankOwners(d,unit,[actor])[0]?.id||rankOwners(d,unit)[0]?.id,reviewer=reviewerFor(d,[owner]);if(!owner||!reviewer)fail('Aktif sorumlu ve bağımsız yönetici gerekli.');
 const state=mutable(d),record={id:uid('schedule'),unit,frequency,title:String(title).trim(),owner,reviewer,by:actor,createdAt:now,active:true};
 state.schedules.push(record);return record;
}
export function periodInfo(frequency,now){
 const day=istanbulDay(now),date=new Date(day+'T12:00:00+03:00');
 if(frequency==='weekly')date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);
 if(frequency==='monthly')date.setUTCDate(1);
 const start=istanbulDay(date),end=new Date(date);
 if(frequency==='weekly')end.setUTCDate(end.getUTCDate()+6);
 if(frequency==='monthly')end.setUTCMonth(end.getUTCMonth()+1,0);
 return {start,end:istanbulDay(end),at:Date.parse(start+'T00:00:00+03:00')};
}
export function scanCenter(d,actor,now=Date.now()){
 if(!manager(d,actor))fail('Tarama için yönetici gerekli.');
 const state=mutable(d);let generated=0,reminders=0;
 for(const plan of state.schedules.filter(x=>x.active&&(admin(d,actor)||x.by===actor))){
  if(!active(member(d,plan.owner))||!active(member(d,plan.reviewer)))continue;
  const authorityId=authority(d,plan.by);if(!authorityId)continue;
  let cursor=plan.createdAt,created=0;
  while(cursor<=now&&created<31){
   const period=periodInfo(plan.frequency,cursor),id=plan.id+':'+period.start;
   if(!d.tasks.some(t=>t.id===id||t.recurrenceKey===id)){makeTask(d,{id,title:plan.title,unit:plan.unit,owner:plan.owner,reviewer:plan.reviewer,actor:authorityId,source:'branch',sourceRef:id,priority:'medium',due:period.end,now:Math.max(period.at,plan.createdAt),description:'Periyodik kontrol · '+period.start+' / '+period.end,recurrenceKey:id});generated++;created++;}
   cursor=Date.parse(period.end+'T00:00:00+03:00')+86400000;
  }
 }
 for(const t of d.tasks.filter(t=>!t.archived&&taskStage(t)!=='closed'&&(admin(d,actor)||managesTask(d,t,actor)))){
  const stage=stageDeadline(d,t),due=dueTime(t),stageTime=stage?.dueAt;
  const times=[due,stageTime].filter(Number.isFinite).filter(x=>x>now&&x-now<=24*3600000);if(!times.length)continue;
  const who=taskStage(t)==='review'?t.reviewerId:t.assignee;if(!active(member(d,who)))continue;
  const deadline=Math.min(...times),id='ops-reminder-'+t.id+'-'+(t.lifecycle?.cycle||0)+'-'+deadline;
  if(d.notifs.some(n=>n.id===id))continue;
  d.notifs.unshift({id,recipient:who,task:t.id,project:t.project,by:null,type:'update',text:'Süre dolmadan işlem gerekli',snippet:'24 saat içinde süre doluyor.',at:now,read:false});reminders++;
 }
 const escalations=admin(d,actor)?scanEscalations(d,now):0;return {generated,reminders,escalations};
}
export function decision(d,actor,taskId,reason,now=Date.now()){
 if(!coordinator(d,actor)&&!admin(d,actor))fail('Yönetim kararı talebi için koordinatör gerekli.');
 const target=d.tasks.find(t=>t.id===taskId);if(!readable(d,target,actor)||taskStage(target)==='closed')fail('Açık ve erişilebilir görev gerekli.');
 if(!String(reason).trim()||String(reason).length>500)fail('Karar gerekçesi gerekli.');
 const state=mutable(d),key=target.id+':'+(target.lifecycle?.cycle||0);const prior=state.decisions.find(x=>x.key===key);if(prior)return prior;
 const owner=d.members.find(p=>admin(d,p.id)&&p.role==='Admin')?.id,reviewer=reviewerFor(d,[owner]);if(!owner||!reviewer)fail('Yönetim onay zinciri eksik.');
 const t=makeTask(d,{id:uid('decision'),title:'Yönetim kararı · '+target.key,unit:'hq',owner,reviewer,actor:authority(d,actor),source:'legal',sourceRef:key,priority:'high',due:istanbulDay(now+86400000),now,observers:[actor],description:String(reason).trim()});
 const record={id:uid('decision-record'),key,sourceTaskId:target.id,taskId:t.id,by:actor,createdAt:now};state.decisions.push(record);return record;
}
export function performance(d,actor,group='unit',now=Date.now()){
 const tasks=visibleTasks(d,actor),groups=new Map();
 for(const t of tasks){const key=group==='person'?t.assignee||'unassigned':taskUnit(d,t)||'unknown';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(t);}
 return [...groups].map(([key,rows])=>({key,label:group==='person'?member(d,key)?.name||'Atanmamış':unitName(d,key),open:rows.filter(t=>taskStage(t)!=='closed').length,closed:rows.filter(t=>taskStage(t)==='closed').length,late:rows.filter(t=>overdue(t,now)).length,...managementReport(rows,d.taskOperations?.escalations||[],now)}));
}
export function agentDraft(d,actor,taskId,result,now=Date.now()){
 const t=d.tasks.find(t=>t.id===taskId);if(!readable(d,t,actor)||t.assignee!==actor||taskStage(t)!=='working')fail('Görevi önce ilgili sorumlu kabul etmeli.');
 if(t.workflowMeta?.managed&&!flowActions(d,t,actor).includes('agentResult'))fail('Bu adım ajan teslimi beklemiyor.');
 if(!result?.text||result.text.length>3500||result.mode!=='ai')fail('Doğrulanmış YZ önerisi gerekli.');
 t.operationAiDraft={text:result.text,mode:'ai',model:result.model,by:actor,at:now,version:t.lifecycle.version};t.updated=now;
}
export function deliverAgentDraft(d,actor,id,now=Date.now()){
 const t=d.tasks.find(t=>t.id===id),draft=t?.operationAiDraft;if(!draft||draft.version!==t.lifecycle.version||t.assignee!==actor)fail('Güncel ajan taslağı ve sorumlu gerekli.');
 const note='YZ önerisi sorumlu tarafından incelendi: '+draft.text;
 if(t.workflowMeta?.managed)return advanceFlow(d,id,'agentResult',{note,version:t.workflowMeta.version},actor,now);
 return advanceLifecycle(d,id,'submit',{note,version:t.lifecycle.version,online:true},actor,now);
}
