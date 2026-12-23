import {withSeoEnhancements} from './seo-live-enhancements.mjs';
import {formatHomeInfo,customerReviews} from './home-experience.mjs';
import {appointmentForm,franchiseForm,reportForm} from './forms.mjs';
import {variants} from './kiyi.mjs';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';
const src=path.dirname(fileURLToPath(import.meta.url));
const out=path.resolve(src,fs.existsSync(path.join(src,'../dist/ui.js'))?'../dist':'../v2');
// Invalidate the same assets on every route, including old bookmarks.
const versionOf=name=>createHash('sha256').update(fs.readFileSync(path.join(out,name))).digest('hex').slice(0,12);
const paletteRevision='?v='+createHash('sha256').update(['design.css','portal.css','kiyi.css','inner.css','render.js','theme.js','ui.js','forms.js','config.js','support.js','support.css'].map(versionOf).join('')).digest('hex').slice(0,14);
const get=p=>fs.readFileSync(path.join(src,p),'utf8');
const json=p=>JSON.parse(get(p));
const put=(name,content)=>{const target=path.resolve(out,name);if(!target.startsWith(out+path.sep))throw Error('Invalid target');fs.mkdirSync(path.dirname(target),{recursive:true});fs.writeFileSync(target,content)};
const {frontPosts,h,route,slug,detail,schema,cards,lineup,paragraphs}=await import(pathToFileURL(path.join(out,'render.js')).href);
const cfg=fs.readFileSync(path.join(out,'config.js'),'utf8');
const api=cfg.match(/api:"([^"]+)"/)[1];
const production=process.argv.includes('--production');
if(production && out.endsWith('/v2'))throw Error('GitHub Pages test dizininde indeksleme açılamaz. Ayrı bir dist dizininde derleyin.');
const live=process.argv.includes('--refresh');
const rawItems=live?(await (await fetch(api+'/content',{signal:AbortSignal.timeout(45000)})).json()).items:json('data/baseline.json');
if(!Array.isArray(rawItems))throw Error('Yayın API yanıtı geçersiz.');
const archive=json('data/archive.json'),corp=json('data/pages.json');
const migrated=json('data/migrated.json');
const localImage=u=>{if(!u)return '';if(u.startsWith('assets/'))return u;try{return migrated.assets[new URL(u,'https://ototr.com/').pathname]||''}catch{return ''}};
const localize=i=>{const d={...i.details,...(migrated.branches[i.slug]||{})};for(const k of ['image','shareImage','contentImage'])d[k]=localImage(d[k]);if(d.gallery)d.gallery=d.gallery.split('\n').map(r=>{const [u,a]=r.split('|');return localImage(u.trim())+'|'+(a||'')}).filter(r=>!r.startsWith('|')).join('\n');return {...i,details:d}};
const items=[...rawItems.map(localize),...migrated.posts.filter(p=>!rawItems.some(x=>x.slug===p.slug))];
const origin='https://ototr.com/',assetOrigin=production?origin:'https://samivolkan.github.io/Ototr/web-arayuz/dist/',art=items.filter(x=>x.kind==='blog'&&!x.migrated),branches=items.filter(x=>x.kind==='branch');
const importedSection=(id,body)=>'<section id="'+id+'" class="wrap inside article imported-section">'+body+'</section>';
const archivePosts=migrated.posts;
if(!branches.length)throw Error('Yayınlanmış şube bulunamadı.');
const known=new Set(items.map(route));
if(known.size!==items.length)throw Error('Aynı kalıcı adresi kullanan iki yayın var.');
const raw=get('design/home.tpl');
const prev = fs.existsSync(path.join(out,'index.html'))?fs.readFileSync(path.join(out,'index.html'),'utf8'):'';
const priorRoutes=JSON.parse(prev.match(/<script id="public-data" type="application\/json">([\s\S]*?)<\/script>/)?.[1]||'{}').routes||[];
function retired(list){
 const all=new Set(list);
 for(const key of list)if(key.endsWith('/oto-ekspertiz'))all.add(key.split('/')[0]+'/oto-ekspertiz');
 return all;
}
const top=raw.split('<body id="anasayfa">')[1].split('<main id="icerik">')[0];
const bottom=raw.slice(raw.indexOf('<footer'),raw.indexOf('</body>'));
const core=raw.split('<main id="icerik">')[1].split('</main>')[0];
function section(id){
 const pos=core.indexOf('id="'+id+'"');
 if(pos<0)throw Error(id);
 return core.slice(core.lastIndexOf('<section',pos),core.indexOf('</section>',pos)+10);
}
const baseTags={'@context':'https://schema.org','@type':'Organization','@id':origin+'#ototr',name:'OtoTR Ekspertiz',url:origin,telephone:'+905527415143',logo:assetOrigin+'assets/ototr-logo.svg',email:'info@ototr.com',sameAs:['https://www.instagram.com/ototr.ekspertiz/','https://www.facebook.com/ototr','https://www.linkedin.com/company/ototr']};
const ld=o=>JSON.stringify(o).replaceAll('<','\\u003c');
const title=(t,desc)=>`<div class="inner-hero"><div class="inside wrap page-title"><nav class="crumb" aria-label="Sayfa konumu"><a href="./">Ana Sayfa</a><span aria-hidden="true">/</span><span>${h(t)}</span></nav><h1>${h(t)}</h1><p class="intro">${h(desc)}</p></div></div>`;
const primary=(group,btn)=>`<button class="btn primary" data-panel="${group}">${btn}</button>`;
const placeList=`<div class="lineup wrap">${lineup(items,'',known)}</div>`;
const compactPlaces='<div class="wrap morelinks service-branches">'+branches.map(b=>'<a href="'+route(b)+'/">'+h(b.details.city)+' · '+h(b.details.district)+'</a>').join('')+'</div>';
const frontNews=`<section class="wrap block headlines"><div class="section-top"><div><div class="kicker"><span class="stripes"></span>OtoTR Blog</div><h2>Ekspertiz rehberi</h2></div><a class="btn secondary compact" href="blog/">Tüm Yazılar</a></div><div id="news" class="stories">${cards(frontPosts(art),'',known)}</div></section>`;
const pricing=`<div class="package-overview">${[['Temel','6.500','Kaporta ve boya, motor, mekanik ve OBD taraması'],['Uzman','7.500','Fren, süspansiyon, airbag ve kilometre kontrolü'],['Dolu Dolu','12.500','Motor aşınma, mor ışık, duman testi ve Tramer 360'],['360 Güvence','17.500','Uygun araçlar için 7 gün veya 1.000 km geri alım güvencesi']].map(([t,p,d])=>`<div><div class="package-summary-line"><b>${t}</b>${t==='Dolu Dolu'?'<span class="popular-badge">En Çok Tercih Edilen</span>':''}<b class="rate">${p} TL</b></div><p>${d}</p></div>`).join('')}</div>`;
const branchFallback=branches.map(b=>'<a class="select-row" href="'+route(b)+'/"><span class="copy">'+h(b.details.district)+'<small>'+h(b.details.city)+'</small></span><span class="text-action">Şubeyi incele</span></a>').join('');
const home=core.replace('<div id="branch-list" role="group" aria-label="Şubeler"></div>','<div id="branch-list" role="group" aria-label="Şubeler">'+branchFallback+'</div>').replace('<section id="franchise"',frontNews+'<section id="franchise"')+importedSection('uzmanlik-rehberi',formatHomeInfo(migrated.pages['home-info']))+customerReviews();
const phoneBar=`<nav class="dock" aria-label="Hızlı iletişim">
 <button data-panel="book"><i data-i="calendar"></i>Randevu</button>
 <a class="drive" href="subeler/" rel="noopener noreferrer"><i data-i="pin"></i><span class="drive-label">Şubeler</span></a>
 <a class="dial" href="tel:+905527415143"><i data-i="phone"></i><span class="docklabel">Ara</span></a>
 <a class="chat" href="https://wa.me/905527415143" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true"><path d="M21.5 11.8A9.4 9.4 0 0 1 7.7 20L2 21.5l1.5-5.4a9.4 9.4 0 1 1 18-4.3Z"/><path fill="currentColor" stroke="none" d="M8.7 6.9c-.4 0-.7.1-1 .5-.5.5-1 1.2-1 2.3 0 1.1.8 2.7 2.8 4.7 1.8 1.7 4.2 2.8 5.4 2.4 1.2-.3 2.1-1.2 2.1-2.2 0-.3-.1-.4-.4-.6l-2-1c-.3-.1-.5-.1-.7.2l-.9 1.1c-.2.3-.5.2-.7.1a8.5 8.5 0 0 1-3.1-2.9c-.2-.3-.1-.5.1-.7l.7-.9c.1-.1.2-.4 0-.7l-.8-1.9c-.1-.3-.2-.4-.5-.4Z"/></svg>WhatsApp</a>
</nav>`;
const urls=new Set();
function generate(routePath,t,desc,main,extra={}){
 main=withSeoEnhancements(routePath,main);
 if(urls.has(routePath))throw Error('Duplicate URL '+routePath);
 const base=routePath?'../'.repeat(routePath.split('/').length):'./';
 const patch=s=>s.replace(/(href|src)="(?!https?:|tel:|mailto:|#|\.\.\/)([^"]+)"/g,(_,attr,p)=>attr+'="'+(p==='./'?base:base+p)+'"');
 let nav=patch(top),foot=patch(bottom);
 if(!routePath)foot=foot.replace('Çerez Politikası</a>','Çerez Politikası</a><a href="./llms.txt">Site rehberi (llms.txt)</a>');
 if(routePath){
  const moves={anasayfa:'',subeler:'subeler/',paketler:'paketler/',franchise:'franchise/',sorular:'sss/',iletisim:'iletisim/'};
  const moved=s=>s.replaceAll(' aria-current="page"','').replace(/href="#([a-z]+)"/g,(v,id)=>id in moves?'href="'+base+moves[id]+'"':v);
  nav=moved(nav);foot=moved(foot);
  const segment=routePath.split('/')[0];
  const tab=extra.record?.kind==='branch'?'subeler':segment;
  if(['paketler','franchise','subeler','blog'].includes(tab))nav=nav.replace('href="'+base+tab+'/"','href="'+base+tab+'/" aria-current="page"');
 }
 const canonical=origin+routePath;
 const record=extra.record;
 const state={path:routePath,routes:[...known],assets:migrated.assets,items:items.map(({html,...i})=>i.kind==='branch'?{...i,body:''}:{...i,body:'',details:{noindex:i.details.noindex,author:i.details.author,category:i.details.category,featured:i.details.featured,image:i.details.image,alt:i.details.alt}}),kind:record?.kind,key:record?.slug,branch:record?.scope?Number(branches.find(b=>b.slug===record.scope)?.details.bookingId):null};
 const image=new URL(record?.details.shareImage||record?.details.image||'assets/hero.webp',assetOrigin).href;
 const noindex=!production||routePath==='yayin'||record?.details.noindex===true;
 const graph=record?schema(record,origin,assetOrigin):routePath?{'@context':'https://schema.org','@type':routePath==='blog'?'CollectionPage':routePath==='iletisim'?'ContactPage':routePath==='kurumsal'?'AboutPage':'WebPage',name:t,description:desc,url:canonical,publisher:{'@id':origin+'#ototr'}}:baseTags;
 const trail=[['Ana Sayfa',origin]];
 if(record?.kind==='branch')trail.push(['Şubeler',origin+'subeler'],[record.details.city,origin+slug(record.details.city)+'/oto-ekspertiz']);
 else if(record?.kind==='blog'||routePath.startsWith('blog/kategori/'))trail.push(['Blog',origin+'blog']);
 if(routePath)trail.push([record?.title||t,canonical]);
 const crumb=routePath?{'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:trail.map(([name,item],i)=>({'@type':'ListItem',position:i+1,name,item}))}:null;
 const scoped=branches.find(b=>b.slug===record?.scope);
 let bar=scoped?phoneBar.replace('tel:+905527415143','tel:+90'+scoped.details.phone.replace(/[^0-9]/g,'').slice(-10)).replace('wa.me/905527415143','wa.me/90'+scoped.details.whatsapp.replace(/[^0-9]/g,'').slice(-10)):phoneBar;
 if(!routePath)bar=bar.replace('href="subeler/"','href="#subeler"').replace('https://wa.me/905527415143','https://wa.me/905527415143?text='+encodeURIComponent('Merhabalar, şubenizin konumunu alabilir miyim?'));
 if(record?.kind==='branch'&&scoped)bar=bar.replace('href="subeler/"','href="'+h(scoped.details.mapsUrl)+'" target="_blank"').replace('class="drive-label">Şubeler','class="drive-label">Yol Tarifi');
 if(routePath){
  const labels={paketler:'Ekspertiz Paketleri',subeler:'Şubeler',franchise:'Franchise',sss:'Sık Sorulan Sorular',blog:'OtoTR Blog',yayin:'OtoTR Yayınları'};
  const pageLabel=labels[routePath]||record?.title||main.match(/<h1[^>]*>([^<]+)<\/h1>/)?.[1]||t.split(' | ')[0];
  const parentTrail=trail.slice(1,-1);
  const breadcrumb='<nav class="wrap page-breadcrumb crumb" aria-label="Sayfa konumu"><a href="./">Ana Sayfa</a>'+parentTrail.map(([name,url])=>'<span aria-hidden="true">/</span><a href="'+h(url.slice(origin.length))+'/">'+h(name)+'</a>').join('')+'<span aria-hidden="true">/</span><span aria-current="page">'+h(pageLabel)+'</span></nav>';
  main=main.replace(/<nav class="crumb"[^>]*>[\s\S]*?<\/nav>/g,'').replace(/<div class="crumb"[^>]*>[\s\S]*?<\/div>/g,'');
  const primaryTitle=main.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]||h(pageLabel);
  // All inner routes use the same heading row; keep introductions in the body.
  const intro=main.match(/^<div class="inner-hero">[\s\S]*?<p class="intro">([\s\S]*?)<\/p>/)?.[1];
  if(main.startsWith('<div class="inner-hero">'))main=main.replace(/^<div class="inner-hero">[\s\S]*?<\/div><\/div>/,'');
  else main=main.replace(/<h1[^>]*>[\s\S]*?<\/h1>/,'');
  if(routePath==='subeler')main=main.replace(/<div class="section-top">[\s\S]*?<\/div>\s*<\/div>/,'');
  if(routePath==='paketler')main=main.replace('<div></div>','');
  if(routePath==='franchise')main=main.replace(/<div class="kicker">[\s\S]*?<\/div>/,'');
  if(record)main=main.replace(/<div class="kicker">[\s\S]*?<\/div>/,'');
  main=breadcrumb+'<div class="wrap shared-page-heading"><h1>'+primaryTitle+'</h1>'+(intro?'<p class="intro">'+intro+'</p>':'')+'</div>'+main;

 }
 const page=`<!doctype html>
<html lang="tr" data-tone="gumus"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="img-src 'self' data: blob:; font-src 'self'"><meta name="theme-color" content="#ffffff"><meta name="referrer" content="strict-origin-when-cross-origin">
<title>${h(t)}</title><meta name="description" content="${h(desc)}">
<meta name="robots" content="${noindex?'noindex,follow,noarchive':'index,follow,max-image-preview:large'}">
${routePath==='yayin'?'':'<link rel="canonical" href="'+canonical+'">'}
<meta property="og:site_name" content="OtoTR Ekspertiz"><meta property="og:locale" content="tr_TR">
<meta property="og:type" content="${record?.kind==='blog'?'article':'website'}"><meta property="og:url" content="${canonical}"><meta property="og:title" content="${h(t)}"><meta property="og:description" content="${h(desc)}"><meta property="og:image" content="${h(image)}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="${base}assets/favicon.svg">
<link rel="preload" as="font" href="${base}assets/Inter-2.woff2" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}assets/fonts.css"><link rel="stylesheet" href="${base}design.css${paletteRevision}"><link rel="stylesheet" href="${base}portal.css${paletteRevision}">
<script type="application/ld+json" id="record-schema">${ld(graph)}</script>
${crumb?'<script type="application/ld+json">'+ld(crumb)+'</script>':''}
<script src="${base}config.js" defer></script><script type="module" src="${base}ui.js${paletteRevision}"></script><link rel="stylesheet" href="${base}support.css${paletteRevision}"><script type="module" src="${base}support.js${paletteRevision}"></script></head>
<body id="anasayfa" data-root="${base}" data-view="${routePath?'inside':'home'}" data-page="${h(routePath)}" data-kind="${record?.kind||''}">
${nav}<main id="icerik">${patch(main)}</main>${patch(bar)}${foot}
<script id="public-data" type="application/json">${ld(state)}</script></body></html>`;
 const file=(routePath?routePath+'/':'')+'index.html';
 const {classic,coast}=variants(page,base,routePath,paletteRevision);
 put(file,classic);
 if(!production)put('kiyi/'+file,coast);
 urls.add(routePath)
}
generate('','OtoTR Oto Ekspertiz | Paketler, Randevu ve Online Rapor','OtoTR oto ekspertiz paketlerini ve fiyatlarını karşılaştırın. Şubenizden randevu alın, raporunuza QR kodla erişin veya franchise başvurusu yapın.',home.replace('Tarafsız Rapor,<br>', '<span class="sr-only">OtoTR Oto Ekspertiz. </span>Tarafsız Rapor,<br>').replace('aria-label="Paket seçin" role="group"></div>', 'aria-label="Paket seçin" role="group">'+pricing+'</div>'));
for(const x of items)generate(route(x),x.details.seoTitle||x.title+' | OtoTR Ekspertiz',x.details.seoDescription||x.summary,`<div id="publication" data-updated="${x.updated_at}">${detail(x,items,'',known)}</div>`,{record:x});
generate('yayin','OtoTR Yayınları','OtoTR şube bilgileri ve ekspertiz rehberleri.','<div id="publication"><div class="wrap inside"><h1>OtoTR yayınları</h1><div class="morelinks"><a href="blog/">Tüm yazılar</a><a href="subeler/">Şubeler</a></div></div></div>');
for(const p of corp){
 const article=migrated.pages[p.slug]||p.sections.map(s=>'<h2>'+h(s.title)+'</h2>'+paragraphs(s.body)).join('');
 generate(p.slug,p.title+' | OtoTR Ekspertiz',p.description,title(p.title,p.description)+(p.slug==='geri-alim-garantisi'?'<div class="wrap guarantee-facts"><div><b>7 gün</b><span>Bildirim süresi</span></div><div><b>1.000 km</b><span>Kullanım sınırı</span></div><div><b>24 saat</b><span>Noter satışına kadar</span></div><div><b>360 Güvence</b><span>Geçerli paket</span></div></div><div class="wrap morelinks guarantee-links"><a class="btn primary" href="randevu/?paket=3">Randevu Al</a><a class="btn secondary" href="#sartlar">Kapsam ve şartlar</a></div>':'')+`<div class="wrap info-layout corp"><article class="article" id="${p.slug==='geri-alim-garantisi'?'sartlar':'kurumsal-metin'}">${article}${p.slug==='cerez-politikasi'?'<button id="forget" class="btn secondary compact">Tasarım ve renk tercihini sıfırla</button>':''}</article><aside class="office"><h2>Kurumsal</h2>${corp.filter(q=>q!==p).map(q=>'<a href="'+q.slug+'/">'+h(q.title)+'</a>').join('')}<a href="iletisim/">İletişim</a></aside></div>`)
}
const blogSearch='<div class="searchbox"><i data-i="search"></i><input type="search" id="query-blog" placeholder="Yazılarda ara" aria-label="Yazılarda ara"><span id="story-count" role="status"></span></div>';
const oldLinks=posts=>cards(posts,'',known,'',true);
const groups=new Map(archive.map(x=>[x.categorySlug,x.category]));
const nav=Array.from(groups).map(([s,t])=>'<a href="blog/kategori/'+s+'/">'+h(t)+'</a>').join('');
generate('blog','Oto Ekspertiz Blogu ve Şube Rehberleri | OtoTR','İkinci el araç alımında boya, mekanik ve arıza taraması konularını keşfedin. OtoTR genel merkezinden ve şubelerinden güncel rehberleri okuyun.',title('OtoTR Blog','Araç alımından rapor teslimine kadar uzmanların yanıtlarını ve şubelerden yerel bilgileri okuyun.')+`<div class="wrap blog-index"><div class="blog-tools"><nav class="morelinks category-links" aria-label="Blog kategorileri"><a href="blog/" aria-current="page">Tüm yazılar</a>${nav}</nav>${blogSearch}</div><section class="blog-section"><h2>Güncel rehberler</h2><div id="news" class="stories editorial-grid">${cards(art,'',known,'',true)}</div></section><section class="blog-section"><div class="section-top"><h2>OtoTR arşivi</h2><a class="text-action" href="yazar/esat-dereligil/">Esat Dereligil’in yazıları</a></div><div class="stories archive-grid">${oldLinks(archivePosts)}</div></section></div>`);
for(const [s,t] of groups)generate('blog/kategori/'+s,t+' | OtoTR Blog',t+' kategorisinde ikinci el araç, ekspertiz ve araç alım rehberleri.',title(t,'OtoTR Blog')+'<div class="wrap stories archive archive-grid">'+oldLinks(archivePosts.filter(p=>p.details.categorySlug===s))+'</div>');
generate('yazar/esat-dereligil','Esat Dereligil | OtoTR Blog','OtoTR Blog üzerinde Esat Dereligil imzasıyla yayımlanan yazıları inceleyin.',title('Esat Dereligil','OtoTR Blog yazıları') + importedSection('yazar-bilgisi',migrated.pages['yazar/esat-dereligil'])+'<div class="wrap stories archive archive-grid">'+oldLinks(archivePosts.filter(p=>/dereligil/i.test(p.details.author)))+'</div>');
const cityGuide=markup=>markup.replace(/<div class="import-table-wrap">[\s\S]*?<\/table>\s*<\/div>/,'').replace('Aşağıdaki tablo üç bilgiyi yan yana gösterir.','Yukarıda her şubenin adresi, çalışma saatleri ve telefonu yer alır.');
for(const city of new Set(branches.map(x=>x.details.city))){
 const group=branches.filter(x=>x.details.city===city);
 generate(slug(city)+'/oto-ekspertiz',city+' Oto Ekspertiz Şubeleri | OtoTR',city+' OtoTR şubelerinin telefon, konum ve randevu seçenekleri. '+group.map(x=>x.details.district).join(', ')+' için adres ve çalışma saatlerini inceleyin.',title(city+' oto ekspertiz',group.map(x=>x.details.district).join(' ve ')+' için yol tarifi, telefon ve randevu bilgileri.')+'<div class="wrap lineup archive" data-city="'+slug(city)+'">'+lineup(group,'',known,true)+'</div>'+importedSection('bolge-rehberi',cityGuide(migrated.pages[slug(city)+'/oto-ekspertiz']||'')))
}
generate('subeler','Oto Ekspertiz Şubeleri ve Yol Tarifi | OtoTR','Şehir ve ilçenize göre en yakın OtoTR şubesini bulun. Telefon, WhatsApp, çalışma saatleri, konum ve randevu bilgilerine ulaşın.',section('subeler').replace('<h2>Size en yakın OtoTR</h2>','<h1>OtoTR şubeleri</h1>').replace('<div id="branch-list" role="group" aria-label="Şubeler"></div>','<div id="branch-list" role="group" aria-label="Şubeler">'+branchFallback+'</div>')+'<div class="wrap morelinks cities">'+[...new Set(branches.map(i=>i.details.city))].map(c=>'<a href="'+slug(c)+'/oto-ekspertiz/">'+h(c)+' oto ekspertiz</a>').join('')+'</div>');
generate('paketler','Oto Ekspertiz Paketleri ve Fiyatları | OtoTR','Temel, Uzman, Dolu Dolu ve OtoTR 360 Güvence paketlerinde yer alan testleri, KDV dahil fiyatları ve tahmini süreleri karşılaştırın.',section('paketler').replace('<h2>Ekspertiz Paketleri</h2>','<h1>Ekspertiz Paketleri</h1>').replace('aria-label="Paket seçin" role="group"></div>', 'aria-label="Paket seçin" role="group">'+pricing+'</div>')+importedSection('karsilastir',migrated.pages.paketler)+'<div class="wrap morelinks cities"><a href="geri-alim-garantisi/">Geri alım koşulları</a><a href="randevu/">Randevu talebi</a></div>');
generate('franchise','Oto Ekspertiz Franchise Başvurusu | OtoTR','OtoTR şubesi açmak için yer, ekip, teknik koşullar ve franchise başvuru adımlarını inceleyin.',section('franchise').replace('<h2>Kendi OtoTR şubenizi açın.</h2>','<h1>Kendi OtoTR şubenizi açın.</h1>')+importedSection('franchise-bilgi',migrated.pages.franchise)+franchiseForm());
generate('sss','Oto Ekspertiz Hakkında Sık Sorulan Sorular | OtoTR','Oto ekspertiz randevusu, araç hazırlığı, rapor erişimi, geri alım güvencesi ve franchise başvurusuna dair soruların yanıtlarını okuyun.',title('Sık Sorulan Sorular','Oto ekspertiz, rapor, randevu ve güvence hakkında bilgi.')+importedSection('sorular',migrated.pages.sss));
for(const [p,t,desc,action] of [
 ['randevu','Oto ekspertiz randevusu','Şubeyi ve paketi seçin. Randevu talebinizi ilgili şubeye iletin; tarih ve saat şubenizce onaylanır.','<a class="btn secondary" href="subeler/">Şube telefonları ve WhatsApp</a>'],
 ['rapor-sorgula','Online ekspertiz raporu','Raporunuzu kişisel bağlantınız veya QR kodunuzla açın. Plaka ve rapor numarası ile yalnızca teknik özeti doğrulayabilirsiniz.',primary('report','Online Rapor')],
 ['iletisim','OtoTR iletişim','Randevu ve rapor desteği için şubenize, öneri ve şikâyetleriniz için genel merkeze ulaşın. Hafta içi 08.30–18.30 arasında bize ulaşabilirsiniz.','<a href="tel:+905527415143" class="btn primary"><i data-i="phone"></i>0552 741 51 43</a><a href="https://wa.me/905527415143" class="btn secondary">WhatsApp</a><a href="mailto:info@ototr.com">info@ototr.com</a><a href="mailto:info@ototr.com?subject=OtoTR%20Öneri%20ve%20Şikâyet">Öneri ve şikâyet gönder</a>']
])generate(p,t+' | OtoTR',desc,title(t,desc)+(p==='randevu'?appointmentForm(branches):p==='rapor-sorgula'?reportForm():'')+'<div class="wrap service-actions"><div class="service-card"><h2>'+({randevu:'Şubenizle iletişime geçin','rapor-sorgula':'Raporunuza erişin',iletisim:'Genel merkez'}[p])+'</h2><div class="morelinks">'+action+'</div></div><h2>Şubelerimiz</h2></div>'+(p==='iletisim'?placeList:compactPlaces)+'<div class="wrap morelinks cities"><a href="subeler/">Tüm şubeler</a><a href="paketler/">Paketler</a></div>');
const privateRoutes=new Set(items.filter(x=>x.details.noindex).map(route));
const canonicalList=[...urls].filter(p=>p!=='yayin'&&!privateRoutes.has(p)).map(p=>origin+p).concat(archive.map(p=>p.source));
const unique=[...new Set(canonicalList)];
const sitemap='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'+unique.map(url=>'<url><loc>'+h(url)+'</loc></url>').join('\n')+'</urlset>';
put(production?'sitemap.xml':'sitemap-production.xml',sitemap);
put('llms.txt',fs.readFileSync(path.join(src,'llms.txt'),'utf8'));
put('robots.txt',production?'User-agent: *\nAllow: /\nDisallow: /yonetim/\nSitemap: '+origin+'sitemap.xml\n':'User-agent: *\nAllow: /\n# Review build. Each document explicitly sets noindex.\n');
// Only remove generated pages previously listed by this builder. Keep unrelated assets and source.
for(const key of retired(priorRoutes)){
 if(urls.has(key)||!/^([a-z0-9-]+\/){1,2}[a-z0-9-]+$/.test(key))continue;
 for(const folder of ['','kiyi']){
  const old=path.resolve(out,folder,key,'index.html');
  if(fs.existsSync(old)&&fs.readFileSync(old,'utf8').includes('id="public-data"'))fs.unlinkSync(old);
 }
}
if(live)fs.writeFileSync(path.join(src,'data/baseline.json'),JSON.stringify(rawItems,null,2)+'\n');
console.log('HTML',urls.size,'Canonical inventory',unique.length,production?'production':'preview / noindex');

