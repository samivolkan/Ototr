import {D,S,task,canReadTask,canWriteTask,me} from '../core/store.js';
import {A,IN,applyPatch} from '../actions/actions.js';
import {render} from '../shell/render.js';
import {esc} from '../core/utils.js';
import {ic} from '../core/icons.js';
import {toast} from '../ui/toast.js';
import {commitTaskWrite} from './task-write.js';
import {readAssignmentReceipt,acceptAssignment,assignmentReceiptCurrent,readTaskDelivery,advanceTaskDelivery,taskDeliveryCurrent,flushWorkspace,refreshWorkspace,workspaceVersion} from '../erp-bridge.js';
import {erpTaskView,ERP_FLOW_LABELS,assertErpIntent} from './erp-task-view.mjs';
import {setErpTaskStage} from './operations-context.mjs';
const records=new Map();
function flowError(error){const message=String(error?.message||'İşlem doğrulanamadı.');return /failed to fetch|fetch failed|networkerror|load failed|aborterror|timed? ?out|timeout/i.test(message)?'Sunucu yanıtı alınamadı. Bağlantınızı kontrol edip güncel görev kaydını okuyun.':message;}
export const isErpWorkspace=()=>!new URLSearchParams(location.search).has('demo');
const stamp=t=>workspaceVersion()+':'+JSON.stringify(t);
const actorRecord=id=>{const row=records.get(id);return row?.actor===D().me?row:null;};
const draftFor=id=>S.ui.erpDeliveryDrafts?.[id]||{};
function fresh(id,row=actorRecord(id)){
 return !!row?.receipt&&!!row?.delivery&&assignmentReceiptCurrent(id)&&taskDeliveryCurrent(id)&&row.receipt.source_revision===row.delivery.source_revision;
}
export function erpTaskState(t){
 const row=actorRecord(t.id),ready=fresh(t.id,row),busy=!!row?.loading||!!row?.acting||S.ui.commitBusy;
 const model=erpTaskView(t,row?.receipt,row?.delivery,{fresh:ready,writer:me()?.status==='active'&&me()?.role!=='Guest',busy,offline:S.ui.offline||!navigator.onLine});
 if(ready)setErpTaskStage(t,model.stage);
 return {...model,ready,busy,row,draft:draftFor(t.id)};
}
export async function loadErpTaskFlow(id,{force=false}={}){
 if(!isErpWorkspace()||!task(id)||task(id).workflowMeta?.managed===true||!canReadTask(task(id))||S.ui.commitBusy)return null;
 let row=actorRecord(id)||{actor:D().me};
 if(row.loading||row.acting||(!force&&row.failedStamp===stamp(task(id))))return null;
 const actor=D().me;row.loading=true;row.error='';records.set(id,row);render();
 try{
  await flushWorkspace();await refreshWorkspace();
  if(D().me!==actor||!task(id)||!canReadTask(task(id)))throw Error('Oturum veya görev erişimi değişti.');
  const [receipt,delivery]=await Promise.all([readAssignmentReceipt(id),readTaskDelivery(id)]);
  if(D().me!==actor||!task(id)||receipt.source_revision!==delivery.source_revision)throw Error('Görev kapsamı değişti; güncel kaydı yeniden açın.');
  row={actor,receipt,delivery,error:'',loading:false,acting:false};records.set(id,row);
  S.ui.deliveryStates ||= {};S.ui.deliveryStates[id]=delivery;
  erpTaskState(task(id));return row;
 }catch(error){row.error=flowError(error);row.failedStamp=stamp(task(id));return null;}
 finally{row.loading=false;if(D().me===actor)render();}
}
function flowButton(t,action,{mobile=false}={}){
 const state=erpTaskState(t),d=state.row?.delivery;
 return `<button type="button" class="${mobile?'mo-button mo-primary':'btn '+(action==='reject'?'btn-secondary':'btn-primary')}" data-a="erpTaskAction" data-id="${esc(t.id)}" data-command="${action}" data-revision="${esc(d?.source_revision||'')}" data-version="${d?.version??0}" ${state.disabled?'disabled':''}>${ic(action==='accept'?'circle-play':action==='submit'?'send':action==='refresh'?'refresh-cw':'check',19)}${state.busy?'İşlem sürüyor…':ERP_FLOW_LABELS[action]}</button>`;
}
export function erpTaskPanel(t,{mobile=false}={}){
 if(!isErpWorkspace())return '';
 const state=erpTaskState(t),{row,draft,actions}=state,d=row?.delivery;
 if(state.managed)return '<section class="erp-task-flow panel" data-delivery-panel translate="no"><h3>Yönetilen iş akışı</h3><p>Bu görev kendi akışının kabul ve onay adımlarına bağlıdır.</p><button class="btn btn-secondary" data-a="flowSelect" data-id="'+esc(t.id)+'">Ajan ve iş akışları merkezini aç</button></section>';
 const proof=actions.includes('submit'),review=actions.includes('approve')||actions.includes('reject');
 const staleDraft=!!draft.revision&&draft.revision!==d?.source_revision;
 const missingReviewer=!D().members.some(p=>p.status==='active'&&p.id!==t.assignee&&['Owner','Admin'].includes(p.role));
 return `<section class="erp-task-flow ${mobile?'mo-live-flow':'panel'}" data-delivery-panel data-erp-task="${esc(t.id)}" translate="no"><h3>Kabul, teslim ve onay</h3>
 ${row?.error?`<p class="mo-warning" role="alert">${esc(row.error)}</p>`:''}
 ${!state.ready?'<p class="muted" role="status">'+(state.busy?'Güncel sunucu kaydı alınıyor…':'İşlemden önce güncel görev kaydını okuyun.')+'</p>':`<p class="erp-flow-caption">${row.receipt.accepted?'Güncel görev kabul edildi':'Güncel görev kabul bekliyor'}${d.current&&d.state==='reviewed'?' · İncelendi, yönetici kapanışı bekliyor':''}</p>`}
 ${d&&!d.current&&d.state!=='not_submitted'?'<p class="mo-warning">Görev kapsamı değişti. Eski teslim güncel onay sayılmaz; sorumlu yeniden kabul edip teslim etmelidir.</p>':''}
 ${d?.reference?`<p class="erp-proof-reference"><b>Teslim referansı:</b> ${esc(d.reference)}</p>`:''}
 ${d?.review_note?`<p class="erp-proof-reference"><b>İnceleme gerekçesi:</b> ${esc(d.review_note)}</p>`:''}
 ${missingReviewer&&state.stage!=='closed'?'<p class="mo-warning" role="status">Bu ERP kapsamında sorumludan farklı aktif bir yönetici yok. Teslim kaydedilebilir; onay ve kapanış için İK yetki eşlemesi gerekli.</p>':''}
 ${staleDraft?'<p class="mo-warning">Görev kapsamı değişti. Teslim veya onay notunu güncel kapsamı inceleyerek düzenleyin.</p>':''}
 ${proof?`<label class="mo-field">Kanıt / kayıt referansı<input class="input" id="erp-reference-${esc(t.id)}" data-in="erpDeliveryDraft" data-id="${esc(t.id)}" data-field="reference" data-delivery-reference maxlength="1000" value="${esc(draft.reference||'')}" placeholder="Belge bağlantısı veya kayıt numarası"><small>En az 5 karakter. Referans ve içerik yönetici incelemesine sunulur.</small></label>`:''}
 ${review?`<label class="mo-field">İnceleme gerekçesi<textarea class="textarea" id="erp-review-${esc(t.id)}" data-in="erpDeliveryDraft" data-id="${esc(t.id)}" data-field="note" data-delivery-note maxlength="2000" rows="3" placeholder="Güncel teslimi inceleyip karar gerekçesini yazın">${esc(draft.note||'')}</textarea></label>`:''}
 <div class="erp-flow-buttons">${actions.filter(a=>!mobile||a==='reject').map(action=>flowButton(t,action)).join('')}${mobile&&actions[0]!=='refresh'?flowButton(t,'refresh'):''}</div>
 ${!actions.length&&state.ready?`<p class="muted">${state.stage==='closed'?'Görev sunucuda kapandı.':'Sıradaki işlem yetkili kişinin ekranında.'}</p>`:''}</section>`;
}
export function erpTaskFooter(t){
 const state=erpTaskState(t),primary=state.actions[0];
 if(state.managed)return '<footer class="mo-detail-actions" data-delivery-panel><button class="mo-button mo-primary" data-a="flowSelect" data-id="'+esc(t.id)+'">İş akışını aç</button></footer>';
 return `<footer class="mo-detail-actions" data-delivery-panel>${primary?flowButton(t,primary,{mobile:true}):`<span class="mo-footer-wait">${state.stage==='closed'?'Görev kapandı':'Yetkili kişinin işlemi bekleniyor'}</span>`}<button class="mo-filter" data-a="mobileComments" data-id="${esc(t.id)}" aria-label="Görev sohbetini aç">${ic('message-circle',24)}</button></footer>`;
}
function assertDraft(id,delivery){
 const draft=draftFor(id);
 if(draft.revision&&draft.revision!==delivery.source_revision)throw Error('Taslak önceki görev kapsamına ait. Güncel teslimi inceleyip notu düzenleyin.');
}
async function runFlowAction(el){
 const id=el.dataset.id,command=el.dataset.command,t=task(id),initial=actorRecord(id);
 if(!isErpWorkspace()||!t||!canReadTask(t)||initial?.acting||initial?.loading||S.ui.commitBusy)return;
 if(command==='refresh'){await loadErpTaskFlow(id,{force:true});return;}
 try{
  if(S.ui.offline||!navigator.onLine)throw Error('Bağlantı kapalı. İşlem gönderilmedi; yazdıklarınız korunuyor.');
  if(!fresh(id,initial))throw Error('Görev ekranı değişti. Güncel kaydı okuyup işlemi yeniden seçin.');
  assertErpIntent(el.dataset,initial.delivery);assertDraft(id,initial.delivery);
  if(!erpTaskState(t).actions.includes(command))throw Error('Bu işlem için güncel görev durumu ve yetki gerekli.');
  initial.acting=true;render();await flushWorkspace();
  if(!fresh(id,initial))throw Error('Görev kaydedilirken değişti. Güncel kapsamı inceleyip yeniden deneyin.');
  assertErpIntent(el.dataset,initial.delivery);
  if(command==='accept'){
   // A changed submission must first return to work before a fresh acceptance.
   if(task(id).status==='review'&&!initial.delivery.current){
    const saved=await commitTaskWrite(()=>{if(task(id).assignee!==D().me)throw Error('Sorumlu değişti.');applyPatch(task(id),{status:'progress'});});
    if(!saved)throw Error('Yeni çalışma aşaması kaydedilemedi.');
   }
   await acceptAssignment(id);
   if(task(id).status!=='progress'){
    const saved=await commitTaskWrite(()=>{if(task(id).assignee!==D().me||!canWriteTask(task(id)))throw Error('Sorumlu veya yetki değişti.');applyPatch(task(id),{status:'progress'});});
    if(!saved)throw Error('Kabul kaydı alındı; başlatma kaydı doğrulanamadı. Yenileyip tekrar deneyin.');
   }
  }else{
   const draft=draftFor(id),payload=command==='submit'?{reference:draft.reference||''}:command==='close'?{}:{decision:command==='approve'?'approve':'reject',note:draft.note||''};
   await advanceTaskDelivery(id,['approve','reject'].includes(command)?'review':command,payload);
   if(S.ui.erpDeliveryDrafts)delete S.ui.erpDeliveryDrafts[id];
  }
  toast('İşlem ortak ERP kaydından doğrulandı.');
 }catch(error){toast(flowError(error),{kind:'err',ms:7000});}
 finally{
  if(initial)initial.acting=false;
  await loadErpTaskFlow(id,{force:true});
 }
}
export function afterErpTaskRender(){
 if(!isErpWorkspace()||!S.ui.drawer||S.ui.commitBusy||S.ui.offline||!navigator.onLine)return;
 const t=task(S.ui.drawer);if(!t||!canReadTask(t))return;
 if(t.workflowMeta?.managed===true)return;
 const row=actorRecord(t.id);
 if(fresh(t.id,row)||row?.loading||row?.acting||row?.failedStamp===stamp(t))return;
 queueMicrotask(()=>void loadErpTaskFlow(t.id));
}
export function registerErpTaskFlow(){
 A.erpTaskAction=runFlowAction;
 window.addEventListener('online',()=>{if(!isErpWorkspace())return;render();if(S.ui.drawer)void loadErpTaskFlow(S.ui.drawer,{force:true});});
 IN.erpDeliveryDraft=el=>{
  const id=el.dataset.id,field=el.dataset.field;if(!['reference','note'].includes(field))return;
  const previous=draftFor(id),revision=actorRecord(id)?.delivery?.source_revision;
  S.ui.erpDeliveryDrafts ||= {};S.ui.erpDeliveryDrafts[id]={...previous,[field]:el.value,revision};
  if(previous.revision&&previous.revision!==revision)render();
 };
 const open=A.openTask;A.openTask=el=>{open(el);if(isErpWorkspace()&&S.ui.drawer===el.dataset.id)void loadErpTaskFlow(el.dataset.id);};
 const done=A.toggleDone;A.toggleDone=el=>{if(isErpWorkspace())A.openTask(el);else done(el);};
}
