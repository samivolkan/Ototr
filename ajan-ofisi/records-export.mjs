// Pure, read-only adapters. Only explicitly supplied observations are packaged.
export function canonical(value){if(value===null||typeof value!=='object')return JSON.stringify(value);return Array.isArray(value)?'['+value.map(canonical).join(',')+']':'{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonical(value[k])).join(',')+'}';}
export async function makePacket({agent_id,kapsam_id,kaynak,girdi,durum,bulgular=[],onerilen_aksiyon=[]}){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(canonical(girdi)));const girdi_hash=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
 return {cikti:{id:'CIKTI-'+crypto.randomUUID(),agent_id,kapsam_id,run_at:new Date().toISOString(),kaynak,durum,bulgular,onerilen_aksiyon,girdi_hash,skipped_unchanged:false,onceki_cikti_id:null,notlar:[]},girdi};
}
export function operationObservation({mode,observedAt,cases,scope,source,now=Date.now()}){
 if(mode!=='erp')throw Error('Örnek senaryo standart iş kayıtlarına aktarılmaz.');
 if(!Number.isFinite(Date.parse(observedAt))||now-Date.parse(observedAt)>90000||Date.parse(observedAt)>now)throw Error('Güncel ERP gözlemi gerekli.');
 if(!/^[A-Za-z0-9_.-]{1,80}$/.test(scope||''))throw Error('Şube kodunu harf, rakam, nokta veya tire ile belirtin.');
 if(!Array.isArray(cases))throw Error('Operasyon listesi geçersiz.');
 const tasks=cases.flatMap(c=>Array.isArray(c.tasks)?c.tasks:[]);
 const missing=tasks.filter(t=>!t.owner).length,waiting=tasks.filter(t=>Boolean(t.waitReason)).length;
 const girdi={arac_sayisi:cases.length,gorev_sayisi:tasks.length,sorumlusu_eksik:missing,bekleme_nedeni_olan:waiting};
 const bulgular=[];
 if(missing)bulgular.push({baslik:'Sorumlu ataması eksik',ozet:missing+' aşamanın sorumlusu kaynakta bulunmuyor.',onem:'orta',guven:1,kanit_ref:source});
 if(waiting)bulgular.push({baslik:'Bekleyen operasyon aşamaları',ozet:waiting+' aşamada bekleme nedeni bulunuyor; yönetici incelemesi gerekiyor.',onem:'orta',guven:1,kanit_ref:source});
 return {agent_id:'OPS-01',kapsam_id:scope,kaynak:[{ad:'Şube operasyon ekranı · toplu gözlem',url_veya_yol:source,veri_zamani:observedAt}],girdi,durum:bulgular.length?'SORUN_VAR':'SORUN_YOK',bulgular};
}
export async function deliverPacket(packet){
 if(['localhost','127.0.0.1'].includes(location.hostname)){
  const session=await fetch('/api/records/session').then(r=>{if(!r.ok)throw Error('Yerel kayıt servisi bağlı değil.');return r.json();});
  const r=await fetch('/api/records/cikti',{method:'POST',headers:{'Content-Type':'application/json','X-Office-Token':session.token},body:JSON.stringify(packet)});const data=await r.json();if(!r.ok)throw Error(data.error);return 'Standart çıktı yerel kayıt masasına kaydedildi.';
 }
 const url=URL.createObjectURL(new Blob([JSON.stringify(packet,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=packet.cikti.agent_id+'-standart-cikti.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return 'Çıktı indirildi. Yerel kayıt masasında dosyayı seçip doğrulayın; henüz kaydedilmiş görev yok.';
}
export function seoObservation(task,source){
 const delivery=task?.deliveries?.at(-1);if(!delivery)throw Error('Aktarılacak teslim bulunamadı.');
 if(!/^SEO-0[1-4]$/.test(task.knowledgeAgent||''))throw Error('Teslimin SEO uzmanı belirtilmeli.');
 if(!Number.isFinite(Date.parse(delivery.createdAt)))throw Error('Teslim zamanı gerekli.');
 const girdi={teslim_surumu:delivery.version,bulgu:delivery.finding,kanit:delivery.evidence,oneri:delivery.proposal,risk:delivery.risk,istenen_karar:delivery.decision};
 return {agent_id:task.knowledgeAgent,kapsam_id:task.id,kaynak:[{ad:'Yerel SEO teslim kaydı · insan girişi, dış kaynak doğrulanmadı',url_veya_yol:source,veri_zamani:delivery.createdAt}],girdi,durum:'SORUN_VAR',bulgular:[{baslik:'SEO teslimi yönetici incelemesi bekliyor',ozet:'İnsan tarafından kaydedilen teslim: '+String(delivery.finding).slice(0,2700),onem:'orta',guven:0,kanit_ref:source}]};
}
