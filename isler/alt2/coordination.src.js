// Build: npm exec --yes --package=esbuild@0.28.2 -- esbuild isler/alt2/coordination.src.js --bundle --format=esm --tree-shaking=true --outfile=isler/alt2/coordination.js
import { operatingContext, taskStage, STAGE_LABELS } from '../gr8r/src/features/operations-context.mjs';
import { mayReadTask } from '../gr8r/src/core/task-permissions.mjs';
import { managesTask, stageDeadline } from '../gr8r/src/features/task-lifecycle.mjs';

const app = document.querySelector('#app');
const demoKey='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
const handoffKey='ototr.alt2.feffb11.coordination-handoffs.v1';
const stageNames={accept:'Kabul',work:'Teslim',review:'Onay',correction:'Düzeltme'};
const statusNames={new:'Yönlendirme bekliyor',routed:'Yöneticiye iletildi',accepted:'Takip kabul edildi',responded:'Yanıt verildi',resolved:'Süre olayı sona erdi'};
let cachedRaw, cachedData, queueRoot, homeRoot, queueSignature, homeSignature;
let filter='active', filterActor;
const drafts=new Map();

function readData(){
 try{const raw=localStorage.getItem(demoKey);if(raw!==cachedRaw){cachedData=JSON.parse(raw)?.data;cachedRaw=raw;}return cachedData;}catch{return null;}
}
function readHandoffs(){try{const value=JSON.parse(localStorage.getItem(handoffKey)||'{}');return value&&typeof value==='object'&&!Array.isArray(value)?value:{};}catch{return {};}}
function node(tag,className,text){const el=document.createElement(tag);if(className)el.className=className;if(text!==undefined)el.textContent=text;return el;}
function button(text,action){const el=node('button','btn btn-secondary',text);el.type='button';if(action)el.dataset.alt2CoordAction=action;return el;}
function person(data,id){return data.members.find(p=>p.id===id);}
function name(data,id){return person(data,id)?.name||'Atanmamış';}
function date(value){return Number.isFinite(value)?new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'}).format(value):'Doğrulanmadı';}
function eventTask(data,event){return data.tasks.find(t=>t.id===event.taskId);}
function isResolved(event,task){return event.state!=='open'||!task||task.archived||taskStage(task)==='closed'||(task.lifecycle&&task.lifecycle.cycle!==event.cycle);}
function eligibleManagers(data,task,actor){
 if(!task)return [];
 return data.members.filter(p=>p.id!==actor&&managesTask(data,task,p.id)).sort((a,b)=>{
  const unit=task.targetUnitId||data.projects.find(p=>p.id===task.project)?.team;
  const local=p=>operatingContext(data,p.id).units.includes(unit)&&!['Owner','Admin'].includes(p.role);
  return Number(local(b))-Number(local(a))||a.name.localeCompare(b.name,'tr');
 });
}
function rowsFor(data,records){
 const actor=person(data,data.me);if(!actor||actor.status!=='active'||actor.role==='Guest')return [];
 return (data.taskOperations?.escalations||[]).flatMap(event=>{
  const task=eventTask(data,event),record=records[event.id];
  const coordinator=event.recipient===actor.id;
  const routed=record?.target===actor.id&&task&&managesTask(data,task,actor.id);
  const supervisor=!!task&&managesTask(data,task,actor.id);
  if(!coordinator&&!routed&&!supervisor)return [];
  const resolved=isResolved(event,task),readable=!!task&&mayReadTask(task,data.projects.find(p=>p.id===task.project),actor);
  return [{event,task,record,coordinator,routed,readable,resolved,followupLate:!resolved&&Number.isFinite(record?.targetDueAt)&&record.targetDueAt<Date.now()&&['routed','accepted'].includes(record.status),status:resolved?'resolved':record?.status||'new'}];
 }).sort((a,b)=>Number(a.resolved)-Number(b.resolved)||(a.event.originalDueAt||0)-(b.event.originalDueAt||0));
}
function updateHandoff(eventId,action,values){
 const data=readData(),records=readHandoffs();
 if(!data||!navigator.onLine)throw Error('Bağlantı kapalıyken yönlendirme kaydedilemez.');
 const row=rowsFor(data,records).find(r=>r.event.id===eventId);
 if(!row||row.resolved)throw Error('Bu süre olayı artık işlem beklemiyor.');
 const old=row.record,actor=data.me;
 const note=String(values.get('note')||'').trim();
 if(!note||note.length>1000)throw Error('İşlem gerekçesi veya yanıtı 1–1000 karakter olmalıdır.');
 let target=old?.target,status;
 if(action==='route'||action==='reroute'){
  if(!row.coordinator||(action==='route'&&old)||(action==='reroute'&&!old))throw Error('Bu olay için yönlendirme yetkiniz yok.');
  target=String(values.get('target')||'');
  if(target===old?.target||!eligibleManagers(data,row.task,actor).some(p=>p.id===target))throw Error('Görev üzerinde işlem yapabilen aktif yönetici seçin.');status='routed';
 }else if(action==='accept'){
  if(!row.routed||old?.status!=='routed')throw Error('Takip kabulü yalnızca atanmış yönetici tarafından yapılabilir.');status='accepted';
 }else if(action==='respond'){
  if(!row.routed||old?.status!=='accepted')throw Error('Önce yönlendirmeyi kabul edin.');status='responded';
 }else if(action==='request'){
  if(!row.coordinator||old?.status!=='responded')throw Error('Yanıt bekleyen bir yönetici yönlendirmesi gerekli.');status='routed';
 }else throw Error('Geçersiz işlem.');
 const now=Date.now();
 const policy=data.taskOperations?.policyVersions?.find(p=>p.id===row.event.policyVersion);
 const hours=Number(status==='routed'?policy?.hours?.accept:status==='accepted'?policy?.hours?.review:NaN);
 const targetDueAt=Number.isFinite(hours)&&hours>0?now+hours*3600000:null;
 const next={target,status,targetDueAt,history:[...(old?.history||[]),{by:actor,action,note,target,at:now,targetDueAt}]};
 localStorage.setItem(handoffKey,JSON.stringify({...records,[eventId]:next}));
}
function history(data,row){
 if(!row.record?.history?.length)return null;
 const details=node('details','alt2-coord-history');details.append(node('summary','',`Yönlendirme geçmişi · ${row.record.history.length}`));
 for(const entry of row.record.history){const line=node('p','');line.append(node('b','',`${name(data,entry.by)} · ${{route:'Yönlendirdi',reroute:'Yeniden yönlendirdi',accept:'Kabul etti',respond:'Yanıt verdi',request:'Yeniden bilgi istedi'}[entry.action]}`),node('small','',date(entry.at)+(entry.target?' · Takip sorumlusu: '+name(data,entry.target):'')),node('span','',entry.note));details.append(line);}
 return details;
}
function actionForm(data,row,action){
 const form=node('form','alt2-coord-form');form.dataset.event=row.event.id;form.dataset.action=action;
 const draftKey=data.me+':'+row.event.id+':'+action;const prior=drafts.get(draftKey)||{};
 if(action==='route'||action==='reroute'){
  const options=eligibleManagers(data,row.task,data.me).filter(p=>p.id!==row.record?.target);
  if(!options.length)return node('p','muted','Bu görev için işlem yetkisi olan aktif yönetici bulunamadı.');
  const label=node('label','','İlgili yönetici');const select=node('select','select');select.name='target';select.required=true;
  for(const p of options){const option=node('option','',`${p.name} · ${p.title||p.role}`);option.value=p.id;select.append(option);}if(options.some(p=>p.id===prior.target))select.value=prior.target;label.append(select);form.append(label);
 }
 const label=node('label','',action==='respond'?'Alınan aksiyon / sonuç':'Yönlendirme veya işlem notu');const input=node('input','input');input.name='note';input.required=true;input.maxLength=1000;input.value=prior.note||'';input.placeholder=action==='respond'?'Belge veya özel bilgi paylaşmadan alınan aksiyonu yazın':'Kısa işlem gerekçesi';label.append(input);
 const submit=node('button','btn btn-primary',{route:'Yöneticiye ilet',reroute:'Yeni yöneticiye ilet',accept:'Takibi kabul et',respond:'Koordinatöre yanıtla',request:'Yeniden bilgi iste'}[action]);submit.type='submit';form.append(label,submit);
 const error=node('p','alt2-coord-error');error.setAttribute('role','alert');form.append(error);
 form.addEventListener('input',()=>drafts.set(draftKey,Object.fromEntries(new FormData(form))));
 form.addEventListener('change',()=>drafts.set(draftKey,Object.fromEntries(new FormData(form))));
 form.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation();try{updateHandoff(row.event.id,action,new FormData(form));drafts.delete(draftKey);render(true);}catch(e){error.textContent=e.message;}});return form;
}
function eventRow(data,row){
 const {event,task,record}=row;
 const article=node('article','alt2-coord-row');article.dataset.event=event.id;article.dataset.status=row.status;
 const title=node('div','alt2-coord-row-title');
 const unit=data.teams.find(t=>t.id===event.unit)?.name||'Birim eşlemesi gerekli';
 title.append(node('b','',`${unit} · ${stageNames[event.stage]||'Aşama'} süresi`),node('span','alt2-coord-status',statusNames[row.status]));article.append(title);
 const meta=node('p','alt2-coord-meta',`İlk süre: ${date(event.originalDueAt)} · Süre olayı: ${date(event.createdAt)}`);article.append(meta);
 if(row.readable){const open=button(`${task.key||'Görev'} · ${task.title}`);open.dataset.a='openTask';open.dataset.id=task.id;open.classList.add('alt2-coord-open');article.append(open,node('small','',`Sorumlu: ${name(data,task.assignee)} · ${STAGE_LABELS[taskStage(task)]}`));}
 else article.append(node('p','alt2-coord-private','Görev içeriği kısıtlı. Süre olayı ve birim üzerinden yönlendirebilirsiniz.'));
 if(record)article.append(node('p','alt2-coord-meta',`Takip sorumlusu: ${name(data,record.target)} · Son işlem: ${date(record.history?.at(-1)?.at)}`));
 if(!row.resolved&&['routed','accepted'].includes(row.status))article.append(node('p',row.followupLate?'alt2-coord-late':'alt2-coord-meta',`${row.followupLate?'Takip süresi aşıldı':'Takip son tarihi'} · ${date(record.targetDueAt)}`));
 const trail=history(data,row);if(trail)article.append(trail);
 if(!row.resolved){
  if(row.coordinator&&!record)article.append(actionForm(data,row,'route'));
  else if(row.routed&&row.status==='routed')article.append(actionForm(data,row,'accept'));
  else if(row.routed&&row.status==='accepted')article.append(actionForm(data,row,'respond'));
  else if(row.coordinator&&row.status==='responded')article.append(actionForm(data,row,'request'));
  if(row.coordinator&&record){const details=node('details','alt2-coord-history');details.append(node('summary','','Takip sorumlusunu değiştir'),actionForm(data,row,'reroute'));article.append(details);}
 }
 return article;
}
function render(force=false){
 const data=readData(),main=app?.querySelector('#main-content');if(!data||!main)return;
 const route=main.dataset.keep?.split(':')[1],records=readHandoffs(),rows=rowsFor(data,records);
 const actor=person(data,data.me),manager=actor&&actor.role!=='Guest'&&operatingContext(data,actor.id).role!=='employee';
 const signature=cachedRaw+JSON.stringify(records)+Math.floor(Date.now()/60000);
 if(route==='home'&&manager){
  const container=main.querySelector('.alt2-home-dashboard');
  if(container&&(!homeRoot?.isConnected||homeSignature!==signature)){
   const active=rows.filter(r=>!r.resolved);const root=node('div','alt2-coord-home');root.setAttribute('translate','no');
   const link=button(`Koordinasyon takibi · ${active.length} açık süre olayı`);link.dataset.a='go';link.dataset.r='coordination';link.addEventListener('click',()=>{filter='active';filterActor=data.me;});root.append(link);
   const assigned=active.filter(r=>r.routed);if(assigned.length){const mine=button(`Bana iletilen takip · ${assigned.length}`);mine.dataset.a='go';mine.dataset.r='coordination';mine.addEventListener('click',()=>{filter='mine';filterActor=data.me;});root.append(mine);}
   if(homeRoot?.isConnected)homeRoot.replaceWith(root);else container.prepend(root);homeRoot=root;homeSignature=signature;
  }
 }
 if(route!=='coordination'||!manager)return;
 const page=main.querySelector('.op-page');if(!page)return;
 if(!force&&queueRoot?.isConnected&&(queueSignature===signature||queueRoot.contains(document.activeElement)&&document.activeElement.matches('input,select,textarea')))return;
 if(filterActor!==data.me){filter='active';filterActor=data.me;}
 const root=node('section','panel alt2-coord-queue');root.setAttribute('translate','no');root.dataset.actor=data.me;
 const head=node('div','panel-h');head.append(node('h2','','Süre aşımı ve yönetici takibi'),node('span','badge',String(rows.filter(r=>!r.resolved).length)));root.append(head,node('p','alt2-coord-meta alt2-coord-note','Açık süre olayları tüm dönemlerden gelir. Takip kabulü ve yanıt süreleri olayın bağlı olduğu görev kuralından hesaplanır.'));
 const tabs=node('div','alt2-coord-tabs');for(const [key,label,count] of [['active','Açık',rows.filter(r=>!r.resolved).length],['new','Yönlendirme bekleyen',rows.filter(r=>r.status==='new').length],['mine','Bana iletilen',rows.filter(r=>r.routed&&!r.resolved).length],['late','Takip süresi aşılan',rows.filter(r=>r.followupLate).length],['responded','Yanıtlanan',rows.filter(r=>r.status==='responded').length],['resolved','Geçmiş',rows.filter(r=>r.resolved).length]]){const tab=button(`${label} · ${count}`);tab.dataset.filter=key;tab.setAttribute('aria-pressed',String(filter===key));tab.addEventListener('click',()=>{filter=key;render(true);});tabs.append(tab);}root.append(tabs);
 const visible=rows.filter(r=>filter==='active'?!r.resolved:filter==='mine'?r.routed&&!r.resolved:filter==='late'?r.followupLate:r.status===filter);
 if(visible.length)root.append(...visible.map(row=>eventRow(data,row)));else root.append(node('p','alt2-home-empty','Bu görünümde süre olayı yok.'));
 if(queueRoot?.isConnected)queueRoot.replaceWith(root);else{
  const legacy=[...page.querySelectorAll('.oh-panels > .panel')].find(panel=>panel.querySelector('h2')?.textContent.includes('Aşama süresi'));
  if(legacy){const panels=legacy.parentElement;legacy.remove();panels.classList.add('alt2-coord-secondary');panels.before(root);}else page.prepend(root);
 }
 queueRoot=root;queueSignature=signature;
}

