import {validOperationSnapshot} from './office-stations-model.mjs';
// Reuses the ERP's existing read-only projection; no table reads, credentials or writes.
export function createOperationSource(onChange,win=window) {
 let source=null,sequence=0,accepted=0,observedAt=null;const pending=new Map();
 function request(){if(!source||source.closed||win.document.hidden)return;const requestId=win.crypto.randomUUID();pending.set(requestId,++sequence);if(pending.size>4)pending.delete(pending.keys().next().value);source.postMessage({type:'ototr-operation-read',requestId},win.location.origin);}
 function clear(message){observedAt=null;onChange({cases:[],message,observedAt:null});}
 function connect(){const candidate=win.open(new URL('../index.html?portal=dealer&operationSource=1#dealer',win.location.href),'ototr-operation-source');if(!candidate){clear('ERP kaynak sekmesi açılamadı. Açılır pencere iznini kontrol edin.');return;}source=candidate;pending.clear();clear('ERP kaynak sekmesinde oturum açın. Salt okunur görünüm bekleniyor.');request();}
 win.addEventListener('message',e=>{if(!source||e.source!==source||e.origin!==win.location.origin||e.data?.type!=='ototr-operation-snapshot'||!pending.has(e.data.requestId))return;const seq=pending.get(e.data.requestId);pending.delete(e.data.requestId);if(seq<=accepted)return;accepted=seq;if(!validOperationSnapshot(e.data)){clear('ERP operasyon kaynağı doğrulanamadı.');return;}observedAt=e.data.observedAt;onChange({cases:e.data.cases,observedAt,message:'ERP · Salt okunur · '+new Date(observedAt).toLocaleTimeString('tr-TR')});});
 win.setInterval(request,10000);
 win.setInterval(()=>{if(observedAt&&(source?.closed||Date.now()-Date.parse(observedAt)>90000))clear('Kaynak kapalı veya veri eski. Güncel ilerleme verisi yok.');},1000);
 win.document.addEventListener('visibilitychange',()=>{if(!win.document.hidden)request();});
 return {connect,request};
}
