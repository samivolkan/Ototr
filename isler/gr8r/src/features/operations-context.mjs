import { mayReadTask } from '../core/task-permissions.mjs';
export const OPERATING_ROLES = Object.freeze({
 employee:{label:'Çalışan',title:'Bugünkü işlerim',description:'Yapacağınız işler, beklediğiniz sonuçlar ve sıradaki işlem.',scope:'mine'},
 branch:{label:'Şube müdürü',title:'Şubemin işleri',description:'Şubenizin atamaları, teslimleri ve bekleyen onayları.',scope:'unit'},
 department:{label:'Departman yöneticisi',title:'Birim işlerim ve onaylar',description:'Biriminizin iş yükü, teslimleri ve karar bekleyen işleri.',scope:'unit'},
 coordinator:{label:'Koordinatör',title:'Koordinasyon masası',description:'Yetki kapsamınızdaki gelen işler, atama engelleri ve gecikmeler.',scope:'unit'},
 executive:{label:'Genel yönetim',title:'Operasyon ve karar özeti',description:'Yetkili olduğunuz işler, geciken teslimler ve karar bekleyen konular.',scope:'authorized'},
 administrator:{label:'Sistem yöneticisi',title:'Eşleme ve bağlantı sağlığı',description:'Kullanıcı, birim ve bağlantı hazırlığını kontrol edin.',scope:'authorized'},
});
// Explicit sample assignments. A person's displayed name/title never grants a role.
const demoRoles={
 'demo-yonetici':{role:'executive',profiles:['executive','administrator'],units:['hq']},
 'demo-coord':{role:'executive',profiles:['executive'],units:['hq']},
 'demo-volkan':{role:'coordinator',profiles:['coordinator'],units:['hq']},
 ...Object.fromEntries(['franchise','finance','hr','reviews','sales','marketing'].map(unit=>['demo-'+unit,{role:'department',profiles:['department'],units:[unit]}])),
 ...Object.fromEntries([['worker','branch'],['nilufer','nilufer'],['osmangazi','osmangazi'],['gebze','gebze']].map(([id,unit])=>['demo-'+id,{role:'branch',profiles:['branch'],units:[unit]}])),
};
export function operatingContext(data,actor,selected){
 const member=data.members?.find(p=>p.id===actor);
 if(!member||member.status!=='active')return {actor,role:'employee',profiles:[],units:[],scope:'mine',unavailable:true,source:'unavailable'};
 const sample=data.demoSnapshot?.date==='Örnek veri';
 const record=sample?data.demoOperatingRoles?.[actor]||demoRoles[actor]||{role:'employee',profiles:['employee'],units:[]}:
  data.operatingDirectory?.find(row=>row.id===actor)||(['Owner','Admin'].includes(member.role)?{role:'administrator',profiles:['administrator','executive'],units:[]}:null);
 const valid=record&&OPERATING_ROLES[record.role],profiles=valid?(record.profiles||[record.role]).filter(r=>OPERATING_ROLES[r]):['employee'];
 const role=profiles.includes(selected)?selected:valid?record.role:'employee';
 return {actor,role,profiles,units:Array.isArray(record?.units)?record.units:[],scope:OPERATING_ROLES[role].scope,source:sample?'demo':valid?'server':'unmapped',readOnly:member.role==='Guest',unavailable:false};
}
export function istanbulDay(time=Date.now()){
 return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(time);
}
export function validDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return false;
 const date=new Date(value+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function dueTime(task){
 if(!validDate(task.due))return null;
 const explicit=/^([01]\d|2[0-3]):[0-5]\d$/.test(task.dueTime||''),time=explicit?task.dueTime:'23:59';
 return Date.parse(`${task.due}T${time}:${explicit?'00':'59'}+03:00`);
}
export const STAGE_LABELS=Object.freeze({evaluation:'Değerlendirme',assigned:'Kabul bekliyor',working:'Çalışılıyor',review:'Onay bekliyor',correction:'Düzeltme istendi',closed:'Kapandı',unknown:'Durum doğrulanamadı'});
let erpStageMode=false;
const serverStages=new WeakMap();
export function useErpTaskStages(){erpStageMode=true;}
export function setErpTaskStage(task,stage){serverStages.set(task,{stage,signature:JSON.stringify(task)});}
export function taskStage(task){
 const remote=serverStages.get(task);
 if(remote&&remote.signature===JSON.stringify(task))return remote.stage;
 if(!erpStageMode&&STAGE_LABELS[task.lifecycle?.stage])return task.lifecycle.stage;
 if(task.status==='progress'&&task.workflowMeta?.returnReason)return 'correction';
 return {backlog:'evaluation',todo:'assigned',progress:'working',review:'review',done:'closed'}[task.status]||'unknown';
}
export function overdue(task,now=Date.now()){const end=dueTime(task);return taskStage(task)!=='closed'&&end!==null&&end<now;}
export function taskUnit(data,task){return task.targetUnitId||data.projects?.find(p=>p.id===task.project)?.team||data.members?.find(p=>p.id===task.assignee)?.team||'';}
export function periodContains(task,period,now){
 if(!period||period==='all')return true;
 const created=Number(task.created);if(!Number.isFinite(created))return false;
 const day=istanbulDay(created),current=istanbulDay(now);
 if(period==='today')return day===current;
 if(period==='month')return day.slice(0,7)===current.slice(0,7);
 const start=new Date(current+'T12:00:00+03:00');start.setUTCDate(start.getUTCDate()-(start.getUTCDay()+6)%7);
 return period==='week'&&day>=istanbulDay(start)&&day<=current;
}
export function scopedTasks(data,actor,options={}){
 const member=data.members?.find(p=>p.id===actor),context=operatingContext(data,actor,options.profile);
 if(context.unavailable)return [];
 const scope=options.scope||context.scope,now=options.now??Date.now();
 return (data.tasks||[]).filter(task=>{
  const project=data.projects?.find(p=>p.id===task.project);
  if(task.archived||project?.archived||!mayReadTask(task,project,member)||!periodContains(task,options.period,now))return false;
  if(scope==='authorized')return true;
  if(scope==='unit')return context.units.includes(taskUnit(data,task))||task.assignee===actor||task.reviewerId===actor;
  return task.assignee===actor||task.creator===actor||task.reviewerId===actor||(task.participants||[]).includes(actor)||(task.helpers||[]).includes(actor)||(task.observers||[]).includes(actor);
 });
}
export function taskTotals(tasks,actor,now=Date.now()){
 const open=tasks.filter(t=>taskStage(t)!=='closed');
 return {total:tasks.length,open:open.length,closed:tasks.length-open.length,assigned:open.filter(t=>taskStage(t)==='assigned').length,review:open.filter(t=>taskStage(t)==='review').length,myReview:open.filter(t=>taskStage(t)==='review'&&t.reviewerId===actor&&t.assignee!==actor).length,late:open.filter(t=>overdue(t,now)).length,today:open.filter(t=>t.due===istanbulDay(now)).length,completion:tasks.length?Math.round((tasks.length-open.length)*100/tasks.length):null};
}
export function assignmentIssues(data,tasks){
 const active=id=>data.members?.some(p=>p.id===id&&p.status==='active'&&p.role!=='Guest');
 return tasks.filter(t=>taskStage(t)!=='closed').flatMap(task=>{
  const reasons=[];if(!active(task.assignee))reasons.push('Aktif sorumlu gerekli');
  if(!taskUnit(data,task))reasons.push('Birim eşlemesi gerekli');
  if(task.reviewerId&&!active(task.reviewerId))reasons.push('Aktif onaylayıcı gerekli');
  const member=data.members?.find(p=>p.id===task.assignee);
  if(member&&!['Owner','Admin'].includes(member.role)&&!active(member.managerId))reasons.push(member.managerId?'Yönetici eşlemesi güncel değil':'İK yönetici eşlemesi gerekli');
  if(task.workflowMeta?.blocked)reasons.push(task.workflowMeta.blocked);
  return reasons.length?[{task,reasons}]:[];
 });
}
