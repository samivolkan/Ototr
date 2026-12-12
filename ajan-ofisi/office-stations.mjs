import {socialQueuePanel} from './social-queue-model.mjs';
import {reviewQueueCounts} from './review-queue-model.mjs?v=review-approver-1';
import {reviewQueuePanel} from './review-queue-view.mjs';
import {renderPerformance} from './kpi-performance-view.mjs';
import {officeStations,overallProgress,percentage,stageOrder} from './office-stations-model.mjs?v=legal-desk-visual-1';
import {createOperationSource} from './office-operation-source.mjs';
import {taskProgress,taskStatus,taskTimes,duration,elapsed} from './branch-operations-model.mjs';
import {readOperationalSource} from './operations-api.mjs';
import {validateSource} from './operations-model.mjs';
import {read as readSeo} from './seo-workspace-store.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scene=document.querySelector('#scene'),host=document.querySelector('.office-command');
const legalDeskImage=document.createElement('img');
legalDeskImage.className='office-legal-desk-image';
legalDeskImage.src='assets/office-legal-desk.webp';
legalDeskImage.alt='';
legalDeskImage.setAttribute('aria-hidden','true');
legalDeskImage.width=420;
legalDeskImage.height=268;
scene.append(legalDeskImage);
const stations=document.createElement('div');stations.className='office-stations';stations.setAttribute('aria-label','Birim istasyonları');
stations.innerHTML=officeStations.map(s=>`<button class="office-station" data-office-station="${s.id}" style="left:${s.point[0]}%;top:${s.point[1]}%" aria-pressed="false" aria-controls="stationPanel"><span>${esc(s.name)}</span><small>${esc(s.row)}</small></button>`).join('');scene.append(stations);
// Decorative floor lighting; it does not represent an agent or task status.
const orbit=document.createElementNS('http://www.w3.org/2000/svg','svg');
orbit.classList.add('coordinator-floor-orbit');orbit.setAttribute('viewBox','0 0 100 100');orbit.setAttribute('preserveAspectRatio','none');orbit.setAttribute('aria-hidden','true');
orbit.innerHTML='<defs><clipPath id="coordinatorFloorVisible"><rect x="35" y="49.5" width="30" height="12"/></clipPath></defs><g clip-path="url(#coordinatorFloorVisible)"><ellipse class="floor-orbit-glow" cx="50.2" cy="50.3" rx="13.8" ry="9.7" pathLength="100"/><ellipse class="floor-orbit-light" cx="50.2" cy="50.3" rx="13.8" ry="9.7" pathLength="100"/></g>';
scene.append(orbit);
// Embed the original Radar itself: no copied, invented or relayed business data.
const radar=document.createElement('div');radar.className='office-wall-radar';
radar.innerHTML='<div class="radar-mini-viewport"><iframe title="OTOTR Radar — hareketli Türkiye haritası" src="https://samivolkan.github.io/Ototr/radar/index.html#mp" loading="eager" tabindex="-1" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" referrerpolicy="strict-origin-when-cross-origin"></iframe></div><span class="radar-notification" hidden></span><a class="radar-open" href="https://samivolkan.github.io/Ototr/index.html#radar" target="_blank" rel="noopener noreferrer" aria-label="Radar ekranını büyüt veya ERP oturumu aç"></a>';
scene.append(radar);
const wallBrand=document.createElement('div');wallBrand.className='office-wall-brand';wallBrand.innerHTML='<div class="wall-metal-logo"><img class="wall-logo-light" src="assets/ototr-wall-wordmark-light.svg" alt="OTOTR"><img class="wall-logo-dark" src="assets/ototr-wall-wordmark-dark.svg" alt="" aria-hidden="true"></div><div class="wall-metal-motto" aria-label="Tarafsız Rapor, Gerçek Güvence"><span>&quot;Tarafsız Rapor,</span><strong>Gerçek Güvence&quot;</strong></div>';scene.append(wallBrand);
// The auth gate initially hides the map, so native fragment scrolling may run too early.
// Align only after the original same-origin page unlocks; never read or transfer credentials.
const radarFrame=radar.querySelector('iframe');let radarAlignTimer,radarLabelObserver;
radarFrame.addEventListener('load',()=>{clearInterval(radarAlignTimer);radarLabelObserver?.disconnect();radar.querySelector('.radar-notification').hidden=true;let attempts=0;radarAlignTimer=setInterval(()=>{try{const doc=radarFrame.contentDocument,map=doc?.querySelector('#mp');if(map&&map.getBoundingClientRect().height>0&&!doc.documentElement.classList.contains('ototr-access-locked')){doc.documentElement.classList.add('office-map-mode');
const style=doc.createElement('style');style.id='office-map-only';style.textContent=`
html.office-map-mode,html.office-map-mode body{margin:0!important;padding:0!important;width:100%!important;height:390px!important;overflow:hidden!important;min-height:0!important}
.office-map-mode .w{width:100%!important;max-width:none!important;margin:0!important;height:390px!important}
.office-map-mode body> :not(.w):not(script):not(style),.office-map-mode .w> :not(.radar-main),.office-map-mode .radar-header,.office-map-mode .radar-side,.office-map-mode .radar-alerts{display:none!important}
.office-map-mode .radar-main{display:block!important;margin:0!important;height:390px!important}
.office-map-mode .radar-map-column{width:100%!important;height:390px!important}
.office-map-mode .radar-map-column> :not(#mapw),.office-map-mode #mapw> :not(#mp){display:none!important}
.office-map-mode #mapw{margin:0!important;padding:0!important;border:0!important;border-radius:0!important;height:390px!important}
.office-map-mode #mp{width:100%!important;max-width:none!important;margin:0!important;height:390px!important}
.office-map-mode #map{display:block!important;width:100%!important;height:390px!important;overflow:hidden!important}
.office-map-mode #pv path{stroke:#b7dcff!important;stroke-width:1.7!important;stroke-linejoin:round}
.office-map-mode #pv{filter:drop-shadow(0 0 3px #a0d4ff88)}
.office-map-mode #labs{visibility:hidden}
.office-map-mode body:not(.google-live)::after{content:'DEMO';position:fixed;right:8px;bottom:5px;color:#ffcf77;background:#07112eaa;padding:2px 5px;font:700 13px system-ui;z-index:999}
`;if(!doc.getElementById(style.id))doc.head.append(style);radarFrame.contentWindow.scrollTo(0,0);
doc.querySelector('#seg button[data-m="eks"]')?.click();
const labels=doc.querySelector('#labs'),notice=radar.querySelector('.radar-notification');
if(labels){const syncNotice=()=>{const latest=[...labels.querySelectorAll('.lab:not(.out)')].at(-1);const text=latest?.textContent?.trim()||'';notice.textContent=/ekspertiz/i.test(text)&&!/(?:₺|\bTL\b)/i.test(text)?text:'';notice.hidden=!notice.textContent;};radarLabelObserver=new MutationObserver(syncNotice);radarLabelObserver.observe(labels,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['class']});syncNotice();}
clearInterval(radarAlignTimer);}}catch{clearInterval(radarAlignTimer);}if(++attempts>=60)clearInterval(radarAlignTimer);},250);});
const radarViewport=radar.querySelector('.radar-mini-viewport');
new ResizeObserver(()=>{radarViewport.style.setProperty('--radar-mini-x',String(radarViewport.clientWidth/900));radarViewport.style.setProperty('--radar-mini-y',String(radarViewport.clientHeight/390));}).observe(radarViewport);
const panel=document.createElement('aside');panel.id='stationPanel';panel.className='office-operation-panel office-station-panel';panel.setAttribute('aria-label','Seçili birimin işleri');host.append(panel);
const guide=document.createElement('nav');guide.className='station-directory';guide.setAttribute('aria-label','Birimlere hızlı erişim');guide.innerHTML=['Merkez birimleri','Koordinasyon','Günlük icra'].map(row=>`<div aria-label="${row}">${officeStations.filter(s=>s.row===row).map(s=>`<button data-office-station="${s.id}" aria-pressed="false">${esc(s.name)}</button>`).join('')}</div>`).join('');host.querySelector('.office-command-visual').append(guide);
let selected='COO',open=true,cases=[],plate=null,stage=null,operationNote='ERP operasyon kaynağı henüz bağlanmadı.',observedAt=null;
let socialSnapshot={known:false,rows:[]};
let reviewSnapshot={known:false,rows:[],checked:0};
let reviewTasksAvailable=false;
let handoffs=[],reporterRows=[],reporterAt=0,performanceReports=[],performanceAt=0;const cache=new Map();
const operation=createOperationSource(d=>{cases=d.cases;observedAt=d.observedAt;operationNote=d.message;if(!cases.some(c=>c.id===plate)){plate=cases[0]?.id||null;stage=null;}if(open&&selected==='OPS')render();});
const progressBar=(pct,title)=>pct===null?'<p class="progress-missing">İlerleme verisi yok</p>':`<progress aria-label="${esc(title)}" value="${pct}" max="100">%${pct}</progress>`;
const salesDemoViews={SALE:'portfoy',COO:'koordinator',GUARD:'raportor',PERF:'performans'};
const safeLinks=station=>`<footer class="station-links">${salesDemoViews[station.id]?'<a href="../saha-satis/ajan-demo/?v=1.1.0#'+salesDemoViews[station.id]+'">Saha Satış Ajanı · sentetik demo →</a>':''}<a href="${station.href}">Mevcut detay ekranını aç →</a><a href="records.html${station.id==='GUARD'?'?agent=RAP-01':station.id==='COO'?'?agent=COO-01':''}">Kayıtlar ve görev tanımları →</a></footer>`;
function highlight(id){document.querySelectorAll('[data-office-station]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.officeStation===id)));}
function select(id){if(!officeStations.some(s=>s.id===id))return;selected=id;stage=null;highlight(id);if(id==='REV'){open=false;panel.hidden=true;window.dispatchEvent(new CustomEvent('office-open-review',{detail:{}}));return;}open=true;document.dispatchEvent(new CustomEvent('office-panel-open',{detail:'stations'}));host.querySelectorAll('.office-operation-panel').forEach(p=>p.hidden=p!==panel);render();refresh();}
function legalDesk(){
 const entries=handoffs.filter(row=>row.to==='LEGAL');
 const referrals=entries.filter(row=>!row.id.startsWith('review-hold:'));
 const pending=entries.filter(row=>row.publicationHold===true).length;
 const missing=referrals.filter(row=>row.documents?.missing.length>0).length;
 const unknown=referrals.filter(row=>!row.documents?.known).length;
 if(!reviewTasksAvailable)return '<p role="status">Canlı Hukuk kuyruğu doğrulanamadı.</p>';
 return `<section class="station-jobs" aria-label="Canlı Hukuk kuyruğu"><small>HUK-01 · Salt okunur takip</small><h3>Hukuk sevkleri · ${referrals.length}</h3>
 <p>${pending} yayın bekletmesi · ${missing} dosyada eksik belge · ${unknown} dosyada belge durumu kayıtlı değil</p>
 ${entries.length?entries.map(row=>`<article>
 <button data-legal-handoff="${esc(row.id)}"><strong>${esc(row.title)}</strong><span>${esc(row.recordId)}</span></button>
 <p>${row.publicationHold===null?'Bağlı yanıt kaydı bulunamadı. Yayın bekletmesi doğrulanamadı.':row.publicationHold?'Yayın bekletmesi aktif.':row.fileHold?'Hukuk dosyası kilitli görünüyor. Yanıt kaydındaki yayın bekletmesi açık değil.':'Yanıt kaydında aktif yayın bekletmesi yok.'}</p>
 ${row.documents?.missing.length?`<ul>${row.documents.missing.map(doc=>`<li>Eksik belge · ${esc(doc)}</li>`).join('')}</ul>`:`<p>${row.documents?.known?'Belge durumu tamam olarak kaydedilmiş.':'Belge durumu kaynakta kayıtlı değil.'}</p>`}
 </article>`).join(''):'<p>Açık hukuk sevki bulunmuyor.</p>'}
 <small>Belge durumunu yetkili kişi ERP görev notuna “Eksik belge: …” veya “Belge durumu: tamam” olarak işler.</small></section>`;
}
function transfers(id){const rows=handoffs.filter(r=>r.from===id||r.to===id);return `<section class="station-jobs"><h3>İş devri ve bekleyenler</h3>${rows.length?rows.map(r=>`<button data-station-route="${esc(r.from+'>'+r.to)}"><strong>${esc(r.title)}</strong><span>${esc(r.state)}</span><small>${esc(r.waiting)}</small></button>`).join(''):'<p>Doğrulanmış tekil devir kaydı yok. Bu, birimin işi olmadığı anlamına gelmez.</p>'}</section>`;}
function metricRows(id){const s=cache.get(id);if(!s)return '<p class="station-empty">Kaynak kontrol ediliyor…</p>';if(s.error||Date.now()-s.at>90000)return `<p class="station-empty">${esc(s.error||'Veri eski; yeniden doğrulama bekleniyor.')}</p>`;const d=s.value;let rows=[];
 if(id==='franchise')rows=[['Açık dosyalar',d.case_count],['Kurul onayı',d.approvals],['Finans devir sırası',d.finance_pending],['Devir hatası',d.finance_failed]];
 if(id==='task2')rows=[['Açık görev',d.open],['İşlemde',d.in_progress],['Kabul bekliyor',d.acceptance_pending],['İnceleme bekliyor',d.review_pending],['Süresi geçmiş',d.past_due],['Sorumlusu eksik',d.owner_missing]];
 if(id==='sales')rows=[['Açık saha görevi',d.openTasks],['Süresi geçmiş',d.overdueTasks],['Görünür hedef kaydı',d.visibleGoalRecords],['Performans hedef kaydı',d.visiblePerformanceTargetRecords]];
 return `<p class="station-source">Yetkili ERP kapsamı · ${new Date(s.at).toLocaleTimeString('tr-TR')}</p><dl class="station-metrics">${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
}
function expertise(){const car=cases.find(c=>c.id===plate),total=overallProgress(car);const taskLabel={intake:'Sekreterya · Kısa İş Emri',body:'Kaporta',mechanical:'Motor ve Mekanik',presentation:'Sunum',delivery:'Rapor Teslimi'};
 return `<section class="report-overall"><h3>Tüm Rapor</h3><strong>${total===null?'—':'%'+total}</strong>${progressBar(total,'Tüm Rapor')}<small>${total===null?'ERP hesaplaması bekleniyor':'ERP’nin mevcut rapor hesaplaması'}</small></section>${car?`<details class="operation-connection"><summary>ERP kaynağı bağlı · salt okunur</summary><p>${esc(operationNote)}</p><button data-operation-connect>Kaynak sekmesini aç</button></details>`:`<p class="station-source">${esc(operationNote)}</p><button data-operation-connect>ERP kaynağını bağla · salt okunur</button>`}${car?`<label class="ops-picker">Araç / plaka<select id="stationPlate">${cases.map(c=>`<option value="${esc(c.id)}" ${c.id===plate?'selected':''}>${esc(c.plate)}</option>`).join('')}</select></label><p>Toplam ekspertiz süresi <b>${duration(elapsed(car))}</b></p>`:'<p class="station-empty">Doğrulanmış araç kaydı yok. Tasarım örneğindeki yüzdeler kullanılmaz.</p>'}<div class="station-stages">${stageOrder.map(key=>{const t=car?.tasks.find(t=>t.station===key);const pct=t?percentage(taskProgress(t).pct):null,times=taskTimes(t);return `<article class="station-stage ${key===stage?'selected':''}"><button data-stage="${key}" aria-expanded="${stage===key}"><span><strong>${taskLabel[key]}</strong><small>${esc(t?.owner||'Sorumlu verisi yok')}</small></span><b>${pct===null?'—':'%'+pct}</b></button>${['body','mechanical'].includes(key)?'<span class="parallel-stage">Paralel teknik aşama</span>':''}${progressBar(pct,taskLabel[key])}<p>${t?esc(taskStatus(t)):'Durum verisi yok'}${t?.waitReason?' · '+esc(t.waitReason):''}</p>${stage===key?`<div class="stage-detail"><p>İşlem: ${duration(times.active)} · Bekleme: ${duration(times.waiting)}</p><p>Aktif test: ${esc(t?.items?.find(i=>i.id===t.currentItemId)?.label||'Kaynakta belirtilmemiş')}</p>${Array.isArray(t?.items)?`<p>${taskProgress(t).done} / ${taskProgress(t).total} zorunlu madde</p><ul>${t.items.map(i=>`<li>${i.done?'Tamamlandı':'Bekliyor'} · ${esc(i.label)}</li>`).join('')}</ul>`:'<p>Kontrol maddesi kaydı yok.</p>'}</div>`:''}</article>`;}).join('')}</div><p class="station-note">Kaporta ve Motor Mekanik paralel ilerler. Baskı, sunum ve teslim kapıları ERP’nin mevcut kurallarına bağlıdır. Bulgular, puan ve hasar kaydı bu panelden değiştirilemez.</p>`;
}
function seoTasks(){try{const d=readSeo();return `<p class="station-source">Bu tarayıcıdaki yerel görev kayıtları · canlı ajan çalışması değildir</p>${d.tasks.length?d.tasks.slice(-8).map(t=>`<article class="station-task"><strong>${esc(t.title||t.task||'SEO görevi')}</strong><p>${esc(t.status||'Durum yok')}</p><small>${esc(t.agentId||t.owner||'Sorumlu kaydı belirtilmemiş')}</small></article>`).join(''):'<p>Bu tarayıcıda kayıtlı SEO görevi yok.</p>'}<a href="social-review.html">SEO-03 · Sosyal medya içerikleri ve kalıcı onaylar →</a><br><a href="seo-workspace.html?view=new">SEO / Web görevi ver →</a><br><a href="../seo-visibility/index.html?view=live">SEO ölçümlerini aç →</a><br><a href="../web-platform/">Web sitesi yönetimi →</a>`;}catch{return '<p>Yerel görev kaynağı okunamadı.</p>';}}
function render(){if(!open)return;const s=officeStations.find(x=>x.id===selected);panel.innerHTML=`<header><div><small>${esc(s.row.toLocaleUpperCase('tr-TR'))}</small><h2>${esc(s.name)}</h2></div>${s.source||["OPS","COO","GUARD","SEO","PERF","LEGAL"].includes(selected)?'<button data-station-refresh aria-label="Birim verisini yenile">Yenile</button>':''}</header>${selected==='OPS'?expertise()+transfers('OPS'):`<p class="station-role">${esc(s.role)}</p>${s.source?metricRows(s.source):''}${selected==='SEO'?seoTasks():''}${selected==='GUARD'?`<p class="station-source">${Date.now()-reporterAt<90000?'Raportör kaynağı doğrulandı':'Rapor kaynağı doğrulanmadı'}</p><p>Günlük / haftalık / aylık rapor → Koordinatör incelemesi → yönetim sunumu. KPI bulguları rapora kaynak olarak eklenir.</p>`:''}${selected==='COO'?'<p class="station-note">Koordinatör izler ve yetkisi kapsamındaki onayları değerlendirir. Yerleşim, ekip hiyerarşisini değiştirmez.</p>'+handoffList():selected==='LEGAL'?legalDesk():transfers(selected)}${selected==='PERF'?performance():''}${s.gap?`<p class="station-note">${esc(s.gap)}</p>`:''}${!s.source&&!['SEO','GUARD','COO','PERF','LEGAL'].includes(selected)?'<p class="progress-missing">İlerleme verisi yok</p>':''}`}<details class="station-roles"><summary>Görev tanımı ve mevcut uzmanlar</summary><p>${esc(s.role)}</p>${(window.OFFICE_DATA?.departments.find(d=>d.id===selected)?.agents||[]).map(a=>`<p><b>${esc(a.id)} · ${esc(a.name)}</b><br>${esc(a.scope)}</p>`).join('')}<p>Görsel istasyon, yeni yetki veya otomatik çalışan ajan oluşturmaz.</p></details>${safeLinks(s)}`;}
function handoffList(){const others=handoffs.filter(r=>r.to==='COO'&&r.source!=='reviews');return socialQueuePanel(socialSnapshot)+reviewQueuePanel(reviewSnapshot)+(others.length?`<section class="station-jobs"><h3>Diğer iş devirleri</h3>${others.map(r=>`<button data-station-route="${esc(r.from+'>'+r.to)}"><strong>${esc(r.title)}</strong><span>${esc(r.state)}</span><small>${esc(r.waiting)}</small></button>`).join('')}</section>`:'')+'<details><summary>İş devri izleri</summary><p>İnsan incelemesine devredilen kayıtları açın. Otomatik süreçteki yorumlar yukarıdaki takip listesinde görünür.</p><button data-all-handoffs>İş devirlerini aç →</button></details>';}

async function refresh(force=false){const s=officeStations.find(s=>s.id===selected);if(selected==='OPS'){operation.request();return;}if(!s.source){if(force&&['COO','LEGAL'].includes(selected))window.dispatchEvent(new Event('office-refresh-handoffs'));if(force&&['GUARD','PERF'].includes(selected))window.dispatchEvent(new Event('office-reporter-changed'));if(open)render();return;}if(force&&selected==='PERF')window.dispatchEvent(new Event('office-reporter-changed'));const key=s.source,old=cache.get(key);if(old?.busy||!force&&old?.at&&Date.now()-old.at<30000)return;cache.set(key,{...old,busy:true});try{const d=await readOperationalSource(key);if(!validateSource(key,d))throw Error('Kaynak alanları doğrulanamadı.');cache.set(key,{value:d,at:Date.now()});}catch(e){cache.set(key,{error:e.message,at:Date.now()});}if(open)render();}
document.addEventListener('click',e=>{const b=e.target.closest('[data-office-station]');if(b)select(b.dataset.officeStation);const t=e.target.closest('[data-stage]');if(t){stage=stage===t.dataset.stage?null:t.dataset.stage;render();}if(e.target.closest('[data-operation-connect]'))operation.connect();if(e.target.closest('[data-station-refresh]'))refresh(true);if(e.target.closest('[data-all-handoffs]'))document.querySelector('.handoff-toggle').click();const review=e.target.closest('[data-coordinator-review]');if(review)window.dispatchEvent(new CustomEvent('office-open-review',{detail:{id:review.dataset.coordinatorReview}}));const legal=e.target.closest('[data-legal-handoff]');if(legal)window.dispatchEvent(new CustomEvent('office-open-handoff',{detail:{route:'REV>LEGAL',id:legal.dataset.legalHandoff}}));const route=e.target.closest('[data-station-route]');if(route)window.dispatchEvent(new CustomEvent('office-open-handoff',{detail:{route:route.dataset.stationRoute}}));});
panel.addEventListener('change',e=>{if(e.target.id==='stationPlate'){plate=e.target.value;stage=null;render();}});
document.addEventListener('office-panel-open',e=>{if(e.detail!=='stations'){open=false;panel.hidden=true;if(e.detail==='reviews'){selected='REV';highlight('REV');}}});
document.addEventListener('office-panel-default',()=>select('COO'));
window.addEventListener('office-handoffs-updated',e=>{handoffs=e.detail.rows;reviewTasksAvailable=e.detail.sourceStatus?.reviewTasks==='verified';for(const b of stations.querySelectorAll('[data-office-station]')){
 // A transfer belongs to its current receiving desk, not to both endpoints.
 const jobs=[...new Map(handoffs.filter(r=>r.to===b.dataset.officeStation).map(r=>[r.id,r])).values()];
 b.classList.toggle('has-handoff',jobs.length>0);b.querySelector('.station-work')?.remove();b.querySelector('.station-count')?.remove();
 if(jobs.length){const badge=document.createElement('span');badge.className='station-count';badge.textContent=String(jobs.length);badge.setAttribute('aria-label',jobs.length+' bekleyen iş');b.append(badge);
 const status=document.createElement('small');status.className='station-work';const stages=[...new Set(jobs.map(r=>r.state).filter(Boolean))];status.textContent=stages.length===1?stages[0]:'İnceleme ve işlem bekleniyor';b.append(status);}
 }if(open)render();});
window.addEventListener('office-reporter-status',e=>{reporterAt=e.detail.error?0:e.detail.checked;reporterRows=e.detail.rows||[];if(open&&selected==='GUARD')render();});
setInterval(()=>{if(document.hidden)return;if(open)refresh();},30000);
select('COO');

window.addEventListener('office-reporter-data',e=>{performanceReports=e.detail.reports||[];performanceAt=e.detail.error?0:e.detail.checked;if(open&&selected==='PERF')render();});

function performance(){return renderPerformance(performanceReports,Date.now()-performanceAt<90000);}

// Theme preference is local to this browser; first visit starts in light mode.
const themeControl=document.createElement('div');themeControl.className='office-theme-switch';themeControl.setAttribute('role','group');themeControl.setAttribute('aria-label','Ofis teması');
themeControl.innerHTML='<button type="button" data-office-theme="light">☀ Aydınlık</button><button type="button" data-office-theme="dark">☾ Karanlık</button>';
document.querySelector('.topbar').append(themeControl);
function setOfficeTheme(value){const theme=value==='dark'?'dark':'light';document.body.dataset.officeTheme=theme;const image=document.querySelector('.architecture');const source=`assets/office-command-floor-${theme}-aligned.webp`;if(image.getAttribute('src')!==source)image.src=source;for(const button of themeControl.querySelectorAll('button'))button.setAttribute('aria-pressed',String(button.dataset.officeTheme===theme));}
setOfficeTheme(document.body.dataset.officeTheme);
let themeTransition=null,themeRequest=0;
async function changeOfficeTheme(theme){
 const request=++themeRequest;
 themeTransition?.skipTransition();
 if(theme===document.body.dataset.officeTheme)return;
 // Decode the destination before taking snapshots to avoid a blank office frame.
 const background=new Image();background.src=theme==='light'?'assets/office-command-floor-light-aligned.webp':'assets/office-command-floor-dark-aligned.webp';
 try{await background.decode();}catch{}
 if(request!==themeRequest)return;
 const apply=()=>{setOfficeTheme(theme);try{localStorage.setItem('ototr.office.theme',theme);}catch{}};
 if(!document.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches){apply();return;}
 document.documentElement.dataset.themeSweep=theme;
 const transition=document.startViewTransition(apply);themeTransition=transition;
 try{await transition.finished;}catch{}finally{if(themeTransition===transition){themeTransition=null;delete document.documentElement.dataset.themeSweep;}}
}
themeControl.addEventListener('click',event=>{const button=event.target.closest('[data-office-theme]');if(button)void changeOfficeTheme(button.dataset.officeTheme);});
// Keep the complete office and department dock in the first desktop viewport.
const officeTopbar=document.querySelector('.topbar');
function sizeOfficeViewport(){document.documentElement.style.setProperty('--office-header-height',`${Math.ceil(officeTopbar.getBoundingClientRect().height)}px`);}
new ResizeObserver(sizeOfficeViewport).observe(officeTopbar);
window.addEventListener('resize',sizeOfficeViewport);sizeOfficeViewport();

window.addEventListener('office-review-queue-updated',e=>{reviewSnapshot=e.detail;
 const desk=stations.querySelector('[data-office-station="COO"]');
 const count=reviewSnapshot.known ? reviewQueueCounts(reviewSnapshot.rows).approval : 0;
 desk.querySelector('.station-review-count')?.remove();
 if(count){
   const badge=document.createElement('small');
   badge.className='station-review-count';
   badge.textContent=count+' yorum onay bekliyor';
   desk.append(badge);
 }
 if(open&&selected==='COO')render();});

window.addEventListener('office-social-queue-updated',e=>{socialSnapshot=e.detail;const desk=stations.querySelector('[data-office-station="COO"]');if(desk){desk.querySelector('.station-social-count')?.remove();const badge=document.createElement('small');badge.className='station-social-count';badge.style.cssText='display:block;background:#fff1e6;color:#7c2d12;border-radius:6px;padding:4px;font-size:12px';badge.textContent=socialSnapshot.known?'SEO-03 · '+socialSnapshot.rows.length+' bekleyen içerik':'SEO-03 · bağlantı doğrulanamadı';desk.append(badge);}if(open&&selected==='COO')render();});
