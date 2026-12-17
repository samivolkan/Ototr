import {mayReadTask,taskWriter} from '../core/task-permissions.mjs';
import {taskStage,taskUnit,istanbulDay,overdue,scopedTasks,validDate} from './operations-context.mjs';
import {ensureOperations,ensureLifecycle,managesTask,canReview} from './task-lifecycle.mjs';
const fail=s=>{throw new Error(s)};
const visible=(d,t,actor)=>mayReadTask(t,d.projects.find(p=>p.id===t.project),d.members.find(m=>m.id===actor));
const writable=(d,id)=>taskWriter(d.members.find(m=>m.id===id));
const id=prefix=>prefix+'-'+globalThis.crypto.randomUUID();
export function personalTasks(d,actor,tab='today',now=Date.now()){
 return scopedTasks(d,actor,{scope:'mine',now}).filter(t=>t.assignee===actor||t.reviewerId===actor).filter(t=>({today:t.due===istanbulDay(now)&&taskStage(t)!=='closed',late:overdue(t,now),accept:taskStage(t)==='assigned'&&t.assignee===actor,submitted:taskStage(t)==='review',all:true})[tab]);
}
export function workload(d,viewer,personId){
 const person=d.members.find(m=>m.id===personId),settings=d.taskOperations?.capacity?.[personId],tasks=d.tasks.filter(t=>t.assignee===personId&&taskStage(t)!=='closed'&&!t.archived&&visible(d,t,viewer));
 const estimates=tasks.map(t=>Number(t.estimateMinutes??((Number(t.estimate)*60)||0))),estimated=estimates.filter(n=>n>0),minutes=estimated.reduce((a,b)=>a+b,0),known=settings&&Number.isFinite(settings.minutes)&&settings.minutes>=0;
 return {active:writable(d,personId),personId,name:person?.name,count:tasks.length,minutes,missing:tasks.length-estimated.length,availableMinutes:known?settings.minutes:null,availability:settings?.availability||'Bilinmiyor',asOf:settings?.updatedAt||null,remaining:known?Math.max(0,settings.minutes-minutes):null,limited:true};
}
export function setCapacity(d,actor,personId,{minutes,availability},now=Date.now()){
 const actorP=d.members.find(m=>m.id===actor),target=d.members.find(m=>m.id===personId);
 if(!writable(d,actor)||!target||actor!==personId&&!['Owner','Admin'].includes(actorP.role))fail('Müsaitlik bilgisi için kişi veya yetkili yönetici gerekli.');
 if(!Number.isInteger(minutes)||minutes<0||minutes>1440||!['Müsait','Sınırlı','İzinli','Bilinmiyor'].includes(availability))fail('0–1440 dakika ve geçerli müsaitlik gerekli.');
 ensureOperations(d).capacity ||= {};d.taskOperations.capacity[personId]={minutes,availability,updatedAt:now,by:actor};
}
export function waitingInfo(d,t,actor){
 if(!visible(d,t,actor))return [];
 const rows=(t.deps||[]).map(key=>{const dep=d.tasks.find(x=>x.id===key);return dep&&visible(d,dep,actor)?{id:key,label:dep.key+' · '+dep.title,person:dep.assignee,closed:taskStage(dep)==='closed'}:{id:key,label:'Erişim veya kaynak doğrulaması gerekli',person:null,closed:false};});
 if(t.waiting?.reason)rows.push({id:'external',label:t.waiting.reason,person:t.waiting.person||null,closed:false});return rows;
}
export function setWaiting(d,actor,taskId,{dependency,reason,person},now=Date.now()){
 const t=d.tasks.find(t=>t.id===taskId);if(!t||!visible(d,t,actor)||!writable(d,actor)||t.assignee!==actor&&!managesTask(d,t,actor))fail('Bekleme kaydı için görev sorumlusu veya yönetici gerekli.');
 if(taskStage(t)==='closed')fail('Kapalı işin bekleme kaydı değişmez.');
 if(String(reason).length>1000)fail('Bekleme nedeni en çok 1000 karakter olmalı.');
 if(person&&!writable(d,person))fail('Beklenen kişi aktif olmalı.');
 if(dependency){const dep=d.tasks.find(t=>t.id===dependency);if(!dep||!visible(d,dep,actor))fail('Bağımlı göreve erişim gerekli.');
  const seen=new Set();function reaches(item){if(item.id===t.id)return true;if(seen.has(item.id))return false;seen.add(item.id);return (item.deps||[]).some(key=>{const child=d.tasks.find(x=>x.id===key);return child&&reaches(child);});}if(reaches(dep))fail('Döngüsel bağımlılık kurulamaz.');
 }
 t.deps=dependency?[dependency]:[];t.waiting={reason:String(reason).trim(),person:person||null,by:actor,at:now};t.updated=now;
 // Explicitly does not alter any lifecycle clock or past SLA event.
}
export const BRANCH_TEMPLATES=Object.freeze({opening:{name:'Şube açılış kontrolü',period:'day',items:['Ekip ve alan hazır','Ekipman kontrolü yapıldı','Açılış kanıtı kaydedildi']},closing:{name:'Şube kapanış kontrolü',period:'day',items:['Günlük kayıtlar kontrol edildi','Güvenlik ve ekipman kapatıldı','Kapanış kanıtı kaydedildi']},weekly:{name:'Haftalık şube kontrolü',period:'week',items:['Kalite ve müşteri kayıtları incelendi','Finans açıkları bildirildi','Aksiyonlar ve kanıtlar kaydedildi']}});
export function recurringKey(branch,template,day){
 if(!branch||!BRANCH_TEMPLATES[template]||!validDate(day))fail('Şube, şablon ve geçerli tarih gerekli.');
 let period=day;if(template==='weekly'){const date=new Date(day+'T12:00:00+03:00');date.setUTCDate(date.getUTCDate()-(date.getUTCDay()+6)%7);period=istanbulDay(date);}
 return `${branch}:${template}:${period}`;
}
export function createRecurring(d,actor,{branch,template,day,assignee,reviewerId,project},now=Date.now()){
 const key=recurringKey(branch,template,day),p=d.projects.find(p=>p.id===project&&!p.archived),person=d.members.find(m=>m.id===assignee);
 const probe={project,assignee};if(!p||taskUnit(d,probe)!==branch||!managesTask(d,probe,actor))fail('Şubeye ait yetkili proje ve yönetici gerekli.');
 if(!writable(d,assignee)||!(person.demoTeams||[person.team]).includes(branch))fail('Şubeye bağlı aktif sorumlu gerekli.');
 if(!canReview(d,probe,reviewerId))fail('Bağımsız şube yöneticisi onayı gerekli.');
 const previous=d.tasks.find(t=>t.recurrenceKey===key);if(previous)return {task:previous,duplicate:true};
 const plan=BRANCH_TEMPLATES[template],t={id:id('recurring'),key:'SUB-'+String(d.tasks.length+1),title:plan.name,project,creator:actor,assignee,reviewerId,workKind:'operation',status:'todo',priority:'medium',desc:'Şube–şablon–dönem kontrollü örnek görev.',due:day,created:now,updated:now,labels:['şube-kontrolü'],subtasks:plan.items.map(title=>({id:id('check'),title,done:false})),attachments:[],deps:[],helpers:[],participants:[],observers:[],order:now,recurrenceKey:key};
 ensureLifecycle(d,t,now);d.tasks.push(t);return {task:t,duplicate:false};
}
export function searchTasks(d,actor,q){
 const fold=x=>String(x||'').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Mn}/gu,'').replaceAll('ı','i');const needle=fold(q).trim();if(!needle)return [];
 return d.tasks.filter(t=>!t.archived&&visible(d,t,actor)).filter(t=>{
  const project=d.projects.find(p=>p.id===t.project),person=d.members.find(m=>m.id===t.assignee),unit=d.teams.find(u=>u.id===taskUnit(d,t));
  return fold([t.key,t.title,t.desc?.replace(/<[^>]+>/g,''),t.sourceId,t.workflowMeta?.run?.sourceRef,t.targetBranchId,project?.name,unit?.name,person?.name,...(t.labels||[])].join(' ')).includes(needle);
 });
}
export function knowledgeCards(d,t,actor){
 if(!visible(d,t,actor))return [];
 return (d.taskOperations?.knowledge||[]).filter(card=>card.status==='approved'&&(!card.project||card.project===t.project));
}
export function proposeKnowledge(d,actor,taskId,{title,body},now=Date.now()){
 const t=d.tasks.find(t=>t.id===taskId);if(!t||!visible(d,t,actor)||!writable(d,actor))fail('Bilgi önerisi için görev erişimi gerekli.');
 if(!String(title).trim()||String(title).length>200||!String(body).trim()||String(body).length>8000)fail('Başlık ve 1–8000 karakter bilgi içeriği gerekli.');
 const card={id:id('knowledge'),taskId,project:t.project,title:String(title).trim(),body:String(body).trim(),status:'pending',by:actor,createdAt:now,version:1};ensureOperations(d).knowledge ||= [];d.taskOperations.knowledge.push(card);return card;
}
export function reviewKnowledge(d,actor,cardId,version,approve,note,now=Date.now()){
 const card=d.taskOperations?.knowledge?.find(c=>c.id===cardId),t=d.tasks.find(t=>t.id===card?.taskId);
 if(!card||!t||!managesTask(d,t,actor)||card.by===actor)fail('Ayrı insan yönetici incelemesi gerekli.');
 if(card.version!==version||card.status!=='pending'||!String(note).trim())fail('Güncel öneri sürümü ve karar gerekçesi gerekli.');
 card.status=approve?'approved':'returned';card.reviewedBy=actor;card.reviewedAt=now;card.reviewNote=String(note).slice(0,2000);card.version++;return card;
}
export function linkKnowledge(d,actor,taskId,cardId){
 const t=d.tasks.find(t=>t.id===taskId);if(!t||!writable(d,actor)||t.assignee!==actor&&!managesTask(d,t,actor))fail('Göreve bilgi bağlama yetkisi gerekli.');
 if(!knowledgeCards(d,t,actor).some(c=>c.id===cardId))fail('Yalnız bu kapsamdaki onaylı bilgi bağlanabilir.');
 t.knowledgeIds=[...new Set([...(t.knowledgeIds||[]),cardId])];
}
