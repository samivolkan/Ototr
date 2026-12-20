import {SOURCES,centerState,visibleTasks,visibleCases,caseTasks,caseStatus,rankOwners,intake,createSchedule,scanCenter,decision,performance,agentDraft,deliverAgentDraft} from './operations-center-core.mjs';
import {operatingContext,taskStage,STAGE_LABELS,dueTime,overdue} from '../gr8r/src/features/operations-context.mjs';
import {stageDeadline} from '../gr8r/src/features/task-lifecycle.mjs';
import {flowActions} from '../gr8r/src/features/workflow-engine.mjs';
import {roomKeys} from './demo-sync-core.mjs';
import {demoSyncConfig} from './demo-sync-config.js';
const app=document.querySelector('#app'),storage='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1',session='ototr.alt2.feffb11.shared-demo.v1';
const bridge=()=>window.__alt2Operations;
let root,homeLink,signature,actorId,tab='summary',summaryFilter='open',notice='',noticeError=false,busy=false;
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined&&text!==null)n.textContent=text;if(cls)n.className=cls;return n;};
const button=(text,fn,primary=false)=>{const b=el('button',text,'btn '+(primary?'btn-primary':'btn-secondary'));b.type='button';if(fn)b.addEventListener('click',fn);return b;};
const native=(text,route,id)=>{const b=button(text);b.dataset.a=id?'openTask':'go';if(id)b.dataset.id=id;else b.dataset.r=route;return b;};
const title=(text)=>el('h2',text);
const label=(d,id)=>d.members.find(p=>p.id===id)?.name||id||'Atanmamış';
const unit=(d,id)=>d.teams.find(t=>t.id===id)?.name||id;
const role=(d)=>operatingContext(d,d.me).role;
const manager=d=>d.members.find(p=>p.id===d.me)?.role!=='Guest'&&role(d)!=='employee';
const coord=d=>role(d)==='coordinator';
const admin=d=>['Owner','Admin'].includes(d.members.find(p=>p.id===d.me)?.role);
const opts=(values)=>values.map(([v,t])=>{const o=el('option',t);o.value=v;return o;});
function select(name,values){const s=el('select',null,'input');s.name=name;s.append(...opts(values));return s;}
function field(name,input){const l=el('label',name);l.append(input);return l;}
function input(name,placeholder,max=100){const i=el('input',null,'input');i.name=name;i.placeholder=placeholder;i.maxLength=max;i.required=true;return i;}
function paragraph(t){return el('p',t,'alt2-ops-muted');}
function section(name){const p=el('section',null,'alt2-ops-panel');p.append(title(name));return p;}
function run(fn,success){try{const result=bridge().mutate(fn);notice=typeof success==='function'?success(result):success;noticeError=false;signature=null;render();return result;}catch(e){notice=e.message;noticeError=true;signature=null;render();return null;}}
function form(fields,caption,callback){const f=el('form',null,'alt2-ops-form');f.append(...fields);const s=el('button',caption,'btn btn-primary');s.type='submit';f.append(s);f.addEventListener('submit',e=>{e.preventDefault();e.stopPropagation();callback(new FormData(f));});return f;}
const table=(headers,rows)=>{const wrap=el('div',null,'alt2-ops-table');const t=el('table');const head=el('thead'),tr=el('tr');tr.append(...headers.map(h=>el('th',h)));head.append(tr);const body=el('tbody');for(const row of rows){const r=el('tr');for(const value of row){const c=el('td');if(value instanceof Node)c.append(value);else c.textContent=String(value??'—');r.append(c);}body.append(r);}t.append(head,body);wrap.append(t);return wrap;};
const percent=(n,den)=>den?Math.round(n*100/den)+'%':'—';
function taskButton(t){return native((t.key||'')+' · '+t.title,null,t.id);}
function taskTable(d,tasks){return table(['Görev','Sorumlu','Durum','Son tarih'],tasks.map(t=>[taskButton(t),label(d,t.assignee),STAGE_LABELS[taskStage(t)],t.due||'—']));}
async function aiRequest(source,priority,phase,step,open){
 let meta;try{meta=JSON.parse(localStorage.getItem(session));}catch{}
 if(!meta?.code)throw Error('Gerçek YZ önerisi için önce Cihaz bağla → Ortak demo başlat.');
 const keys=await roomKeys(meta.code);
 const response=await fetch(demoSyncConfig.url+'/functions/v1/alt2-operations-ai',{method:'POST',headers:{apikey:demoSyncConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({room:keys.room,access:keys.access,requestId:crypto.randomUUID(),source,priority,phase,step,open}),signal:AbortSignal.timeout(25000)});
 const result=await response.json();if(!response.ok||result.mode!=='ai')throw Error(result.error||'YZ yanıtı doğrulanamadı.');return result;
}
async function analyzeCase(record,actor){
 if(busy)return;busy=true;notice='YZ ajanı öneri hazırlıyor…';noticeError=false;signature=null;render();
 try{const data=bridge().snapshot(),result=await aiRequest(record.source,record.priority,'intake',0,data.tasks.filter(t=>t.assignee===record.owners[0]&&taskStage(t)!=='closed').length);
  if(bridge().snapshot().me!==actor)throw Error('Rol değişti; öneri kaydedilmedi.');
  run(d=>{const c=centerState(d).cases.find(x=>x.id===record.id);if(!c||!visibleCases(d,d.me).includes(c)||!manager(d))throw Error('Ajan kaydı yetkisi değişti.');c.analysis={text:result.text,model:result.model,mode:result.mode,at:Date.now(),by:d.me};},'YZ önerisi ortak demo kaydına işlendi.');
 }catch(e){notice=e.message;noticeError=true;}finally{busy=false;signature=null;render();}
}
async function analyzeTask(d,t){
 if(busy)return;busy=true;notice='YZ ajanı adımı hazırlanıyor…';noticeError=false;signature=null;render();
 const actor=d.me,version=t.lifecycle.version,source=centerState(d).cases.find(c=>caseTasks(d,c).some(x=>x.id===t.id))?.source||t.workflowMeta?.run?.plan||'branch';
 try{const result=await aiRequest(SOURCES[source]?source:'branch',['low','medium','high','urgent'].includes(t.priority)?t.priority:'medium','agent-step',t.workflowMeta?.step||0,d.tasks.filter(x=>x.assignee===actor&&taskStage(x)!=='closed').length);
  run(data=>{if(data.me!==actor||data.tasks.find(x=>x.id===t.id)?.lifecycle?.version!==version)throw Error('Görev veya rol değişti; öneri kaydedilmedi.');return agentDraft(data,actor,t.id,result);},'Ajan taslağı hazır; sorumlu incelemesinden sonra teslim edilebilir.');
 }catch(e){notice=e.message;noticeError=true;}finally{busy=false;signature=null;render();}
}
function summary(d,tasks){
 const p=section('Operasyon özeti'),open=tasks.filter(t=>taskStage(t)!=='closed'),alerts=open.filter(t=>overdue(t)||((stageDeadline(d,t)?.dueAt||Infinity)-Date.now()<86400000));
 const grid=el('div',null,'alt2-ops-kpis');
 for(const [name,value,target] of [['Açık işler',open.length,'open'],['Onay bekleyen',open.filter(t=>taskStage(t)==='review').length,'review'],['Süre riski',alerts.length,'alerts'],['Ajan kayıtları',visibleCases(d,d.me).length,'agents'],['Yönetim kararları',centerState(d).decisions.filter(c=>tasks.some(t=>t.id===c.taskId&&taskStage(t)!=='closed')).length,'decisions'],['Kapandı',tasks.length-open.length,'closed']]){
  const b=button('',()=>{if(['open','review','closed'].includes(target))summaryFilter=target;else tab=target;signature=null;render();});b.className='alt2-ops-kpi';b.append(el('small',name),el('strong',value));grid.append(b);
 }p.append(grid);
 if(manager(d))p.append(button('Süreleri ve periyodik işleri tara',()=>run(data=>scanCenter(data,data.me),r=>`${r.generated} dönem görevi, ${r.reminders} uyarı, ${r.escalations} süre olayı.`)));
 const selection=summaryFilter==='review'?open.filter(t=>taskStage(t)==='review'):summaryFilter==='closed'?tasks.filter(t=>taskStage(t)==='closed'):open;p.append(paragraph(summaryFilter==='review'?'Onay bekleyen işler':summaryFilter==='closed'?'Kapanan işler':'Öncelikli açık işler'),taskTable(d,[...selection].sort((a,b)=>Number(overdue(b))-Number(overdue(a))||(a.due||'9999').localeCompare(b.due||'9999'))));return p;
}
function agents(d,tasks){
 const p=section('Ajan kayıtları ve iş akışları');
 if(manager(d)){
  const sources=Object.entries(SOURCES).filter(([id,s])=>admin(d)||coord(d)||operatingContext(d,d.me).units.includes(s.unit));
  if(sources.length){const ref=input('reference','Örn. DEMO-001',80);ref.pattern='[a-zA-Z0-9_-]{3,80}';
   p.append(form([field('Kaynak',select('source',sources.map(([id,s])=>[id,s.label]))),field('Kaynak numarası',ref),field('Şube',select('branch',d.teams.filter(t=>t.kind==='branch').map(t=>[t.id,t.name]))),field('Öncelik',select('priority',[['medium','Normal'],['high','Yüksek'],['urgent','Acil'],['low','Düşük']]))],'Ajan kaydı oluştur ve ata',values=>{
    const actor=d.me,r=run(data=>intake(data,actor,Object.fromEntries(values)),x=>x.duplicate?'Bu kaynak zaten görevle ilişkilendirilmiş.':'Görev uygun birime yönlendirildi.');
    if(r&&!r.duplicate&&localStorage.getItem(session))void analyzeCase(r.record,actor);
   }));}
 }
 const cases=visibleCases(d,d.me);if(cases.length){
  const list=el('div',null,'alt2-ops-cases');
  for(const c of cases.slice().reverse().slice(0,40)){
   const box=el('article',null,'alt2-ops-case');box.append(el('b',SOURCES[c.source]?.label+' · '+c.reference),paragraph(caseStatus(d,c)+' · '+unit(d,c.unit)));
   const linked=caseTasks(d,c).filter(t=>tasks.some(v=>v.id===t.id));if(linked.length)box.append(taskTable(d,linked));
   if(c.analysis&&(admin(d)||coord(d)||manager(d)&&linked.length)){box.append(paragraph('YZ önerisi · '+c.analysis.model),el('p',c.analysis.text,'alt2-ops-ai'));}
   else if(manager(d)&&(admin(d)||coord(d)||linked.length))box.append(button('YZ ajanı analiz et',()=>analyzeCase(c,d.me)));
   list.append(box);
  }p.append(list);
 }else p.append(paragraph('Bu kapsamda ajan kaydı bulunmuyor.'));
 const owned=tasks.filter(t=>t.assignee===d.me&&taskStage(t)==='working'&&(t.workflowMeta?.managed?flowActions(d,t,d.me).includes('agentResult'):t.sourceType==='agent'));
 if(owned.length){p.append(title('İncelenecek ajan adımları'));for(const t of owned){const item=el('div',null,'alt2-ops-case');item.append(taskButton(t));if(t.operationAiDraft){item.append(paragraph(t.operationAiDraft.model),el('p',t.operationAiDraft.text,'alt2-ops-ai'),button('İnceledim, teslim et',()=>run(data=>deliverAgentDraft(data,d.me,t.id),'Ajan teslimi bağımsız onaya gönderildi.'),true));}else item.append(button('YZ taslağı oluştur',()=>analyzeTask(d,t)));p.append(item);}}
 if(manager(d))p.append(native('Modül iş akışları','agent-center'));return p;
}
function recurring(d,tasks){
 const p=section('Periyodik operasyonlar');
 if(manager(d)&&!coord(d)){
  const units=d.teams.filter(t=>admin(d)||operatingContext(d,d.me).units.includes(t.id));
  p.append(form([field('Birim',select('unit',units.map(t=>[t.id,t.name]))),field('Kontrol başlığı',input('title','Örn. Açılış kontrolü')),field('Periyot',select('frequency',[['daily','Günlük'],['weekly','Haftalık'],['monthly','Aylık']]))],'Periyodik planı oluştur',v=>run(data=>{createSchedule(data,d.me,Object.fromEntries(v));return scanCenter(data,d.me);},r=>'Plan kaydedildi; '+r.generated+' dönem görevi oluşturuldu.')));
 }
 const plans=centerState(d).schedules.filter(s=>admin(d)||s.by===d.me||s.owner===d.me||s.reviewer===d.me||manager(d)&&operatingContext(d,d.me).units.includes(s.unit));
 p.append(table(['Başlık','Birim','Periyot','Sorumlu','Durum'],plans.map(s=>[s.title,unit(d,s.unit),({daily:'Günlük',weekly:'Haftalık',monthly:'Aylık'})[s.frequency],label(d,s.owner)+(s.active?'':' (pasif plan)'),admin(d)||s.by===d.me?button(s.active?'Durdur':'Etkinleştir',()=>run(data=>{const p=centerState(data).schedules.find(x=>x.id===s.id);if(!p||!admin(data)&&p.by!==data.me)throw Error('Plan yetkisi yok.');p.active=!p.active;},'Plan güncellendi.')):s.active?'Etkin':'Durdu'])));
 p.append(taskTable(d,tasks.filter(t=>t.recurrenceKey)));return p;
}
function alerts(d,tasks){
 const p=section('Süre uyarıları');
 const rows=tasks.filter(t=>taskStage(t)!=='closed').map(t=>{let times=[dueTime(t),stageDeadline(d,t)?.dueAt].filter(Number.isFinite);return {task:t,deadline:times.length?Math.min(...times):null};}).filter(x=>x.deadline!==null&&x.deadline-Date.now()<=86400000).sort((a,b)=>a.deadline-b.deadline);
 p.append(table(['Görev','Süre','Sorumlu'],rows.map(x=>[taskButton(x.task),x.deadline<Date.now()?'Süre aşıldı':Math.max(1,Math.ceil((x.deadline-Date.now())/3600000))+' saat kaldı',label(d,taskStage(x.task)==='review'?x.task.reviewerId:x.task.assignee)])));
 if(manager(d))p.append(native('Koordinasyon kuyruğunu aç','coordination'));return p;
}
function perf(d){const p=section('Birim ve çalışan performansı');for(const [key,name] of [['unit','Birime göre'],['person','Çalışana göre']]){p.append(title(name));const rows=performance(d,d.me,key);p.append(table(['Kapsam','Açık','Kapandı','Geciken','Zamanında teslim','Düzeltme'],rows.map(r=>[r.label,r.open,r.closed,r.late,r.onTimeRate===null?'—':r.onTimeRate+'% ('+r.timed+')',r.correctionRate===null?'—':r.correctionRate+'% ('+r.delivered+')'])));}p.append(paragraph('Oranlar doğrulanmış teslim ve son tarih kayıtlarından hesaplanır. Parantez, ölçüme giren görev sayısıdır.'));return p;}
function decisions(d,tasks){const p=section('Yönetim kararı gerektiren işler');if(admin(d)||coord(d)){
 const open=tasks.filter(t=>taskStage(t)!=='closed');if(open.length)p.append(form([field('İş',select('task',open.map(t=>[t.id,t.key+' · '+t.title]))),field('Karar talebi',input('reason','Çözülemeyen konu ve gerekçe',500))],'Yönetime karar görevi aç',v=>run(data=>decision(data,d.me,v.get('task'),v.get('reason')),'Yönetim karar görevi oluşturuldu.')));
 }
 const rows=centerState(d).decisions.filter(c=>admin(d)||c.by===d.me||tasks.some(t=>t.id===c.taskId));p.append(table(['Talep','Karar görevi','Durum'],rows.map(c=>{const t=tasks.find(x=>x.id===c.taskId);return [label(d,c.by),t?taskButton(t):'Kısıtlı görev',t?STAGE_LABELS[taskStage(t)]:'Kısıtlı'];})));return p;}
function render(){
 const d=bridge()?.snapshot(),main=app?.querySelector('#main-content');if(!d?.me||!main)return;
 const route=main.dataset.keep?.split(':')[1],raw=localStorage.getItem(storage);
 if(route==='home'){const home=main.querySelector('.alt2-home-dashboard');if(home&&!home.querySelector('.alt2-ops-entry')){const link=native('Akıllı Operasyon Merkezi','overview');link.classList.add('alt2-ops-entry');home.prepend(link);}return;}
 if(route!=='overview')return;
 const host=main.querySelector('.page')||main;if(!host)return;
 if(actorId!==d.me){actorId=d.me;tab='summary';summaryFilter='open';notice='';noticeError=false;}
 const sig=raw+':'+tab+':'+notice+':'+busy;
 if(root?.isConnected&&signature===sig&&host.contains(root))return;
 const tasks=visibleTasks(d,d.me),next=el('section',null,'alt2-operations-center');next.dataset.actor=d.me;next.dataset.role=role(d);next.setAttribute('translate','no');
 const header=el('header',null,'alt2-ops-header');header.append(el('h1','Akıllı Operasyon Merkezi'),paragraph('Görev, ajan ve yönetim takibi · '+label(d,d.me)));next.append(header);
 const tabs=el('nav',null,'alt2-ops-tabs');for(const [id,text] of [['summary','Özet'],['agents','Ajanlar ve işler'],['recurring','Periyodik'],['alerts','Uyarılar'],['performance','Performans'],['decisions','Yönetim kararları']]){const b=button(text,()=>{tab=id;signature=null;render();});b.dataset.tab=id;b.setAttribute('aria-pressed',String(tab===id));tabs.append(b);}next.append(tabs);
 if(notice){const n=el('p',notice,noticeError?'alt2-ops-message error':'alt2-ops-message');n.setAttribute('role','status');next.append(n);}
 next.append(({summary,agents,recurring,alerts,performance:perf,decisions}[tab]||summary)(d,tasks));
 host.classList.add('alt2-ops-host');if(root?.isConnected&&host.contains(root))root.replaceWith(next);else host.prepend(next);root=next;signature=sig;
}
function automaticScan(){const d=bridge()?.snapshot();if(!d?.me||!manager(d)||!navigator.onLine||document.querySelector('.drawer,.modal'))return;try{const now=Date.now(),result=scanCenter(structuredClone(d),d.me,now);if(result.generated||result.reminders||result.escalations)bridge().mutate(data=>scanCenter(data,data.me,now));}catch{}}
if(app){new MutationObserver(render).observe(app,{childList:true,subtree:true});setInterval(automaticScan,60000);render();setTimeout(automaticScan,1500);}
