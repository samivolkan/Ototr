// Independent OTOTR implementation informed by OpenSEO's MIT-licensed audit design.
export const AUDIT_VERSION='ototr-static-extended-1.0.0';
const doc='https://developers.google.com/search/docs/';
const text=s=>String(s||'').replace(/\s+/g,' ').trim();
export function inspectPage(document,url){
 const canonical=document.querySelector('link[rel="canonical"]')?.getAttribute('href');let canonicalUrl=null;
 try{if(canonical)canonicalUrl=new URL(canonical,url).href;}catch{}
 const checks=[];
 const add=(rule,result,evidence,explanation,verify,source)=>checks.push({rule,result,evidence,explanation,verify,source});
 const scripts=[...document.querySelectorAll('script[type="application/ld+json"]')];
 let invalid=0;for(const s of scripts)try{const v=JSON.parse(s.textContent);if(!v||typeof v!=='object')invalid++;}catch{invalid++;}
 add('structured-data-json',scripts.length?(invalid?'fail':'pass'):'not_measured',{blocks:scripts.length,invalid},'JSON-LD sözdizimi kontrolü; şema uygunluğu veya zengin sonuç garantisi değildir.','Google Rich Results Test ile tür ve zorunlu alanları ayrıca doğrulayın.',doc+'appearance/structured-data/intro-structured-data');
 const images=[...document.querySelectorAll('img')],missing=images.filter(i=>!i.hasAttribute('alt'));
 add('image-alt',images.length?(missing.length?'fail':'pass'):'not_measured',{images:images.length,missingAlt:missing.length},'Alt niteliği eksik görseller incelenmeli; dekoratif görselin boş alt metni geçerlidir.','Bilgilendirici görsele açıklayıcı alternatif metin ekleyin; boş alt metni otomatik doldurmayın.',doc+'appearance/google-images');
 const viewport=document.querySelector('meta[name="viewport"]')?.getAttribute('content')||'';
 add('mobile-viewport',/width\s*=\s*device-width/i.test(viewport)?'pass':'fail',{viewport},'Mobil ekran genişliği bildirimi; tek başına mobil kullanılabilirlik testi değildir.','Dar ekran, yakınlaştırma ve dokunma hedeflerini tarayıcıda test edin.','https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/meta/name/viewport');
 const insecure=[];for(const el of document.querySelectorAll('img[src],script[src],link[href],iframe[src]')){const value=el.getAttribute('src')||el.getAttribute('href')||'';if(/^http:\/\//i.test(value))insecure.push(value.split('?')[0].slice(0,200));}
 add('insecure-resources',insecure.length?'fail':'pass',{count:insecure.length,samples:insecure.slice(0,5)},'HTTPS sayfadaki açık HTTP kaynakları tarayıcıda engellenebilir veya yükseltilebilir.','Kaynak adreslerini HTTPS yapın ve tarayıcı konsolunu kontrol edin.','https://developer.mozilla.org/en-US/docs/Web/Security/Mixed_content');
 const ids=new Set([...document.querySelectorAll('[id]')].map(e=>e.id));const named=new Set([...document.querySelectorAll('a[name]')].map(e=>e.getAttribute('name')));const missingFragments=[];
 for(const a of document.querySelectorAll('a[href]')){const href=a.getAttribute('href');if(!href?.startsWith('#')||href==='#')continue;try{const id=decodeURIComponent(href.slice(1));if(!ids.has(id)&&!named.has(id))missingFragments.push(id);}catch{missingFragments.push(href.slice(1));}}
 add('local-fragments',missingFragments.length?'fail':'pass',{missing:[...new Set(missingFragments)].slice(0,20)},'Kaynak HTML’de hedefi olmayan sayfa içi bağlantılar. JavaScript ile üretilen hedefler ayrıca incelenmeli.','Bağlantıya tıklayarak doğru bölüme gidildiğini doğrulayın.',doc+'crawling-indexing/links-crawlable');
 const robots=[...document.querySelectorAll('meta')].filter(m=>['robots','googlebot'].includes(m.getAttribute('name')?.toLowerCase())).map(m=>m.getAttribute('content')||'').join(',');
 const content=(document.querySelector('main')||document.querySelector('article'))?.cloneNode(true);
 content?.querySelectorAll('script,style,nav,header,footer').forEach(e=>e.remove());
 return {url,title:text(document.querySelector('title')?.textContent),description:text(document.querySelector('meta[name="description"]')?.getAttribute('content')),content:text(content?.textContent),canonicalUrl,indexable:!/(\bnoindex\b|\bnone\b)/i.test(robots),checks};
}
export function comparePages(pages){
 const unique=new Map();for(const p of pages){if(unique.has(p.url))throw Error('Aynı URL iki kez seçilemez.');unique.set(p.url,p);}
 const candidates=pages.filter(p=>p.indexable&&(!p.canonicalUrl||p.canonicalUrl===p.url));const findings=[];
 for(const [field,rule] of [['title','duplicate-title'],['description','duplicate-description'],['content','duplicate-main-content']]){
  const groups=new Map();for(const p of candidates){const key=text(p[field]);if(!key||(field==='content'&&key.length<100))continue;groups.set(key,[...(groups.get(key)||[]),p.url]);}
  for(const urls of groups.values())if(urls.length>1)findings.push({rule,result:'review_required',urls,explanation:'Seçilen, meta noindex olmayan ve başka URL’ye canonical vermeyen sayfalarda aynı metin bulundu. HTTP başlıkları ve Google dizini bu dosya analizinde ölçülmez.',verify:'Şube içeriğinin özgünlüğünü ve canonical kararını inceleyin; otomatik silme veya yönlendirme yapmayın.',source:doc+'crawling-indexing/consolidate-duplicate-urls'});
 }
 return findings;
}
