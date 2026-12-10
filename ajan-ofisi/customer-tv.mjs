import { googleReviews } from '../sunum-32-ekran-v2/nilufer-google.mjs?v=1';

const googleSummary = document.querySelector('#branch-google-summary');
const scoreFormat = new Intl.NumberFormat('tr-TR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const countFormat = new Intl.NumberFormat('tr-TR');
let lastGoogleSummary = '';

async function refreshGoogleSummary() {
  try {
    const { averageRating, totalReviewCount } = await googleReviews(AbortSignal.timeout(20000));
    const score = Number(averageRating);
    const count = Number(totalReviewCount);
    if (!(score >= 1 && score <= 5 && Number.isSafeInteger(count) && count > 0)) {
      throw new Error('Nilüfer Google özeti eksik.');
    }
    lastGoogleSummary = scoreFormat.format(score) + ' · ' + countFormat.format(count) + ' yorum';
    googleSummary.textContent = lastGoogleSummary;
  } catch (error) {
    if ([401, 403].includes(error.cause)) {
      lastGoogleSummary = '';
      googleSummary.textContent = 'Google verisi için ekran bağlantısı gerekli';
    } else {
      googleSummary.textContent = lastGoogleSummary
        ? lastGoogleSummary + ' · Son alınan'
        : 'Google verisi alınamadı';
    }
  }
}

refreshGoogleSummary();
setInterval(refreshGoogleSummary, 5 * 60 * 1000);

import {createDemo} from './branch-operations-model.mjs';
import {customerView,customerTestView} from './customer-tv-model.mjs';
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const cases=createDemo();Object.assign(cases[2],{presentationReady:true,reportVersion:'demo-v1',printedReportVersion:'demo-v1',presentationReadyVersion:'demo-v1'});
// Explicit synthetic active-test events; an unfinished item alone is never treated as active.
const sampleNames={mechanical:['Motor yağ seviyesi','Soğutma sistemi','Kayış ve kasnaklar','Motor bağlantıları','Yağ sızıntısı kontrolü','Soğutma sıvısı kontrolü','Şanzıman kontrolü','Egzoz sistemi','Direksiyon sistemi','Aks bağlantıları','Fren hidroliği','Alt takım bağlantıları'],body:['Sol ön çamurluk ölçümü','Sol ön kapı ölçümü','Sol arka kapı ölçümü','Sol arka çamurluk ölçümü']};
for(const c of cases)for(const [station,names]of Object.entries(sampleNames)){const t=c.tasks.find(t=>t.station===station);t.items.forEach((item,i)=>item.label=names[i]||t.title+' kontrol noktası '+(i+1));if(c.id==='demo-0')t.currentItemId=t.items[station==='mechanical'?11:3].id;}
let detail=null;
const requestedVehicle = new URLSearchParams(location.search).get('vehicle');
const requestedIndex = cases.findIndex(vehicle => vehicle.id === requestedVehicle);
let index = Math.max(0, requestedIndex);
let paused = requestedIndex >= 0;
let nextAt = Date.now() + 12000, hideTimer;
if (paused) $('#pause').textContent = 'Devam et';
const mobileLayout = matchMedia('(max-width:650px), (max-width:950px) and (max-height:500px)');
function fit(){
  const tv=$('#tv');
  if(mobileLayout.matches){tv.style.removeProperty('transform');return;}
  const scale=Math.min(innerWidth/1920,innerHeight/1080);
  tv.style.transform=`translate(-50%,-50%) scale(${scale})`;
}
function render(){const c=customerView(cases[index]);$('#plate').textContent=c.plate;$('#status').textContent=c.status;$('#message').textContent=c.message;$('#statusPanel').classList.toggle('ready',c.ready);$('#percent').textContent=c.reportPct===null?'—':'%'+c.reportPct;$('#fill').style.width=(c.reportPct??0)+'%';if(c.reportPct===null)$('#progress').removeAttribute('aria-valuenow');else $('#progress').setAttribute('aria-valuenow',c.reportPct);$('#elapsed').textContent=c.elapsedMinutes===null?'—':c.elapsedMinutes+' dk';renderSteps(c.steps);$('#queue').innerHTML=cases.map((c,i)=>{const v=customerView(c);return `<button data-car="${i}" class="${i===index?'selected':''} ${v.ready?'is-ready':''}" aria-pressed="${i===index}"><strong>${esc(v.plate)}</strong><span>${v.ready?'Sunuma hazır':v.status==='Raporunuz son kontrolde'?'Son kontrol':'Ekspertiz sürüyor'}</span></button>`;}).join('');renderStationProgress(cases[index]);renderReviewLink(cases[index]);renderDetail();}
function renderReviewLink(vehicle) {
  const review = document.querySelector('.branch-actions a');
  const destination = new URL(review.href);
  destination.searchParams.set('vehicle', vehicle.id);
  destination.searchParams.set('from', 'tv');
  review.href = destination.href;
  if (requestedIndex >= 0) {
    const home = document.querySelector('.customer-home');
    const url = new URL(home.href);
    url.searchParams.set('vehicle', vehicle.id);
    home.href = url.href;
  }
}
function renderSteps(steps) {
  const current = steps.findIndex((step, index) => !step.done && (index < 3 || step.value === 'Sunumda'));
  $('#steps').innerHTML = steps.map((step, index) => {
    const state = step.done ? 'done' : index === current ? 'current' : 'waiting';
    const marker = index === current ? ' aria-current="step"' : '';
    return `<div class="step ${state}"${marker}><span class="number">${step.done ? '✓' : index + 1}</span><div><strong>${esc(step.title)}</strong><b>${esc(step.value)}</b></div></div>`;
  }).join('');
}
function renderStationProgress(vehicle) {
  const statusLabels = { active: 'İşlemde', queued: 'Bekliyor', completed: 'Tamamlandı' };
  document.querySelectorAll('[data-station]').forEach(card => {
    const key = card.dataset.station;
    const task = vehicle.tasks.find(item => item.station === key);
    const station = customerTestView(vehicle, key);
    card.hidden = !task || !station;
    if (!task || !station) return;
    const percent = key === 'presentation'
      ? (task.status === 'completed' ? 100 : task.status === 'queued' ? 0 : null)
      : station.pct;
    const status = statusLabels[task.status] || 'Bilgi bekleniyor';
    const label = percent == null ? '—' : '%' + percent;
    // Atölye sahnesindeki adlar yalnızca örnek iş emirlerinden gelir.
    card.querySelector('[data-station-owner]').textContent = task.ownerId?.startsWith('demo-') ? task.owner : '';
    card.querySelector('[data-station-title]').textContent = station.title;
    card.querySelector('[data-station-status]').textContent = status;
    card.querySelector('[data-station-progress]').textContent = label;
    const bar = card.querySelector('[data-station-bar]');
    bar.hidden = percent == null;
    bar.value = percent ?? 0;
    if (card.hasAttribute('data-test')) {
      card.setAttribute('aria-label', station.title + ' · ' + status + ' · ' + label + ' · Test ayrıntılarını aç');
    }
  });
}
function move(delta){detail=null;index=(index+delta+cases.length)%cases.length;nextAt=Date.now()+12000;render();}
function pause(){paused=!paused;$('#pause').textContent=paused?'Devam et':'Duraklat';$('#rotation').textContent=paused?'Seçili araç gösteriliyor':'Araçlar 12 saniyede bir değişir';nextAt=Date.now()+12000;}
function showControls(){document.body.classList.add('controls-visible');clearTimeout(hideTimer);hideTimer=setTimeout(()=>document.body.classList.remove('controls-visible'),4500);}
async function fullscreen(){try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}catch{$('#controlStatus').textContent='Tarayıcının tam ekran menüsünü veya F11 tuşunu kullanın.';setTimeout(()=>$('#controlStatus').textContent='',6000);}}
$('#prev').onclick=()=>move(-1);$('#next').onclick=()=>move(1);$('#pause').onclick=pause;$('#fullscreen').onclick=fullscreen;
$('#queue').onclick=e=>{const b=e.target.closest('[data-car]');if(!b)return;detail=null;index=Number(b.dataset.car);if(mobileLayout.matches&&!paused)pause();nextAt=Date.now()+12000;render();};
addEventListener('keydown',e=>{showControls();if(e.key==='Escape'&&detail){closeDetail();return;}if(e.target.closest('button,a,input,select'))return;if(e.key==='ArrowRight'){e.preventDefault();move(1);}if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}if(e.code==='Space'){e.preventDefault();pause();}if(e.key.toLowerCase()==='f')fullscreen();});addEventListener('pointermove',showControls);addEventListener('pointerdown',showControls);addEventListener('resize',fit);document.addEventListener('visibilitychange',()=>{nextAt=Date.now()+12000;});
setInterval(()=>{if(document.hidden)return;if(!paused&&!detail&&Date.now()>=nextAt)move(1);const c=customerView(cases[index]);$('#elapsed').textContent=c.elapsedMinutes===null?'—':c.elapsedMinutes+' dk';},1000);fit();render();

