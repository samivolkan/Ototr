import {recall} from './seo-research-memory-core.mjs';
export const POLICY_VERSION='seo-delegation-2026-12-06-v2';
export const ROUTINE_ACTIONS=['research','prioritize','draft','offline_test','request_revision'];
export const CRITICAL_ACTIONS=['publish','ads_change','spend','permission_change','private_data','schema_change','delete','external_message','approve_knowledge','activate_runner'];
export const EFFECTS=['money','liveWrite','access','personalData','irreversible','externalCommunication'];
export function coordinatorDecision(plan={},researchEntries=[]){
 const finish=(status,reason)=>({status,reason,policy:POLICY_VERSION,executionGranted:false});
 if(CRITICAL_ACTIONS.includes(plan.action)||EFFECTS.some(k=>plan.effects?.[k]===true)||Number(plan.cost)>0)return finish('sami_required','Canlı etki, harcama veya kritik yetki: Sami’nin işleme özel kararı gerekli.');
 if(!['seo','ads','web'].includes(plan.scope)||!ROUTINE_ACTIONS.includes(plan.action))return finish('sami_required','Devredilen SEO / Ads / web kapsamının dışında veya tanımsız işlem.');
 if(!plan.effects||EFFECTS.some(k=>plan.effects[k]!==false)||typeof plan.cost!=='number'||plan.cost!==0)return finish('needs_information','Etki veya maliyet bilinmiyor. Koordinatör önce kapsamı netleştirmeli.');
 if(plan.evidenceStatus!=='verified'||!Array.isArray(plan.sources)||!plan.sources.length||plan.sources.some(s=>{try{const u=new URL(s);return !['https:','http:'].includes(u.protocol)||!!u.username||!!u.password}catch{return true}}))return finish('needs_information','Kaynak veya doğrulama eksik. Araştırmayı tamamla; öneriyi onaylama.');
 if(plan.conflict===true)return finish('needs_revision','Çelişen kanıt var. Koordinatör düzeltme ister; kendi kendine kesinleştirmez.');
 if(plan.conflict!==false||!plan.owner||!plan.deliverable)return finish('needs_information','Sahip, teslim veya çelişki kontrolü eksik.');
 const research=plan.researchTopic?recall(researchEntries,{topic:plan.researchTopic,branch:plan.researchBranch}):null;
 if(research?.action==='resolve_conflict')return {...finish('needs_revision',research.reason),research};
 return {...finish('coordinator_approved','Sıfır ek harcamalı, geri alınabilir araştırma / taslak işi. Koordinatör planı kabul etti; yürütme ayrıca izlenir.'),...(research?{research}:{})};
}
export const noEffects=()=>Object.fromEntries(EFFECTS.map(k=>[k,false]));
