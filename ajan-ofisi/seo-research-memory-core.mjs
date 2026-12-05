export const MEMORY_KEY='ototr-seo-research-memory-v1';
const branches=['all','nilufer','inegol','gebze'];
const normalized=s=>String(s||'').normalize('NFKC').toLocaleLowerCase('tr-TR').replace(/\s+/g,' ').trim();
const observedTime=value=>{
 if(/^\d{4}-\d{2}-\d{2}$/.test(value||'')){
  const date=new Date(value+'T00:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value)return NaN;
  return Date.parse(value+'T00:00:00+03:00');
 }return Date.parse(value);
};
export function validateEntry(input,now=Date.now()){
 const e={id:input.id,topic:String(input.topic||'').trim(),branch:input.branch,summary:String(input.summary||'').trim(),source:input.source,observedAt:input.observedAt,status:input.status,createdAt:input.createdAt};
 if(!/^[a-zA-Z0-9-]{1,80}$/.test(e.id)||!branches.includes(e.branch)||!['draft','reviewed','conflict'].includes(e.status)||e.topic.length<3||e.topic.length>160||e.summary.length<10||e.summary.length>4000)throw Error('Konu, kapsam, durum ve sonuç alanlarını kontrol edin.');
 const date=observedTime(e.observedAt),created=Date.parse(e.createdAt);if(!Number.isFinite(date)||date>now||!Number.isFinite(created)||created>now)throw Error('Kaynak tarihi geçersiz veya gelecekte.');
 const u=new URL(e.source);if(u.protocol!=='https:'||u.username||u.password||[...u.searchParams.keys()].some(k=>/token|secret|password|api.?key/i.test(k)))throw Error('Kaynak, gizli bilgi içermeyen HTTPS bağlantısı olmalı.');
 if(/\b(sk-[A-Za-z0-9_-]{15,}|AIza[A-Za-z0-9_-]{20,}|Bearer\s+[A-Za-z0-9._-]{15,})/.test(e.summary))throw Error('Gizli anahtar benzeri içerik kaydedilemez.');
 u.hash='';e.source=u.href;return e;
}
export function readMemory(storage){const raw=storage.getItem(MEMORY_KEY);if(!raw)return {version:1,revision:0,entries:[]};const state=JSON.parse(raw);if(state.version!==1||!Number.isSafeInteger(state.revision)||state.revision<0||!Array.isArray(state.entries)||state.entries.length>200)throw Error('Hafıza dosyası geçersiz; mevcut kayıt değiştirilmedi.');const ids=new Set();state.entries=state.entries.map(e=>{const v=validateEntry(e);if(ids.has(v.id))throw Error('Mükerrer kayıt kimliği.');ids.add(v.id);return v;});return state;}
export function saveEntry(storage,entry,expectedRevision){const state=readMemory(storage);if(state.revision!==expectedRevision)throw Error('Başka sekmede kayıt değişti. Yenileyip yeniden deneyin.');const clean=validateEntry(entry),old=state.entries.find(e=>e.id===clean.id);if(old){if(JSON.stringify(old)!==JSON.stringify(clean))throw Error('Eski araştırma değiştirilemez; yeni kayıt ekleyin.');return state;}if(state.entries.length>=200)throw Error('200 kayıt sınırına ulaşıldı.');const next={...state,revision:state.revision+1,entries:[...state.entries,clean]};storage.setItem(MEMORY_KEY,JSON.stringify(next));return next;}
export function recall(entries,{topic,branch},now=Date.now()){
 if(!branches.includes(branch)||!normalized(topic))return {action:'research',reason:'Konu ve şube seçilmeli.',entries:[],executionGranted:false};
 const matches=entries.filter(e=>e.branch===branch&&normalized(e.topic)===normalized(topic));
 const recent=matches.filter(e=>now-observedTime(e.observedAt)>=0&&now-observedTime(e.observedAt)<=30*86400000);
 const reviewed=recent.filter(e=>e.status==='reviewed');
 const disagreement=new Set(reviewed.map(e=>normalized(e.summary))).size>1;
 if(recent.some(e=>e.status==='conflict')||disagreement)return {action:'resolve_conflict',reason:'Güncel kaynak sonuçları farklı; insan incelemesi gerekli.',entries:recent,executionGranted:false};
 if(reviewed.length)return {action:'reuse',reason:'Aynı konu ve şube için son 30 günde incelenmiş kaynak var. Yeni araştırmadan önce kullanın.',entries:reviewed,executionGranted:false};
 return {action:matches.length?'refresh':'research',reason:matches.length?'Kayıt eski veya henüz incelenmedi; kaynağı yeniden doğrulayın.':'Bu konu ve şubede araştırma yok.',entries:matches,executionGranted:false};
}
