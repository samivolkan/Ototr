// OTOTR pilot provider 1.0.0. Static HTML checks, not a full SEO/CWV audit.
export const provider={id:'ototr-static-pilot',version:'1.0.0',parser:'linkedom@0.18.12'};
export const pilotPages=Object.freeze({nilufer:'https://ototr.com/bursa/nilufer/oto-ekspertiz',inegol:'https://ototr.com/bursa/inegol/oto-ekspertiz',gebze:'https://ototr.com/kocaeli/gebze/oto-ekspertiz'});
export function assertMapping(m){
 if(!m?.verified_at||pilotPages[m.id]!==m.page_url||m.domain!=='ototr.com')throw Error('MAPPING_UNVERIFIED');
 return m;
}
export function sourceState(mapping,source,row=null){
 const valid=!!mapping.verified_at&&row?.mapping_id===mapping.id&&row?.source===source&&row?.payload?.mode==='api';
 return {source,branch:mapping.id,period:valid?row.payload.period:null,dataThrough:valid?row.payload.dataThrough:null,lastSuccessAt:row?.mapping_id===mapping.id?row.last_success_at:null,lastError:row?.mapping_id===mapping.id?row.last_error:null,integrity:!mapping.verified_at?'mapping_required':!valid?'unavailable':row.last_error?'stale_error':row.payload.integrity,metrics:valid?row.payload.metrics:null};
}
export function gscRequest(mapping,start,end){
 assertMapping(mapping);
 if(!mapping.gsc_property||!(mapping.gsc_property==='sc-domain:ototr.com'||mapping.page_url.startsWith(mapping.gsc_property)&&mapping.gsc_property.startsWith('https://ototr.com/')))throw Error('GSC_PROPERTY_UNVERIFIED');
 if(![start,end].every(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)&&new Date(x).toISOString().slice(0,10)===x)||start>end||Date.parse(end)-Date.parse(start)>90*86400000)throw Error('INVALID_PERIOD');
 return {url:'https://www.googleapis.com/webmasters/v3/sites/'+encodeURIComponent(mapping.gsc_property)+'/searchAnalytics/query',body:{startDate:start,endDate:end,type:'web',dataState:'final',dimensions:['date'],dimensionFilterGroups:[{filters:[{dimension:'page',operator:'equals',expression:mapping.page_url}]}],rowLimit:25000}};
}
export function parseGsc(j,start,end){
 if(j.error||j.rows!==undefined&&!Array.isArray(j.rows))throw Error('GSC_INVALID_RESPONSE');
 const rows=j.rows||[],seen=new Set();
 for(const r of rows){const date=r.keys?.[0];if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||date<start||date>end||seen.has(date)||!['clicks','impressions','ctr','position'].every(k=>typeof r[k]==='number'&&Number.isFinite(r[k])&&r[k]>=0)||r.ctr>1)throw Error('GSC_INTEGRITY');seen.add(date);}
 return {mode:'api',period:{start,end,timeZone:'America/Los_Angeles'},dataThrough:rows.length?[...seen].sort().at(-1):null,integrity:rows.length?'source_limited':'no_rows',metrics:rows.length?{clicks:rows.reduce((s,r)=>s+r.clicks,0),impressions:rows.reduce((s,r)=>s+r.impressions,0)}:null,rows,limitation:'Exact mapped page only. Missing dates are not zero. Search Console can omit data; totals are returned rows, not a site total.'};
}
const docs='https://developers.google.com/search/docs/';
export function auditDocument(document,url,headerNoindex=false){
 const checks=[];
 const add=(rule,pass,evidence,explanation,verify,source)=>checks.push({rule,result:pass?'pass':'fail',evidence,explanation,verify,source});
 const title=document.querySelectorAll('title');
 add('title',title.length===1&&!!title[0].textContent.trim(),{count:title.length,text:title[0]?.textContent.trim().slice(0,200)||null},'Sayfayı tanımlayan bir başlık gerekir.','Kaynak HTML’de tek ve dolu title öğesini kontrol edin.',docs+'appearance/title-link');
 const descriptions=[...document.querySelectorAll('meta')].filter(x=>x.getAttribute('name')?.toLowerCase()==='description');
 add('description',descriptions.length===1&&!!descriptions[0].getAttribute('content')?.trim(),{count:descriptions.length,text:descriptions[0]?.getAttribute('content')?.slice(0,250)||null},'Açıklama, arama sonucunun özetine kaynak olabilir; görünme garantisi değildir.','Kaynak HTML’de tek ve dolu açıklama etiketini kontrol edin.',docs+'appearance/snippet');
 const canonical=[...document.querySelectorAll('link')].filter(x=>x.getAttribute('rel')?.toLowerCase().split(/\s+/).includes('canonical'));
 let target=null;try{target=new URL(canonical[0]?.getAttribute('href'),url).href}catch{}
 add('canonical',canonical.length===1&&target===url,{count:canonical.length,target},'Pilot şube sayfasının tercih edilen adresi kendisi olmalı. Başka hedef bilinçli ise ayrıca inceleyin.','Canonical adresini açın ve tercih edilen şube URL’siyle karşılaştırın.',docs+'crawling-indexing/consolidate-duplicate-urls');
 const h1=document.querySelectorAll('h1');
 add('heading',h1.length>0&&[...h1].some(x=>x.textContent.trim()),{count:h1.length},'Görünür ana başlık sayfanın konusunu açıklar; tek başına sıralama puanı değildir.','Sayfanın ana başlığını görünür metinle karşılaştırın.',docs+'fundamentals/seo-starter-guide');
 const robots=[...document.querySelectorAll('meta')].filter(x=>['robots','googlebot'].includes(x.getAttribute('name')?.toLowerCase())).map(x=>x.getAttribute('content')||'');
 add('meta-indexability',!robots.some(x=>/\b(noindex|none)\b/i.test(x)),{directives:robots},'Meta noindex dizine eklenmeyi engeller; bu test robots.txt veya Google dizin durumunu kanıtlamaz.','Meta robots ve HTTP X-Robots-Tag ayrı kontrol edilmeli; Google dizini URL Inspection ile doğrulanmalı.',docs+'crawling-indexing/robots-meta-tag');
 add('header-indexability',!headerNoindex,{noindex:headerNoindex},'HTTP yanıtındaki noindex yönergesi dizine eklenmeyi engeller.','HTTP X-Robots-Tag yanıt başlığını yeniden kontrol edin.',docs+'crawling-indexing/robots-meta-tag');
 return checks;
}
export async function fetchPilot(mapping,fetcher=fetch){
 assertMapping(mapping);
 const response=await fetcher(mapping.page_url,{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'User-Agent':'OTOTR-SEO-Pilot/1.0 (+https://ototr.com)'}});
 if(response.status!==200)throw Error('HTTP_'+response.status);
 if(!response.headers.get('content-type')?.includes('text/html'))throw Error('NON_HTML_RESPONSE');
 const reader=response.body.getReader();let size=0,html='';const decoder=new TextDecoder();
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>2000000)throw Error('PAGE_TOO_LARGE');html+=decoder.decode(value,{stream:true});}html+=decoder.decode();}finally{await reader.cancel();}
 if(/\b(noindex|none)\b/i.test(response.headers.get('x-robots-tag')||''))return {html,headerNoindex:true};
 return {html,headerNoindex:false};
}
