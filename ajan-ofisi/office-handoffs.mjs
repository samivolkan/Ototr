import {openHandoffAssignment} from './office-handoff-assignment.mjs?v=erp-assignment-1';
import { reviewOperations, reviewTime, reviewWorkLink } from './review-operations.mjs';
import {updateReviewActivity} from './review-activity.mjs?v=review-operations-1';
import {desks,reviewHandoffs,reviewTeamHandoffs,financeHandoffs,reviewHandoffHistory,activeHandoffs,liveHandoffSources,routes,routePath} from './office-handoff-model.mjs?v=legal-document-requests-2';
import {franchiseOfficeRequest} from './franchise-desk-model.mjs';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scene=document.querySelector('#scene'),host=document.querySelector('.office-command');document.body.classList.add('unified-handoffs');
let receiptFilter = 'all';
let operationCases = new Map();
let queueEntries = new Map();
let sources={},busy=false,opened=false,selection=null,route=null,lastPaint=null;
const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('office-handoff-network');svg.setAttribute('viewBox','0 0 100 100');svg.setAttribute('preserveAspectRatio','none');svg.setAttribute('aria-label','Doğrulanmış iş devirleri');scene.append(svg);
const labels=document.createElement('div');labels.className='office-handoff-labels';scene.append(labels);
const panel=document.createElement('aside');panel.className='office-operation-panel office-handoff-panel';panel.hidden=true;panel.setAttribute('aria-label','Ekipler arası iş devirleri');host.append(panel);
const button=document.createElement('button');button.className='handoff-toggle';button.textContent='İş devirleri';document.querySelector('.office-controls').append(button);
const sourceNames={reporter:'Raportör → Koordinatör raporları',reviews:'Yorum inceleme kuyruğu',franchise:'Franchise → Finans teknik devirleri',reviewTasks:'Yorumlardan açılan ekip görevleri'};
const reviewBranch = 'branch-google-nilufer';
let canAcknowledge = false, receiving = false, receiptMessage = '';