function renderDetail(){document.querySelectorAll('[data-test]').forEach(card=>card.setAttribute('aria-pressed',String(card.dataset.test===detail)));const view=detail?customerTestView(cases[index],detail):null;$('#statusPanel').classList.toggle('test-open',!!view);$('#testDetail').hidden=!view;$('#rotation').textContent=view?'Test detayı açık · araç sabit':paused?'Seçili araç gösteriliyor':'Araçlar 12 saniyede bir değişir';if(!view)return;$('#testDetail').innerHTML=`<button id="closeTest">← Araç durumuna dön</button><h2>${esc(view.title)}</h2><p class="test-plate">${esc(view.plate)}</p><div class="current-test"><small>ŞU ANKİ TEST</small><strong>${esc(view.current)}</strong></div><p class="test-count">${view.done??'—'} / ${view.total??'—'} kontrol tamamlandı · ${view.pct===null?'—':'%'+view.pct}</p><ul>${view.completed.map(label=>'<li>'+esc(label)+'</li>').join('')}</ul><p class="test-note">Örnek test kaydı. Teknik sonuçlar rapor sunumunda paylaşılır.</p>`;$('#closeTest').onclick=closeDetail;}
function closeDetail(){detail=null;nextAt=Date.now()+12000;renderDetail();}
document.querySelectorAll('[data-test]').forEach(button=>button.onclick=()=>{detail=button.dataset.test;renderDetail();$('#closeTest').focus();if(mobileLayout.matches)$('#testDetail').scrollIntoView({block:'start'});});