// Existing native actions retain their authorization and write path. Expose the missing legacy-task handoff control.
function simplifyManageForm(form){
 if(!form||form.dataset.alt2ManageReady)return;
 const action=form.querySelector('select[name=action]');if(!action)return;
 const update=()=>{
  const extend=action.value==='extend';
  const hours=form.querySelector('[name=hours]');const target=form.querySelector('[name=to]');
  if(hours){hours.closest('label').hidden=!extend;hours.required=extend;}
  if(target){target.closest('label').hidden=extend;target.required=!extend;}
 };
 form.dataset.alt2ManageReady='true';action.addEventListener('change',update);update();
}
function taskControls(){
 const data=readData();if(!data)return;
 for(const drawer of document.querySelectorAll('.drawer')){
  const id=drawer.querySelector('[data-lifecycle]')?.dataset.lifecycle;const task=data.tasks.find(t=>t.id===id);if(!task||taskStage(task)==='closed'||!managesTask(data,task,data.me))continue;
  const panel=drawer.querySelector('.op-lifecycle');if(!panel)continue;
  const managed=!!task.workflowMeta?.managed;
  const configure=panel.querySelector('[data-submit=lifecycleConfigure]')?.closest('details');
  if(managed&&configure)configure.hidden=true;
  let form=drawer.querySelector('[data-submit=lifecycleManage]');
  if(managed){
   if(form){const option=form.querySelector('option[value=reassign]');if(option)option.remove();simplifyManageForm(form);}
   if(!panel.querySelector('.alt2-flow-management')){const link=button('İş akışı sorumluluk yönetimini aç');link.classList.add('alt2-flow-management');link.dataset.a='flowSelect';link.dataset.id=task.id;panel.querySelector('.panel-b')?.append(link);}
   continue;
  }
  if(!form&&!stageDeadline(data,task)){
   const details=node('details','op-setup alt2-legacy-transfer');details.append(node('summary','','Sorumluyu devret'));
   form=node('form','');form.dataset.submit='lifecycleManage';form.dataset.id=task.id;
   const action=node('input');action.type='hidden';action.name='action';action.value='reassign';form.append(action);
   const label=node('label','','Yeni sorumlu');const select=node('select','select');select.name='to';select.required=true;
   for(const p of data.members.filter(p=>p.status==='active'&&p.role!=='Guest'&&p.id!==task.assignee&&p.id!==task.reviewerId)){const option=node('option','',p.name);option.value=p.id;select.append(option);}label.append(select);
   const why=node('label','','Devir gerekçesi');const input=node('input','input');input.name='reason';input.required=true;input.maxLength=1000;why.append(input);
   const save=node('button','btn btn-secondary','Sorumluyu devret');save.type='submit';form.append(label,why,save);details.append(form,node('p','muted','Yeni sorumlu için kabul süresi yeniden başlar. Önceki iş geçmişi saklanır.'));panel.querySelector('.panel-b')?.append(details);
  }
  simplifyManageForm(form);
  if(form&&drawer.classList.contains('mo-drawer')){
   const details=form.closest('details');const advanced=panel.closest('.mo-advanced');if(details&&advanced&&advanced.contains(details)){advanced.before(details);details.classList.add('mo-advanced','alt2-mobile-management');}
  }
 }
}
if(app){const refresh=()=>{render();taskControls();};new MutationObserver(refresh).observe(app,{childList:true,subtree:true});const layer=document.querySelector('#layer');if(layer)new MutationObserver(taskControls).observe(layer,{childList:true,subtree:true});setInterval(refresh,15000);refresh();}
