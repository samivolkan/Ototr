import {reporterRpc} from './reporter-api.mjs?v=live-review-1';
import {renderPerformance} from './kpi-performance-view.mjs';
const message=document.querySelector('#message'),content=document.querySelector('#content'),refresh=document.querySelector('#refresh');
async function load(){refresh.disabled=true;message.textContent='Ölçüm kaynağı kontrol ediliyor…';content.replaceChildren();try{const data=await reporterRpc('read');content.innerHTML=renderPerformance(data.reports,true);message.textContent='Kayıtlı dönem ölçümleri okundu. Son kontrol: '+new Date().toLocaleTimeString('tr-TR');}catch{message.textContent='Kaynak bağlantısı doğrulanamadı. Yetkili ERP oturumu gerekli; eksik veri sıfır sayılmadı.';}finally{refresh.disabled=false;}}
refresh.addEventListener('click',load);load();