async function reviewRequest(body) {
  const auth = await window.OTOTRGetERPAuthSession?.();
  if (!auth?.access_token) throw Error('ERP oturumu gerekli.');
  return fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth', {
    method: 'POST',
    headers: { Authorization: `Bearer ${auth.access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...body, branch_id: reviewBranch }),
    signal: AbortSignal.timeout(15000),
  });
}

async function readReviews(){let offset=0,rows=[];do{const r=await reviewRequest({action:'workflow_list',offset});if(!r.ok)throw Error('Yorum devirleri okunamadı.');const d=await r.json();if(!Array.isArray(d.items)||rows.length+d.items.length>10000||d.next_offset!=null&&(!Number.isSafeInteger(d.next_offset)||d.next_offset<=offset))throw Error('Liste doğrulanamadı.');canAcknowledge=d.can_acknowledge===true;rows.push(...d.items);offset=d.next_offset;}while(offset!=null);updateReviewActivity(rows);
 try {
   const data = await reviewOperations();
   operationCases = new Map(data.cases.map(entry => [entry.work_item_id, entry]));
   queueEntries = new Map((data.queue_entries || []).map(entry => [entry.work_item_id, entry]));
 } catch {
   operationCases = new Map();
   queueEntries = new Map();
 }
 return [...reviewHandoffs(rows),...reviewTeamHandoffs(rows)];}
async function refresh(){if(busy||document.hidden)return;busy=true;await Promise.allSettled(Object.entries({reviews:readReviews,franchise:async()=>financeHandoffs(await franchiseOfficeRequest('franchise_office_summary'))}).filter(([id])=>liveHandoffSources[id]===true).map(async([id,read])=>{try{sources[id]={status:'verified',checked:Date.now(),rows:await read()};sources[id].checked=Date.now();}catch(e){if(id==='reviews')updateReviewActivity([],false);sources[id]={status:'unavailable',rows:[],error:e.message};}}));busy=false;paint();}
function paint(){const rows=activeHandoffs(sources),groups=routes(rows);const stamp=JSON.stringify([rows,Object.entries(sources).map(([id,s])=>[id,s.status,s.error,s.checked])]);if(stamp===lastPaint)return;lastPaint=stamp;window.dispatchEvent(new CustomEvent('office-handoffs-updated',{detail:{rows,sourceStatus:Object.fromEntries(Object.entries(liveHandoffSources).filter(([,enabled])=>enabled).map(([id])=>[id,sources[id==='reviewTasks'?'reviews':id]?.status==='verified'&&Date.now()-sources[id==='reviewTasks'?'reviews':id].checked<=90000?'verified':'unavailable']))}}));button.textContent=`İş devirleri · ${rows.length} doğrulanmış kayıt`;
 svg.innerHTML='<defs><marker id="officeTransferArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#ef302b"/></marker><marker id="officeCoordinatorArrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10Z" fill="#ef302b"/></marker></defs>'+groups.map(g=>`<path class="handoff-hit" data-handoff-route="${g.key}" d="${routePath(g.from,g.to)}"/><path class="handoff-signal${g.to==='COO'?' handoff-to-coordinator':''}" d="${routePath(g.from,g.to)}" marker-end="url(#${g.to==='COO'?'officeCoordinatorArrow':'officeTransferArrow'})" ${g.to==='COO'?'marker-mid="url(#officeCoordinatorArrow)"':''}/>${[0,1,2].map(i=>`<path class="handoff-moving-arrow" d="M -1.1 -.7 L .4 0 L -1.1 .7" fill="none" stroke="#ef302b" stroke-width=".4"><animateMotion dur="3s" begin="-${i}s" repeatCount="indefinite" rotate="auto" path="${routePath(g.from,g.to)}"/></path>`).join('')}`).join('');
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)svg.querySelectorAll('.handoff-moving-arrow').forEach(n=>n.remove());
 labels.replaceChildren(); // Counts and status appear once, at the receiving desk.

 if(opened)render();
}
function show(key=null,id=null){receiptFilter='all';route=key;const matching=activeHandoffs(sources).filter(r=>r.from+'>'+r.to===key);selection=matching.some(r=>r.id===id)?id:matching.length===1?matching[0].id:null;opened=true;document.dispatchEvent(new CustomEvent('office-panel-open',{detail:'handoffs'}));document.querySelector('.office-operation-panel:not(.office-review-panel):not(.office-handoff-panel)').hidden=true;panel.hidden=false;render();if(innerWidth<800)panel.scrollIntoView({block:'nearest',behavior:'smooth'});}
function receiveControl(item) {
  if (item.receipt) {
    const at = new Date(item.receipt.received_at).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' });
    return `<p>Koordinatör alındısı · v${item.version} · ${esc(at)}</p>`;
  }
  if (!item.canReceive) return '';
  return `<p>v${item.version} için koordinatör alındısı bekleniyor.</p>${canAcknowledge
    ? `<button type="button" data-handoff-receive ${receiving ? 'disabled' : ''}>Teslim aldım</button>` : ''}`;
}

async function receiveSelected() {
  const item = activeHandoffs(sources).find(row => row.id === selection);
  if (receiving || !canAcknowledge || !item?.canReceive || item.receipt) return;
  const focused = panel.querySelector('[data-handoff-receive]') === document.activeElement;
  receiving = true;
  receiptMessage = 'Alındı kaydediliyor…';
  render();
  try {
    const response = await reviewRequest({ action: 'acknowledge_review_handoff', item_id: item.recordId, expected_version: item.version });
    if (response.status === 409) {
      receiptMessage = 'Taslak değişti. Güncel sürümü inceleyin.';
    } else if (!response.ok) {
      receiptMessage = 'Alındı kaydedilemedi.';
    } else {
      const { receipt } = await response.json();
      if (receipt?.version !== item.version) throw Error('Alındı sürümü doğrulanamadı.');
      const source = sources.reviews;
      source.rows = source.rows.map(row => row.id === item.id && row.version === item.version ? { ...row, receipt } : row);
      receiptMessage = `v${item.version} alındısı kaydedildi.`;
    }
    await refresh();
  } catch {
    receiptMessage = 'Alındı doğrulanamadı. Listeyi yenileyip kaydı kontrol edin.';
  } finally {
    receiving = false;
    if (opened) {
      render();
      if (focused) panel.querySelector('[data-handoff-receipt-status]')?.focus();
    }
  }
}

const queueDate = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'medium', timeZone: 'Europe/Istanbul' });
function historyMarkup(item) {
 const now = Date.now();
 const { role, decision, events, queuedAt, queueLabel } = reviewHandoffHistory(
   item, operationCases.get(item.recordId), now, queueEntries.get(item.recordId),
 );
 const minutes = queuedAt ? Math.floor((now - Date.parse(queuedAt)) / 60000) : 0;
 const age = minutes >= 1440 ? `${Math.floor(minutes / 1440)} gün`
   : minutes >= 60 ? `${Math.floor(minutes / 60)} saat` : `${minutes} dk`;
 return `<section aria-label="Yorum devir geçmişi">
   <h4>Yorum devir geçmişi</h4>
   <dl><dt>Kimde?</dt><dd>${esc(role)}</dd>
   <dt>Hangi karar bekleniyor?</dt><dd>${esc(decision)}</dd>
   <dt>Ne zamandır?</dt><dd>${queuedAt ? `<time datetime="${esc(queuedAt)}">${esc(queueDate.format(new Date(queuedAt)))}</time> (${age} önce) · ${esc(queueLabel)}` : 'Bu kayıt için karar kuyruğuna giriş olayı doğrulanamadı.'}</dd></dl>
   ${events.length ? `<ol>${events.map(event => `<li><time datetime="${esc(event.at)}">${esc(reviewTime(event.at))}</time> · ${esc(event.label)}</li>`).join('')}</ol>` : '<p>Zamanı doğrulanmış olay bulunamadı.</p>'}
   <a class="office-review-action" href="${esc(reviewWorkLink(item.recordId))}" data-handoff-review="${esc(item.recordId)}">Kaynak yorum ve yanıt kaydını aç</a>
 </section>`;
}

function render(){
 const all = activeHandoffs(sources);
 const scoped = route ? all.filter(r => r.from + '>' + r.to === route) : all;
 const pending = scoped.filter(r => r.canReceive && !r.receipt);
 const received = scoped.filter(r => r.receipt);
 const rows = { all: scoped, pending, received }[receiptFilter];
 const item = rows.find(r => r.id === selection);
 const filterFocused = panel.querySelector('[data-handoff-filter]') === document.activeElement;
 const filterOptions = [
   ['all', 'Tümü', scoped.length],
   ['pending', 'Alındı bekleyen', pending.length],
   ['received', 'Alındısı kaydedilen', received.length],
 ].map(([value, label, count]) => `<option value="${value}" ${receiptFilter === value ? 'selected' : ''}>${label} (${count})</option>`).join('');

 panel.innerHTML=`<header><div><small>GERÇEK KAYITLARA BAĞLI</small><h2>İş devirleri</h2></div><button data-handoff-close aria-label="İş devirleri panelini kapat">×</button></header><p class="ops-source">Yalnız tekil kaynak kaydı bulunan devirler · 30 saniyede yenilenir</p><button data-handoff-all>Tüm devirleri göster</button><button data-handoff-refresh ${busy?'disabled':''}>Yenile</button><p><label>Koordinatör alındısı <select data-handoff-filter>${filterOptions}</select></label></p>${item?`<article class="office-review-detail"><h3>${esc(item.title)}</h3><dl><dt>Gönderen</dt><dd>${esc(desks[item.from].name)}</dd><dt>Alıcı</dt><dd>${esc(desks[item.to].name)}</dd><dt>Kimde / nerede bekliyor?</dt><dd>${esc(item.waiting)}</dd><dt>Durum</dt><dd>${esc(item.state)}</dd><dt>Kaynak kayıt</dt><dd>${esc(item.evidence)}</dd><dt>Kayıt zamanı</dt><dd>${Number.isFinite(Date.parse(item.at))?esc(new Date(item.at).toLocaleString('tr-TR')):'Kaynakta belirtilmemiş'}</dd></dl><p>${esc(item.detail)}</p>${item.source==='reporter'?`<a class="office-review-action" href="decision-desk.html?report=${encodeURIComponent(item.recordId)}">Karar Masası’nda raporu aç →</a>`:''}${item.source==='reviews'?`${receiveControl(item)}${historyMarkup(item)}`:''}${item.source==='reviewTasks'?`<p><button type="button" data-handoff-assignment>ERP görev atamasını aç</button></p>${item.reviewRecordId?`<p><a href="${esc(reviewWorkLink(item.reviewRecordId))}" data-handoff-review="${esc(item.reviewRecordId)}">Kaynak yorum kaydını aç</a></p>`:"<p>Bu sevke bağlı yanıt iş kaydı bulunamadı.</p>"}${item.complaintRecordId?`<p>Bağlı şikâyet dosyası · ${esc(item.complaintRecordId)}</p>`:''}${item.legalRecordId?`<p><button type="button" data-handoff-legal="${esc(item.legalRecordId)}">Bağlı Hukuk dosyasını aç</button></p>`:''}<p><a href="${item.to==='COM'?'../gm-sikayet/index.html':item.to==='LEGAL'?'../google-review-management.html':'../?page=google-reviews#google-reviews'}">Hedef iş kuyruğunu aç →</a></p>`:''}</article>`:selection&&!all.some(r=>r.id===selection)?'<p role="status">Bu devir artık bekleyen listede değil veya kaynağı doğrulanamadı. Eski detay gösterilmiyor.</p>':''}<p role="status" tabindex="-1" data-handoff-receipt-status>${esc(receiptMessage)}</p><div class="ops-tasks">${rows.map(r=>`<article><button data-handoff-id="${esc(r.id)}"><strong>${esc(r.title)}</strong><span>${esc(desks[r.from].name)} → ${esc(desks[r.to].name)}</span></button><p>${esc(r.state)} · ${esc(r.waiting)}</p></article>`).join('')||'<p>Bu filtreye uyan doğrulanmış devir yok.</p>'}</div><details><summary>Tüm ekipler ve kaynak kapsamı</summary><p>Franchise listesi kaynağın son 20 teknik kaydıyla sınırlıdır; genel kuyruk toplamı değildir.</p>${Object.entries(sourceNames).map(([id,name])=>`<p><b>${name}</b><br>${sources[id==='reviewTasks'?'reviews':id]?.status==='verified'&&Date.now()-sources[id==='reviewTasks'?'reviews':id].checked<=90000?'Kaynak okundu':esc(sources[id==='reviewTasks'?'reviews':id]?.error||'Kaynak doğrulanmadı')}</p>`).join('')}${Object.entries(desks).map(([id,d])=>`<p><b>${d.name}</b>: ${['REV','COO'].includes(id)?'Yorum inceleme akışı':['COM','OPS','LEGAL'].includes(id)?'Yorumdan açılan ekip görevleri':id==='FRA'||id==='FIN'?'Tekil teknik aktarım kayıtları':'Gönderen–alıcı eşlemesi olan canlı devir kaynağı bağlı değil; ok üretilmez.'}</p>`).join('')}<p>İş sayısı, demo senaryosu veya yerel rol seçimi gerçek ekip devri kanıtı sayılmaz. İsimle eşleşmiş personel kaydı yoksa kişi ataması yapılmış gibi gösterilmez.</p></details>`;
 if (filterFocused) panel.querySelector('[data-handoff-filter]').focus();
}
panel.addEventListener('change', e => {
 if (!e.target.matches('[data-handoff-filter]')) return;
 receiptFilter = e.target.value;
 selection = null;
 receiptMessage = '';
 render();
});
function close(){if(document.body.classList.contains('command-office'))document.dispatchEvent(new Event('office-panel-default'));opened=false;panel.hidden=true;document.querySelector('.office-operation-panel:not(.office-review-panel):not(.office-handoff-panel)').hidden=false;}
button.onclick=()=>show();
document.addEventListener('click',e=>{const r=e.target.closest('[data-handoff-route]');if(r)show(r.dataset.handoffRoute);if(e.target.closest('.operations-zone'))close();});
panel.addEventListener('click',e=>{
 if(e.target.closest('[data-handoff-assignment]')){
   const item=activeHandoffs(sources).find(row=>row.id===selection && row.source==='reviewTasks');
   if(item)void openHandoffAssignment(item);
   return;
 }
const legal=e.target.closest('[data-handoff-legal]');if(legal){show('REV>LEGAL','review-task:'+legal.dataset.handoffLegal);return;}if(e.target.closest('[data-handoff-receive]')){void receiveSelected();return;}const target=e.target.closest('[data-handoff-id]'),review=e.target.closest('[data-handoff-review]');if(target){selection=target.dataset.handoffId;receiptMessage='';render();}if(review&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey){e.preventDefault();opened=false;panel.hidden=true;window.dispatchEvent(new CustomEvent('office-open-review',{detail:{id:review.dataset.handoffReview}}));}if(e.target.closest('[data-handoff-close]'))close();if(e.target.closest('[data-handoff-all]'))show();if(e.target.closest('[data-handoff-refresh]'))window.dispatchEvent(new Event('office-refresh-handoffs'));});
document.addEventListener('office-panel-open',e=>{if(e.detail!=='handoffs'){opened=false;panel.hidden=true;}});
window.addEventListener('office-reporter-status',e=>{sources.reporter=e.detail.error?{status:'error',error:'Rapor bağlantısı doğrulanamadı'}:{status:'verified',checked:e.detail.checked,rows:e.detail.rows};paint();});
window.addEventListener('office-review-changed',refresh);document.addEventListener('visibilitychange',()=>{if(!document.hidden){paint();refresh();}});
setInterval(()=>{paint();refresh();},30000);setInterval(paint,5000);let tries=0;const boot=setInterval(()=>{if(window.OTOTRGetERPAuthSession||++tries>=20){clearInterval(boot);refresh();}},500);paint();

window.addEventListener('office-open-handoff',e=>{if(typeof e.detail?.route==='string')show(e.detail.route,e.detail.id);});

window.addEventListener('office-refresh-handoffs',refresh);
