import {mayReadTask,taskWriter} from '../core/task-permissions.mjs';
import {operatingContext,taskStage,taskUnit} from './operations-context.mjs';

export const DEMO_POLICY=Object.freeze({id:'demo-v1',label:'Örnek takvim politikası v1',timeZone:'Europe/Istanbul',clock:'calendar',demoOnly:true,
 hours:{accept:24,work:48,review:24,correction:24},minimumEvidence:1,directCloseKinds:['operation'],coordinatorId:'demo-volkan'});
const controlledKinds=new Set(['finance','hr','legal']);
const copy=value=>globalThis.structuredClone(value);
const member=(data,id)=>data.members.find(p=>p.id===id);
const active=p=>p?.status==='active'&&taskWriter(p);
const fail=message=>{throw new Error(message)};
const id=prefix=>prefix+'-'+globalThis.crypto.randomUUID();
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function transaction(data,operation){const before=copy(data);try{return operation()}catch(error){for(const key of Object.keys(data))delete data[key];Object.assign(data,before);throw error;}}
export function managesTask(data,task,actor){
 const person=member(data,actor),project=data.projects.find(p=>p.id===task.project);
 if(!active(person)||!mayReadTask(task,project,person)||project.archived)return false;
 const context=operatingContext(data,actor);
 return ['Owner','Admin'].includes(person.role)||(['branch','department','coordinator'].includes(context.role)&&context.units.includes(taskUnit(data,task)));
}
export function taskKind(data,task){
 const project=data.projects.find(p=>p.id===task.project);
 const from=project?.controlKind||project?.team;
 if(controlledKinds.has(from))return from;
 if(['finance','hr','legal'].includes(task.workflowMeta?.run?.plan))return task.workflowMeta.run.plan;
 if(task.workflowMeta?.run?.plan==='franchise'&&task.workflowMeta.step===3)return 'legal';
 return ['operation','finance','hr','legal'].includes(task.workKind)?task.workKind:'operation';
}
export const controlledTask=(data,task)=>controlledKinds.has(taskKind(data,task));
export function canReview(data,task,actor){
 const person=member(data,actor);if(!active(person)||task.assignee===actor)return false;
 return managesTask(data,task,actor);
}
export function evidenceRevision(task){
 return JSON.stringify([task.id,task.title,task.desc||'',task.expectedResult||'',task.assignee,task.reviewerId||'',task.project,task.workKind||'',task.sourceId||task.workflowMeta?.run?.sourceRef||'',task.sourceRevision||1,task.deps||[],
  (task.subtasks||[]).map(s=>[s.id,s.title,!!s.done,s.assignee||'',s.due||'']),(task.attachments||[]).map(a=>[a.id,a.sha256||a.digest||'',a.size])]);
}
export function ensureOperations(data){
 data.taskOperations ||= {policyVersions:[copy(DEMO_POLICY)],activePolicy:DEMO_POLICY.id,ruleHistory:[],outbox:[],escalations:[]};
 for(const key of ['policyVersions','ruleHistory','outbox','escalations'])data.taskOperations[key] ||= [];
 return data.taskOperations;
}
export function policyFor(data,task){
 const operations=ensureOperations(data),key=task.lifecycle?.policyVersion||operations.activePolicy;
 const policy=operations.policyVersions.find(p=>p.id===key);if(!policy)fail('Görevin süre politikası bulunamadı. Yönetici eşlemesi gerekli.');return policy;
}
export function ensureLifecycle(data,task,now=Date.now()){
 if(task.lifecycle)return task.lifecycle;
 const operations=ensureOperations(data),stage=taskStage(task),at=Number.isFinite(task.created)?task.created:now;
 task.lifecycle={version:1,stage,kind:taskKind(data,task),policyVersion:operations.activePolicy,stageEnteredAt:at,assignedAt:at,submissions:[],events:[],imported:true,cycle:1};
 if(stage==='closed')task.lifecycle.legacyClosure=true;
 return task.lifecycle;
}
export function latestEvidence(task){return task.lifecycle?.submissions?.at(-1)||null;}
export function evidenceCurrent(task){const last=latestEvidence(task);return !!last&&!last.returnedAt&&last.revision===evidenceRevision(task);}
export function lifecycleBlockers(data,task){
 if(taskStage(task)==='closed')return [];
 const issues=[];
 if(!active(member(data,task.assignee)))issues.push('Aktif sorumlu gerekli');
 const policy=policyFor(data,task),reviewRequired=controlledTask(data,task)||!!task.workflowMeta?.managed||!policy.directCloseKinds.includes(taskKind(data,task));
 if(reviewRequired&&(!task.reviewerId||!canReview(data,task,task.reviewerId)))issues.push('Bağımsız yönetici onaylayıcı gerekli');
 if(taskStage(task)==='review'&&!evidenceCurrent(task))issues.push('Güncel teslim kanıtı gerekli');
 if(task.workflowMeta?.blocked)issues.push(task.workflowMeta.blocked);
 return [...new Set(issues)];
}
export function lifecycleActions(data,task,actor){
 const person=member(data,actor),project=data.projects.find(p=>p.id===task.project);
 if(!active(person)||!mayReadTask(task,project,person)||project.archived)return [];
 const stage=taskStage(task),own=task.assignee===actor,reviewer=task.reviewerId===actor&&canReview(data,task,actor);
 if(['assigned','evaluation'].includes(stage)&&own&&lifecycleBlockers(data,task).length===0)return ['accept'];
 if(['working','correction'].includes(stage)&&own)return ['submit'];
 if(stage==='review'&&reviewer)return evidenceCurrent(task)?['approve','return']:['return'];
 return [];
}
function record(data,task,actor,action,note,now,includeData=true){
 const state=task.lifecycle,event={id:id('event'),action,by:actor,at:now,note,version:state.version,policyVersion:state.policyVersion};
 state.events.push(event);if(!includeData)return event;
 data.activity.unshift({id:event.id,task:task.id,project:task.project,by:actor,at:now,verb:({accept:'Görevi kabul etti',submit:'Teslim kaydetti',approve:'Teslimi onayladı',return:'Düzeltme istedi',configure:'İşleyişi yapılandırdı',reassign:'Sorumluyu değiştirdi',extend:'Ek süre tanıdı'})[action]||action,extra:note});
 const operations=ensureOperations(data);
 for(const recipient of new Set([task.assignee,task.reviewerId,...(task.observers||[])])){
  if(!recipient||recipient===actor||member(data,recipient)?.status!=='active')continue;
  const noticeId=event.id+'-'+recipient;
  operations.outbox.push({id:noticeId,eventId:event.id,taskId:task.id,recipient,channel:'in-app',state:'queued',createdAt:now,sentAt:null,seenAt:null,error:''});
 }
 return event;
}
function configure(data,taskId,{reviewerId,kind},actor,now=Date.now()){
 const task=data.tasks.find(t=>t.id===taskId),person=member(data,actor);
 if(!task||!active(person)||(!managesTask(data,task,actor)&&task.creator!==actor)||!mayReadTask(task,data.projects.find(p=>p.id===task.project),person))fail('İşleyişi yapılandırma yetkiniz yok.');
 ensureLifecycle(data,task,now);
 if(kind&&controlledTask(data,task)&&!controlledKinds.has(kind))fail('Kontrollü iş küçük operasyona çevrilemez.');
 if(kind&&!['operation','finance','hr','legal'].includes(kind))fail('Geçersiz iş türü.');
 const target=reviewerId||'';
 if(target&&!canReview(data,{...task,reviewerId:target},target))fail('Onaylayıcı aktif, yetkili ve sorumludan farklı bir yönetici olmalı.');
 if(task.lifecycle.stage==='closed')fail('Kapalı işin politikası değiştirilemez.');
 task.workKind=kind||task.workKind||taskKind(data,task);task.reviewerId=target;task.lifecycle.kind=taskKind(data,task);task.lifecycle.version++;
 record(data,task,actor,'configure','Tür ve onaylayıcı doğrulandı.',now);task.updated=now;return task;
}
function advance(data,taskId,action,{version,note='',online=true}={},actor,now=Date.now(),options={}){
 if(!online)fail('Çevrimdışında kabul, teslim, onay veya kapanış yapılmaz. Taslağınızı saklayın.');
 const task=data.tasks.find(t=>t.id===taskId);if(!task)fail('Görev bulunamadı.');
 const state=ensureLifecycle(data,task,now),policy=policyFor(data,task);
 if(version!==state.version)fail('Görev güncellendi. Son durumu açıp tekrar deneyin.');
 if(!lifecycleActions(data,task,actor).includes(action))fail('Bu işlem için güncel görev durumu, kanıt ve yetki gerekli.');
 note=String(note).trim();
 if(action!=='accept'&&(!note||note.length>4000))fail('Sonuç, kanıt veya gerekçe 1–4000 karakter olmalı.');
 const reviewRequired=controlledTask(data,task)||!!task.workflowMeta?.managed||!!task.reviewerId||!policy.directCloseKinds.includes(taskKind(data,task));
 if(action==='submit'&&reviewRequired&&!canReview(data,task,task.reviewerId))fail('Bağımsız yönetici onaylayıcı gerekli.');
 if(action==='approve'&&!evidenceCurrent(task))fail('Teslim kanıtı güncel değil; yeniden teslim gerekli.');
 state.version++;state.cycle++;state.stageEnteredAt=now;
 if(action==='accept'){state.stage='working';state.acceptedAt=now;state.workStartedAt=now;task.status='progress';}
 if(action==='submit'){
  const submission={id:id('evidence'),revision:evidenceRevision(task),by:actor,at:now,note,sourceRevision:task.sourceRevision||1,attachments:(task.attachments||[]).map(a=>a.id)};
  state.submissions.push(submission);state.submittedAt=now;state.stage=reviewRequired?'review':'closed';task.status=reviewRequired?'review':'done';
  if(!reviewRequired){state.closedAt=now;state.directClosePolicy=policy.id;task.completedAt=now;}
 }
 if(action==='return'){const last=latestEvidence(task);if(last)last.returnedAt=now;state.stage='correction';state.correctionAt=now;state.returnReason=note;task.status='progress';}
 if(action==='approve'){state.stage='closed';state.approvedAt=now;state.approvedBy=actor;state.closedAt=now;task.status='done';task.completedAt=now;}
 task.updated=now;
 record(data,task,actor,action,note,now,options.emit!==false);
 return task;
}
export function stageDeadline(data,task){
 const state=task.lifecycle;if(!state||state.stage==='closed')return null;
 const policy=policyFor(data,task),key={assigned:'accept',evaluation:'accept',working:'work',review:'review',correction:'correction'}[state.stage];
 const started={assigned:state.assignedAt,evaluation:state.assignedAt,working:state.workStartedAt,review:state.submittedAt,correction:state.correctionAt}[state.stage];
 if(!key||!Number.isFinite(started))return null;
 return {stage:key,startedAt:started,originalDueAt:started+Number(policy.hours[key])*3600000,dueAt:state.extensions?.[state.cycle]||started+Number(policy.hours[key])*3600000,policyVersion:policy.id,clock:policy.clock};
}
export function scanEscalations(data,now=Date.now()){
 const operations=ensureOperations(data);let created=0;
 for(const task of data.tasks){
  if(task.archived)continue;const state=task.lifecycle;if(!state)continue;
  const deadline=stageDeadline(data,task),policy=policyFor(data,task);
  for(const previous of operations.escalations.filter(e=>e.taskId===task.id&&e.state==='open'))if(!deadline||previous.cycle!==state.cycle){previous.state='resolved';previous.resolvedAt=now;}
  if(!deadline||deadline.dueAt>=now)continue;
  const key=`sla:${task.id}:${state.cycle}:${deadline.stage}`;
  if(operations.escalations.some(e=>e.id===key))continue;
  operations.escalations.push({id:key,taskId:task.id,cycle:state.cycle,stage:deadline.stage,recipient:policy.coordinatorId,unit:taskUnit(data,task),originalDueAt:deadline.originalDueAt,dueAt:deadline.dueAt,createdAt:now,state:'open',policyVersion:policy.id,reason:task.waiting?.reason||'',reasonSource:task.waiting?.reason?'Aşım anındaki bekleme beyanı':'Neden kaydedilmedi'});created++;
 }
 return created;
}
function extend(data,taskId,hours,reason,actor,now=Date.now()){
 const task=data.tasks.find(t=>t.id===taskId),person=member(data,actor);
 if(!task||!active(person)||!managesTask(data,task,actor))fail('Ek süre için yönetici gerekli.');
 if(!Number.isFinite(hours)||hours<=0||hours>720||!String(reason).trim())fail('1–720 saat arasında ek süre ve gerekçe gerekli.');
 const state=ensureLifecycle(data,task,now),deadline=stageDeadline(data,task);if(!deadline)fail('Bu aşama için doğrulanmış süre başlangıcı yok.');
 scanEscalations(data,now);
 state.extensions ||= {};state.extensions[state.cycle]=deadline.dueAt+hours*3600000;state.version++;
 record(data,task,actor,'extend',`${reason} · ${hours} saat`,now);return task;
}
export const configureLifecycle=(data,...args)=>transaction(data,()=>configure(data,...args));
export const advanceLifecycle=(data,...args)=>transaction(data,()=>advance(data,...args));
export const extendLifecycle=(data,...args)=>transaction(data,()=>extend(data,...args));
export function reassignLifecycle(data,taskId,to,reason,actor,now=Date.now()){
 return transaction(data,()=>{
  const task=data.tasks.find(t=>t.id===taskId);if(!task||!managesTask(data,task,actor))fail('Sorumlu devri için yetkili yönetici gerekli.');
  if(!active(member(data,to))||to===task.assignee||to===task.reviewerId||!String(reason).trim())fail('Farklı aktif sorumlu ve devir gerekçesi gerekli.');
  const state=ensureLifecycle(data,task,now);if(state.stage==='closed')fail('Kapalı iş devredilemez.');scanEscalations(data,now);
  state.previousCycles ||= [];state.previousCycles.push({cycle:state.cycle,stage:state.stage,deadline:stageDeadline(data,task),at:now,reason:String(reason)});
  const from=task.assignee;task.assignee=to;state.version++;state.cycle++;state.stage='assigned';state.stageEnteredAt=now;state.assignedAt=now;task.status='todo';
  delete state.acceptedAt;delete state.workStartedAt;delete state.submittedAt;delete state.correctionAt;
  record(data,task,actor,'reassign',`${from} → ${to} · ${reason}`,now);task.updated=now;return task;
 });
}
export function deliverNotifications(data,{failIds=[]}={},now=Date.now()){
 const operations=ensureOperations(data);let sent=0;
 for(const notice of operations.outbox.filter(n=>n.state==='queued')){
  if(failIds.includes(notice.recipient)||member(data,notice.recipient)?.status!=='active'){notice.state='failed';notice.error='Alıcı veya uygulama içi kayıt doğrulanamadı.';continue;}
  const task=data.tasks.find(t=>t.id===notice.taskId);if(!task){notice.state='failed';notice.error='Görev bulunamadı.';continue;}
  if(!mayReadTask(task,data.projects.find(p=>p.id===task.project),member(data,notice.recipient))){notice.state='failed';notice.error='Alıcının güncel görev erişimi doğrulanamadı.';continue;}
  if(!data.notifs.some(n=>n.id===notice.id))data.notifs.unshift({id:notice.id,task:task.id,project:task.project,recipient:notice.recipient,by:null,type:'update',text:'Görev güncellendi',snippet:'Ayrıntı ve işlem geçmişini inceleyin.',at:now,read:false});
  notice.state='sent';notice.sentAt=now;notice.error='';sent++;
 }return sent;
}
export function markNotificationSeen(data,idValue,actor,now=Date.now()){
 const notice=ensureOperations(data).outbox.find(n=>n.id===idValue&&n.recipient===actor&&n.state==='sent');
 if(!notice)fail('Görüldü bilgisi için size ait gönderilmiş bildirim gerekli.');
 notice.seenAt ||= now;const item=data.notifs.find(n=>n.id===idValue);if(item)item.read=true;return notice;
}
export function lifecycleEqual(a,b){return same(a,b);}

// Compatibility editors cannot bypass the operation protocol or erase proof.
export function assertLifecycleEdits(before,after){
 for(const previous of before.tasks||[]){
  if(!previous.lifecycle)continue;
  const current=after.tasks.find(t=>t.id===previous.id);
  if(!current){if(previous.lifecycle.submissions.length)fail('Teslim geçmişi olan görev silinemez; arşivleyin.');continue;}
  if(!same(previous.lifecycle,current.lifecycle)||previous.status!==current.status)fail('Durum yalnız doğrulanmış işleyiş işleminden değiştirilebilir.');
  if(previous.assignee!==current.assignee)fail('Sorumlu devrini gerekçeli işleyiş işleminden yapın.');
  if(previous.lifecycle.stage==='closed'&&evidenceRevision(previous)!==evidenceRevision(current))fail('Kapalı görevin kanıt kaynağı değiştirilemez. Yeni düzeltme görevi açın.');
 }
}
