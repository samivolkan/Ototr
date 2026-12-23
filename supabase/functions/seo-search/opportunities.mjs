export function opportunities(rows) {
  const pages = new Map(), queryPages = new Map();
  for (const r of rows) {
    const [query, page] = r.keys || [];
    if (!query || !page || !Number.isFinite(r.position) || !(r.impressions > 0)) continue;
    const urls=queryPages.get(query)||new Set();urls.add(page);queryPages.set(query,urls);
    if (r.position < 31) continue;
    const p = pages.get(page) || {page, impressions:0, clicks:0, queries:[], groups:{"31–50":0,"51+":0}};
    const group = r.position <= 50 ? "31–50" : "51+";
    p.groups[group]++; p.impressions += r.impressions; p.clicks += r.clicks || 0;
    p.queries.push({query,position:r.position,impressions:r.impressions,group});
    pages.set(page,p);
  }
  return [...pages.values()].sort((a,b)=>b.impressions-a.impressions).slice(0,10).map(p=>({
    ...p, queries:p.queries.sort((a,b)=>b.impressions-a.impressions).map(q=>({
      ...q,...suggest(q.query),otherPages:[...(queryPages.get(q.query)||[])].filter(url=>url!==p.page)
    })),
    action:"Mevcut sayfanın arama niyetini ve eksik alt başlıklarını sorgularla karşılaştır; uygun içerik iyileştirmesini değerlendir.",
    reason:"Bu sayfa düşük sıralamalı sorgularda gösterim alıyor. Öncelik gözlenen gösterime göre belirlendi."
  }));
}

export function searchIntent(query){
 const s=String(query).toLocaleLowerCase('tr-TR');
 if(/franchise|bayilik|franchising/.test(s))return 'Franchise';
 if(/fiyat|fiyatlar|ücret|ucret|ne kadar|randevu|yakın|yakin|şube|bursa|kocaeli|nilüfer|inegöl|gebze|açık|çalışma saat/.test(s))return 'Hizmet / yerel';
 if(/nedir|nasıl|neden|ne demek|nelere|hangi|kaç|rapor.*oku/.test(s))return 'Bilgi';
 return 'Belirsiz';
}
export function suggest(query){
 const intent=searchIntent(query);
 const s=query.toLocaleLowerCase('tr-TR');
 const change=intent==='Franchise'?'Başvuru koşullarını ve yatırım kalemlerini onaylı bilgilerle açıklayan bölüme yönlendir.': /fiyat|ücret|ne kadar/.test(s)?'Güncel ve doğrulanmış fiyat bilgisini veya fiyatın nasıl belirlendiğini açıkla.':
 /randevu/.test(s)?'Randevu adımlarını ve gerekli bilgileri görünür bir bölümde açıkla.':
 /rapor/.test(s)?'Rapor alanlarını örneklerle açıkla; uzman doğrulaması iste.':
 intent==='Hizmet / yerel'?'Doğrulanmış şube ve hizmet bilgilerini, iletişim ve randevu bağlantısını kontrol et.':
 intent==='Bilgi'?'Soruyu doğrudan yanıtlayan bir alt başlık ve uzman onaylı açıklama eklemeyi değerlendir.':
 'Sorgunun amacını ve sayfa içeriğini editörle doğrula.';
 return {intent,change};
}


export function contentEvidence(html,queries){
 const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
 const body=html.replace(/<(script|style|nav|footer)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
 const headings=[...body.matchAll(/<h[12]\b[^>]*>([\s\S]*?)<\/h[12]>/gi)].slice(0,40).map(m=>clean(m[1]));
 const normalized=clean(body).toLocaleLowerCase('tr-TR');
 return {headings,queries:queries.slice(0,15).map(q=>{
   const words=q.query.toLocaleLowerCase('tr-TR').split(/\s+/).filter(w=>w.length>=4);
   const matches=words.filter(w=>normalized.includes(w));
   return {query:q.query,matched:matches,possibleGap:words.length>0&&matches.length<words.length};
 })};
}

export function safeContentUrl(raw){
 const u=new URL(raw);
 if(u.origin!=='https://ototr.com'||u.username||u.password||u.port||u.hash||u.search)throw Error('CONTENT_URL_DENIED');
 return u;
}
export async function fetchContentPage(raw,fetcher=fetch){
 let url=safeContentUrl(raw);
 for(let i=0;i<=3;i++){
   const response=await fetcher(url.href,{redirect:'manual',signal:AbortSignal.timeout(7000)});
   if([301,302,303,307,308].includes(response.status)){
     const location=response.headers.get('location');
     if(!location||i===3)throw Error('CONTENT_REDIRECT_LIMIT');
     url=safeContentUrl(new URL(location,url).href);
     await response.body?.cancel();
     continue;
   }
   return response;
 }
 throw Error('CONTENT_REDIRECT_LIMIT');
}
