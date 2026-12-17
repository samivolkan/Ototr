import {taskStage,istanbulDay,dueTime,taskUnit} from './operations-context.mjs';
import {ensureOperations,policyFor,stageDeadline} from './task-lifecycle.mjs';
const fail=s=>{throw new Error(s)};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function managementReport(tasks,events=[],now=Date.now()){
 const submitted=tasks.filter(t=>t.lifecycle?.submissions?.length),returns=tasks.filter(t=>t.lifecycle?.events?.some(e=>e.action==='return')),review=tasks.filter(t=>taskStage(t)==='review'&&Number.isFinite(t.lifecycle?.submittedAt));
 const timed=submitted.filter(t=>dueTime(t)!==null),onTime=timed.filter(t=>t.lifecycle.submissions.at(-1).at<=dueTime(t));
 const minutes=review.map(t=>Math.max(0,now-t.lifecycle.submittedAt)/60000),reasons=new Map();for(const e of events){const t=tasks.find(t=>t.id===e.taskId);if(!t)continue;const reason=e.reason||'Neden kaydedilmedi';reasons.set(reason,(reasons.get(reason)||0)+1);}
 return {cohort:tasks.length,delivered:submitted.length,corrections:returns.length,correctionRate:submitted.length?Math.round(returns.length/submitted.length*100):null,reviewCount:review.length,averageReviewMinutes:minutes.length?Math.round(minutes.reduce((a,b)=>a+b,0)/minutes.length):null,onTime:onTime.length,timed:timed.length,onTimeRate:timed.length?Math.round(onTime.length/timed.length*100):null,unknownDeadline:submitted.length-timed.length,reasons:[...reasons].map(([reason,count])=>({reason,count})),stages:['accept','work','review','correction'].map(stage=>({stage,count:events.filter(e=>e.stage===stage&&tasks.some(t=>t.id===e.taskId)).length}))};
}
export function validateRule(d,proposal){
 if(proposal.clock!=='calendar'||proposal.timeZone!=='Europe/Istanbul')fail('Bu sürüm yalnız Europe/Istanbul takvim saati destekler; tatil/mesai varsayımı yapılmaz.');
 if(Object.keys(proposal.hours||{}).sort().join(',')!=='accept,correction,review,work'||Object.values(proposal.hours).some(n=>!Number.isFinite(n)||n<1||n>720))fail('Dört aşamanın süresi 1–720 saat arasında olmalı.');
 if(!Array.isArray(proposal.directCloseKinds)||proposal.directCloseKinds.some(k=>k!=='operation'))fail('Finans, İK ve hukuk bağımsız onaydan çıkarılamaz.');
 for(const assignment of proposal.unitAssignments||[]){if(!d.teams.some(t=>t.id===assignment.unit)||!d.members.some(m=>m.id===assignment.assignee&&m.status==='active'&&m.role!=='Guest')||!d.members.some(m=>m.id===assignment.reviewerId&&m.status==='active'&&['Owner','Admin'].includes(m.role))||assignment.assignee===assignment.reviewerId)fail('Atama kuralında birim, aktif sorumlu ve bağımsız yönetici gerekli.');}
 return true;
}
export function publishRule(d,actor,proposal,reason,now=Date.now()){
 if(!d.members.some(m=>m.id===actor&&m.status==='active'&&['Owner','Admin'].includes(m.role)))fail('Kural sürümü için sistem yöneticisi gerekli.');
 validateRule(d,proposal);if(!String(reason).trim())fail('Kural değişikliği gerekçesi gerekli.');
 const operations=ensureOperations(d),version={...globalThis.structuredClone(proposal),id:'demo-rule-'+globalThis.crypto.randomUUID(),label:'Örnek kural '+(operations.policyVersions.length+1),demoOnly:true,by:actor,createdAt:now,previousId:operations.activePolicy};
 operations.policyVersions.push(version);operations.ruleHistory.push({id:version.id,previousId:operations.activePolicy,by:actor,at:now,reason:String(reason).slice(0,2000)});operations.activePolicy=version.id;return version;
}
export function simulateRule(d,t,proposal,now=Date.now()){
 validateRule(d,proposal);const oldPolicy=policyFor(d,t),deadline=stageDeadline(d,t),assignment=proposal.unitAssignments?.find(a=>a.unit===taskUnit(d,t));
 return {taskId:t.id,oldVersion:oldPolicy.id,newVersion:proposal.id||'Kaydedilmemiş deneme',stage:taskStage(t),currentDue:deadline?.dueAt||null,simulatedDue:deadline?deadline.startedAt+proposal.hours[deadline.stage]*3600000:null,suggestion:assignment?{assignee:assignment.assignee,reviewerId:assignment.reviewerId}:null,changesSaved:false,runAt:now};
}
export const DRAFT_FIELDS=Object.freeze(['title','desc','due','priority','start','labels']);
export function resolveDraftValues(base,current,values,choices={}){
 const result={},conflicts=[];
 for(const field of DRAFT_FIELDS){if(!(field in values))continue;const before=base?.[field]??null,remote=current?.[field]??null,local=values[field]??null;
  if(same(before,local))continue;
  if(!same(before,remote)&&!same(remote,local)){
   if(choices[field]==='remote')continue;
   if(choices[field]!=='mine'){conflicts.push({field,before,remote,local});continue;}
  }
  result[field]=globalThis.structuredClone(local);
 }
 return {patch:result,conflicts,canApply:conflicts.length===0};
}
export function createdCohort(tasks,from,to){return tasks.filter(t=>Number.isFinite(t.created)&&(!from||istanbulDay(t.created)>=from)&&(!to||istanbulDay(t.created)<=to));}
