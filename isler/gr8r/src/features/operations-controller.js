import {D,S,allTasks,save,mem,task,canReadTask} from '../core/store.js';
import {A,IN} from '../actions/actions.js';
import {esc} from '../core/utils.js';
import {ic} from '../core/icons.js';
import {render,go} from '../shell/render.js';
import {toast} from '../ui/toast.js';
import {isHostedDemo} from '../data/member-demo.js';
import {isFlowTask} from './workflow-engine.mjs';
import {taskStage,STAGE_LABELS,assignmentIssues,taskTotals} from './operations-context.mjs';
import {operationTasks,currentOperations} from './operations-state.js';
import {taskKind,ensureOperations,ensureLifecycle,lifecycleActions,lifecycleBlockers,advanceLifecycle,configureLifecycle,managesTask,canReview,evidenceCurrent,stageDeadline,scanEscalations,deliverNotifications,extendLifecycle,reassignLifecycle,markNotificationSeen} from './task-lifecycle.mjs';
import './operations-panels.css';
const date=time=>Number.isFinite(time)?new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',dateStyle:'short',timeStyle:'short'}).format(time):'Doğrulanmadı';
const names={accept:'Görevi kabul et',submit:'Sonuç ve kanıtı teslim et',approve:'Güncel teslimi onayla',return:'Düzeltme iste',configure:'İşleyiş yapılandırıldı',extend:'Ek süre verildi',reassign:'Sorumluluk devredildi'};
const who=id=>mem(id)?.name||'Eşleme gerekli';
const options=(rows,selected)=>rows.map(([value,name])=>`<option value="${esc(value)}" ${selected===value?"selected":""}>${esc(name)}</option>`).join('');
function commit(operation){
 const before=structuredClone(D());
 try{const result=operation();scanEscalations(D());deliverNotifications(D(),{failIds:D().taskOperations?.deliveryFailIds||[]});if(!save())throw new Error('İşlem kaydedilemedi; önceki kayıt korundu.');render();return result;}
 catch(error){S.data=before;render();throw error;}
}
export function connectionState(){
 if(isHostedDemo)return S.ui.localSaveError?{state:'error',at:S.ui.localLastSuccess,error:'Yerel kayıt başarısız. Son başarılı kayıt korunuyor.'}:{state:'local',at:S.ui.localLastSuccess,error:''};
 return S.ui.workspaceHealth||{state:'unknown',at:null,error:''};
}
export function connectionHtml(){
 const health=connectionState(),offline=S.ui.offline||!navigator.onLine;
 const label=offline?'Bağlantı kapalı':({local:'Yerel örnek kayıt',ready:'Veri güncel',error:'Veri alınamadı / kayıt doğrulanamadı',loading:'Veriler yükleniyor',unknown:'Bağlantı henüz doğrulanmadı'})[health.state]||'Veri durumu doğrulanamadı';
 return `<div class="op-connection ${offline||health.state==='error'?'problem':''}" role="status" data-connection-state="${offline?'offline':health.state}">${ic(offline?'wifi-off':health.state==='error'?'triangle-alert':'check-check',15)}<b>${label}</b><span>${isHostedDemo?'Bu tarayıcıdaki örnek veriler.':'Son başarılı eşitleme:'} ${date(health.at)}</span>${health.error?`<span>${esc(health.error)}</span>`:''}${!isHostedDemo?'<button class="btn btn-ghost btn-sm" data-a="operationRefresh">Yeniden dene</button>':''}</div>`;
}
export function lifecyclePanel(t){
 if(!isHostedDemo)return '';
 const state=t.lifecycle;if(!state)return '';
 const actions=lifecycleActions(D(),t,D().me),primary=actions[0],issues=lifecycleBlockers(D(),t),manager=managesTask(D(),t,D().me),configure=manager||t.creator===D().me;
 const deadline=stageDeadline(D(),t),note=S.ui.lifecycleNotes?.[D().me+':'+t.id]||'';
 const reviewers=D().members.filter(p=>p.status==='active'&&p.id!==t.assignee&&canReview(D(),t,p.id));
 const history=state.events||[],submissions=state.submissions||[];
 return `<section class="op-lifecycle panel" data-lifecycle="${esc(t.id)}" data-version="${state.version}" translate="no">
 <div class="panel-h"><h2>${ic('workflow',16)} İşleyiş ve sıradaki işlem</h2><span class="badge">${STAGE_LABELS[taskStage(t)]}</span></div><div class="panel-b">
 <ol class="op-stepper">${[['assigned','Kabul'],['working','Çalışma'],['review','Teslim / onay'],['correction','Düzeltme'],['closed','Kapanış']].map(([id,name])=>`<li class="${id===taskStage(t)?'active':''}">${name}</li>`).join('')}</ol>
 <p><b>Beklenen sonuç:</b> ${esc(t.expectedResult||t.title)}</p><p class="muted">Sorumlu: ${esc(who(t.assignee))} · Onaylayıcı: ${t.reviewerId?esc(who(t.reviewerId)):'Küçük operasyon politikasında doğrudan kapanış'}</p>
 ${issues.length?`<ul class="op-warning" role="alert">${issues.map(reason=>`<li>${esc(reason)}</li>`).join('')}</ul>`:''}
 ${state.legacyClosure?'<p class="op-warning">Önceki kapanış kaydı içe aktarıldı; bağımsız onay kanıtı doğrulanmadı.</p>':''}
 ${deadline?`<div class="op-deadline"><b>${{accept:'Kabul',work:'Teslim',review:'Onay',correction:'Düzeltme'}[deadline.stage]} süresi</b><span>${date(deadline.dueAt)}</span><small>${deadline.policyVersion} · Takvim saati · Europe/Istanbul · Örnek politika</small></div>`:'<p class="muted">Bu aşamanın süre başlangıcı doğrulanmadı veya iş kapandı.</p>'}
 ${primary&&primary!=='accept'?`<label class="label">Sonuç / kanıt / gerekçe<textarea class="textarea" data-in="lifecycleNote" data-id="${esc(t.id)}" rows="3" maxlength="4000" aria-label="Sonuç ve güncel kanıt">${esc(note)}</textarea></label>`:''}
 <div class="op-main-action">${primary?`<button class="btn btn-primary" data-a="lifecycleAction" data-id="${esc(t.id)}" data-version="${state.version}" data-action="${primary}">${names[primary]}</button>`:'<span class="muted">Bu aşamada yetkili sorumlunun işlemi bekleniyor.</span>'}${actions.includes('return')&&primary!=='return'?`<button class="btn btn-secondary" data-a="lifecycleAction" data-id="${esc(t.id)}" data-version="${state.version}" data-action="return">Düzeltme iste</button>`:''}</div>
 ${configure&&state.stage!=='closed'?`<details class="op-setup"><summary>Sorumlu ve onay düzenini yapılandır</summary><form data-submit="lifecycleConfigure" data-id="${esc(t.id)}"><label>İş türü<select name="kind" class="select">${options([['operation','Küçük operasyon'],['finance','Finans'],['hr','İnsan kaynakları'],['legal','Hukuk']],taskKind(D(),t))}</select></label><label>Bağımsız yönetici<select name="reviewer" class="select"><option value="">Seçiniz</option>${reviewers.map(p=>`<option value="${esc(p.id)}" ${t.reviewerId===p.id?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><button class="btn btn-secondary" type="submit">İşleyişi kaydet</button></form><p>Finans, İK ve hukuk işlerinde küçük operasyon seçimi kontrollü kapanışı kaldırmaz.</p></details>`:''}
 ${manager&&deadline?`<details class="op-setup"><summary>Ek süre veya sorumlu devri</summary><form data-submit="lifecycleManage" data-id="${esc(t.id)}"><label>İşlem<select class="select" name="action"><option value="extend">Ek süre</option><option value="reassign">Sorumlu devri</option></select></label><label>Saat<input type="number" min="1" max="720" name="hours" value="4" class="input"></label><label>Yeni sorumlu<select name="to" class="select">${D().members.filter(p=>p.status==='active'&&p.role!=='Guest'&&p.id!==t.assignee&&p.id!==t.reviewerId).map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label><label>Gerekçe<input class="input" name="reason" required maxlength="1000"></label><button class="btn btn-secondary" type="submit">Kaydet</button></form><p>Geçmiş gecikme ve teslim kayıtları korunur.</p></details>`:''}
 <details class="op-setup"><summary>Teslim kanıtları · ${submissions.length}</summary>${submissions.map((entry,i)=>`<article class="op-evidence"><b>Teslim ${i+1} · ${esc(who(entry.by))}</b><time>${date(entry.at)}</time><p>${esc(entry.note)}</p><small>${entry.returnedAt?'Düzeltme istendi':i===submissions.length-1&&evidenceCurrent(t)?'Kaynakla güncel':'Önceki kaynak sürümü'}</small></article>`).join('')||'<p>Henüz teslim kanıtı yok.</p>'}</details>
 <details class="op-setup"><summary>İşlem geçmişi · ${history.length}</summary>${history.map(event=>`<p><b>${esc(names[event.action]||event.action)}</b> · ${esc(who(event.by))} · ${date(event.at)}<br>${esc(event.note)}</p>`).join('')||'<p>Önceki olay zamanı doğrulanmadı.</p>'}</details>
 <small>Bu ekrandaki örnek politika işletmenin onaylanmış çalışma takvimi değildir. Kapanış ödeme, mesaj veya dış yayın yapıldığını göstermez.</small>
 </div></section>`;
}
function taskRow(t,reason=''){
 return `<button class="op-queue-row" data-a="openTask" data-id="${esc(t.id)}"><span><small>${esc(t.key)}</small><b>${esc(t.title)}</b><small>${esc(who(t.assignee))}${reason?' · '+esc(reason):''}</small></span><span>${STAGE_LABELS[taskStage(t)]}</span>${ic('chevron-right',15)}</button>`;
}
export function pageCoordination(){
 const context=currentOperations(),tasks=operationTasks(),issues=assignmentIssues(D(),tasks).concat(tasks.filter(t=>t.lifecycle).flatMap(t=>{const reasons=lifecycleBlockers(D(),t);return reasons.length?[{task:t,reasons}]:[]}));
 const unique=[...new Map(issues.map(row=>[row.task.id,row])).values()],escalations=(D().taskOperations?.escalations||[]).filter(e=>e.state==='open'&&(e.recipient===D().me||tasks.some(t=>t.id===e.taskId))),totals=taskTotals(tasks,D().me);
 return `<div class="page wide op-page" translate="no"><header class="ph"><div><h1>Koordinasyon ve iş kabul kuyruğu</h1><p>${context.role==='coordinator'?'Koordinatör kapsamı':'Yetkili görev kapsamı'} · ${totals.open} açık iş</p></div><button class="btn btn-secondary" data-a="operationScan">Süreleri yeniden tara</button></header>${connectionHtml()}${S.ui.operationScanError?`<p class="op-warning" role="alert">${esc(S.ui.operationScanError)}</p>`:''}<div class="oh-panels"><section class="panel"><div class="panel-h"><h2>Atama engelleri</h2><span class="badge">${unique.length}</span></div>${unique.map(({task,reasons})=>taskRow(task,reasons.join(' · '))).join('')||'<p class="op-empty">Bu kapsamda atama engeli yok.</p>'}</section><section class="panel"><div class="panel-h"><h2>Aşama süresi geçen işler</h2><span class="badge">${escalations.length}</span></div>${escalations.map(event=>{const item=tasks.find(t=>t.id===event.taskId);return item?taskRow(item,`${{accept:'Kabul',work:'Teslim',review:'Onay',correction:'Düzeltme'}[event.stage]} süresi · ${date(event.originalDueAt)}`):'<p class="op-empty">Yetkili olduğunuz bir koordinasyon olayı var; görev içeriği için erişim gerekli.</p>'}).join('')||'<p class="op-empty">Bu kapsamda süresi aşılmış olay yok.</p>'}</section></div>${notificationTable(tasks)}</div>`;
}
function notificationTable(tasks){
 const visible=(D().taskOperations?.outbox||[]).filter(n=>n.recipient===D().me||tasks.some(t=>t.id===n.taskId&&managesTask(D(),t,D().me)));
 return `<section class="panel op-notices"><div class="panel-h"><h2>Bildirim kayıtları</h2></div><p class="muted">Gönderim, görülme ve görev kabulü farklı kanıtlardır. Demo gönderimi yalnız uygulama içi kayıt anlamına gelir.</p>${visible.slice(-30).reverse().map(n=>`<div class="op-notice"><b>${esc(who(n.recipient))}</b><span>${{queued:'Sırada',sent:'Uygulama içine kaydedildi',failed:'Gönderilemedi'}[n.state]}</span><span>${n.seenAt?'Görüldü: '+date(n.seenAt):'Görülme kanıtı yok'}</span>${n.error?`<small class="bad">${esc(n.error)}</small><button class="btn btn-sm" data-a="notificationRetry" data-id="${n.id}">Tekrar dene</button>`:''}</div>`).join('')||'<p class="op-empty">Bu kapsamda bildirim kaydı yok.</p>'}</section>`;
}
export function pageApprovals(){
 const rows=(isHostedDemo?operationTasks():allTasks()).filter(t=>taskStage(t)==='review'&&(isHostedDemo?t.reviewerId===D().me&&canReview(D(),t,D().me):['Owner','Admin'].includes(mem(D().me)?.role)&&t.assignee!==D().me&&(!t.reviewerId||t.reviewerId===D().me||t.creator===D().me)));
 return `<div class="page wide op-page" translate="no"><header class="ph"><div><h1>Onay merkezi</h1><p>Yalnız bağımsız onay yetkiniz olan teslimler.</p></div></header>${connectionHtml()}<section class="panel">${rows.map(t=>taskRow(t,!isHostedDemo?'Sunucudaki güncel teslim ve inceleme kaydı':evidenceCurrent(t)?'Güncel teslim kanıtı':'Kanıt güncel değil; düzeltme gerekli')).join('')||'<p class="op-empty">Bu kapsamda onayınızı bekleyen teslim yok.</p>'}</section></div>`;
}
export function registerOperations(){
 if(isHostedDemo){ensureOperations(D());for(const item of D().tasks)ensureLifecycle(D(),item);scanEscalations(D());deliverNotifications(D(),{failIds:D().taskOperations?.deliveryFailIds||[]});save();}
 S.ui.lifecycleNotes ||= {};
 if(isHostedDemo&&!S.ui.operationTimer)S.ui.operationTimer=setInterval(()=>{
  if(S.ui.commitBusy||S.ui.offline||!navigator.onLine)return;
  const before=structuredClone(D()),old=JSON.stringify(D().taskOperations);
  try{
   for(const item of D().tasks)ensureLifecycle(D(),item);
   scanEscalations(D());deliverNotifications(D(),{failIds:D().taskOperations?.deliveryFailIds||[]});
   if(JSON.stringify(D().taskOperations)!==old){if(!save())throw new Error('Süre olayları kaydedilemedi; son kayıt korundu.');if(S.ui.route==='coordination'&&!S.ui.drawer&&!S.ui.modals.length)render();}
   S.ui.operationScanError='';
  }catch(e){S.data=before;S.ui.operationScanError=e.message;}
 },30000);
 if(isHostedDemo){
  A.demoWorkflows=()=>go('agent-center');
  for(const legacy of ['demoFranchiseApplication','demoFranchiseApprove','demoWorkflowReview','demoWorkflowCreate','demoWorkflowRespond','demoWorkflowResolve'])A[legacy]=el=>{
   const item=task(el?.dataset?.id);S.ui.modals=[];
   toast('Bu örnek işlem güncel kabul, kanıt ve bağımsız onay protokolünden ilerler.',{kind:'info'});
   if(item)A.openTask({dataset:{id:item.id}});else go('agent-center');
  };
 }
 IN.lifecycleNote=el=>{S.ui.lifecycleNotes[D().me+':'+el.dataset.id]=el.value;};
 const error=e=>toast(e.message||'İşlem doğrulanamadı.',{kind:'err',ms:8000});
 A.lifecycleAction=el=>{if(!isHostedDemo)return error(new Error('Bu yerel işleyiş protokolü canlıda etkinleştirilmedi.'));
  try{const item=task(el.dataset.id);if(isFlowTask(item))return A.flowSelect({dataset:{id:item.id}});
   commit(()=>advanceLifecycle(D(),item.id,el.dataset.action,{version:Number(el.dataset.version),note:S.ui.lifecycleNotes[D().me+':'+item.id]||'',online:!S.ui.offline&&navigator.onLine},D().me));delete S.ui.lifecycleNotes[D().me+':'+item.id];toast('İşlem kaydedildi.');}
  catch(e){error(e);}
 };
 A.lifecycleConfigure=form=>{if(!isHostedDemo)return;try{const values=new FormData(form);commit(()=>configureLifecycle(D(),form.dataset.id,{kind:values.get('kind'),reviewerId:values.get('reviewer')},D().me));toast('İşleyiş kaydedildi.');}catch(e){error(e);}};
 A.lifecycleManage=form=>{if(!isHostedDemo)return;try{if(S.ui.offline||!navigator.onLine)throw new Error('Bağlantı kapalıyken devir veya süre değişmez.');const values=new FormData(form);commit(()=>values.get('action')==='extend'?extendLifecycle(D(),form.dataset.id,Number(values.get('hours')),values.get('reason'),D().me):reassignLifecycle(D(),form.dataset.id,values.get('to'),values.get('reason'),D().me));toast('Geçmiş korunarak işlem kaydedildi.');}catch(e){error(e);}};
 A.operationScan=()=>{try{if(!isHostedDemo)throw new Error('Canlı tarama için sunucu protokolü gerekli.');const n=commit(()=>scanEscalations(D()));toast(`${n} yeni süre olayı; mevcut olaylar yinelenmedi.`);}catch(e){error(e);}};
 A.notificationRetry=el=>{try{commit(()=>{const n=D().taskOperations.outbox.find(n=>n.id===el.dataset.id),item=task(n?.taskId);if(!n||!item||!canReadTask(item)||!managesTask(D(),item,D().me))throw new Error('Bildirim için işlem yetkiniz yok.');n.state='queued';n.error='';});}catch(e){error(e);}};
 A.operationSeen=el=>{try{commit(()=>markNotificationSeen(D(),el.dataset.id,D().me));}catch(e){error(e);}};
 A.operationRefresh=async()=>{try{if(isHostedDemo){S.ui.localSaveError=false;render();return;}await (await import('../erp-bridge.js')).refreshWorkspace();render();}catch(e){error(e);}};
 A.operationQueue=()=>go('coordination');
}
