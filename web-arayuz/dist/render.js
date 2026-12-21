export const h=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const slug=s=>String(s||'').toLocaleLowerCase('tr').replaceAll('ı','i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const mobile=s=>'90'+String(s).replace(/\D/g,'').slice(-10);
export function route(i){
 return i.kind==='blog'?'blog/'+slug(i.slug):slug(i.details.city)+'/'+slug(i.details.district)+'/oto-ekspertiz';
}
export function href(i,root,known){
 return root+(known.has(route(i))?route(i)+'/':'yayin/?tur='+i.kind+'&amp;slug='+slug(i.slug));
}
export function paragraphs(body){
 return String(body||'').split(/\n\s*\n/).filter(Boolean).map(x=>x.startsWith('## ')?'<h2>'+h(x.slice(3))+'</h2>':'<p>'+h(x).replaceAll('\n','<br>')+'</p>').join('');
}
const asset=(src,files)=>src?.startsWith("assets/")?files+src:(src||"");
const imported=(markup,base,files)=>String(markup||"").replace(/(href|src)="(?!https?:|tel:|mailto:|#|\.\.\/)([^"]+)"/g,(_,attr,p)=>attr+'="'+(p==='./'?base||'./':p.startsWith('assets/')?files+p:base+p)+'"');
const figure=(src,alt)=>src?`<figure><img src="${h(src)}" alt="${h(alt)}" width="1000" height="560" loading="lazy"></figure>`:'';
const pairs=text=>String(text||'').split('\n').filter(x=>x.includes('|')).map(x=>x.split('|').map(h));
function questions(d){return pairs(d.questions).map(([q,...a])=>`<details><summary>${q}</summary><p>${a.join(' ')}</p></details>`).join('')}
export const phone=s=>'tel:+'+mobile(s);
export const wa=s=>'https://wa.me/'+mobile(s);
export const branchData=x=>{let d=x.details;return {id:+d.bookingId,city:d.city,town:d.district,address:d.address,phone:d.phone,wa:d.whatsapp,map:d.mapsUrl,lat:+d.lat,lon:+d.lon,hours:d.weekdays,weekend:'Cumartesi '+d.saturday+' · Pazar '+d.sunday,slug:x.slug}};
export function lineup(rows,base,known,full=false){
 return rows.filter(x=>x.kind==='branch').map(x=>`<article class="station"><div class="station-header"><b><a href="${href(x,base,known)}">${h(x.details.city)} · ${h(x.details.district)}</a></b><a class="station-detail" href="${href(x,base,known)}">Şubeyi incele</a></div>${full?'<div class="station-facts"><p>'+h(x.details.address)+'</p><p>Hafta içi: '+h(x.details.weekdays)+'<br>Cumartesi: '+h(x.details.saturday)+' · Pazar: '+h(x.details.sunday)+'</p></div>':''}<div class="station-actions"><a class="station-call" href="${phone(x.details.phone)}" aria-label="${h(x.details.district)} şubesini ara, ${h(x.details.phone)}"><span>${h(x.details.phone)}</span></a><a class="station-map" href="${h(x.details.mapsUrl)}" target="_blank" rel="noopener noreferrer" aria-label="${h(x.details.district)} şubesinin konumunu aç">Konum</a></div></article>`).join('');
}
const editorialImage=(p,files)=>asset(p.details.image,files)||files+'assets/'+(/nilufer/.test(p.slug)?'nilufer.webp':/inegol/.test(p.slug)?'kiyi.webp':/gebze/.test(p.slug)?'hero.webp':/rapor/i.test(p.details.category)?'rapor.jpg':/paket/i.test(p.details.category)?'c1.webp':/randevu/i.test(p.details.category)?'hero.webp':'c1.webp');
export function cards(posts,base,known,files=base,editorial=false){
 return posts.map(p=>`<a class="story${editorial?' editorial-story':''}" href="${href(p,base,known)}">${editorial?figure(editorialImage(p,files),p.details.image?p.details.alt:''):figure(asset(p.details.image,files),p.details.alt)}<span>${h(p.details.category)} · ${h(p.details.author)}</span><h3>${h(p.title)}</h3><p>${h(p.summary)}</p><strong class="story-read-button">Yazıyı oku</strong></a>`).join('')||'<p>Henüz yayımlanmış yazı yok.</p>';
}
export function contact(b){
 const d=b.details;
 return `<aside class="office"><span class="kicker">${h(d.district)} ŞUBESİ</span><h2>Şubeye ulaşın</h2><p>${h(d.address)}</p><a class="num" href="${phone(d.phone)}">${h(d.phone)}</a>
 ${d.secondPhone?'<a class="num" href="'+phone(d.secondPhone)+'">'+h(d.secondPhone)+'</a>':''}
 <dl><dt>Hafta içi</dt><dd>${h(d.weekdays)}</dd><dt>Cumartesi</dt><dd>${h(d.saturday)}</dd><dt>Pazar</dt><dd>${h(d.sunday)}</dd></dl>${d.notice?'<p><strong>'+h(d.notice)+'</strong></p>':''}
 <button class="btn primary" data-panel="book" data-location="${+d.bookingId}">Randevu Al</button>
 <div><a class="btn secondary compact" href="${h(d.mapsUrl)}" target="_blank" rel="noopener noreferrer">Yol Tarifi</a>
 <a href="${wa(d.whatsapp)}" target="_blank" rel="noopener noreferrer">WhatsApp</a></div></aside>`
}
export function detail(x,rows,base,known,files=base){
 const d=x.details,isBranch=x.kind==='branch',b=isBranch?x:rows.find(i=>i.kind==='branch'&&i.slug===x.scope);
 const local=rows.filter(i=>i.kind==='blog'&&i.scope===x.scope&&i.slug!==x.slug);
 const links=local.concat(rows.filter(i=>i.kind==='blog'&&!i.scope&&i.slug!==x.slug&&!local.includes(i))).slice(0,3);
 const other=b&&!isBranch?`<a class="text-action" href="${href(b,base,known)}">${h(b.title)}</a>`:'';
 const img=asset(d.image,files)||(!isBranch?editorialImage(x,files):'');
 const stamp=d.publishAt?d.publishAt+':00+03:00':x.created_at||x.updated_at;
 const date=stamp?new Date(stamp).toLocaleDateString('tr-TR',{day:'numeric',month:'long',year:'numeric',timeZone:'Europe/Istanbul'}):'';
 return `<div class="wrap inside publication-layout">
 <div class="info-layout"><article class="article publication-article">
 <div class="kicker"><span class="stripes"></span>${isBranch?'OtoTR Ekspertiz':h(d.category)}</div>
 <h1>${h(x.title)}</h1>${isBranch?'':'<div class="byline">'+h(d.author)+(date?' · '+date:'')+'</div>'}
 <p class="intro">${h(d.intro||x.summary)}</p>${figure(img,d.alt)}${x.scope&&x.kind==='branch'&&/temsili/i.test(d.alt||'')?'<p class="subnote">'+h(d.alt)+'</p>':''}${x.html?imported(x.html,base,files):paragraphs(x.body)}
 ${d.contentImage?figure(asset(d.contentImage,files),d.caption)+'<p class="subnote">'+h(d.caption)+'</p>':''}
 ${d.services?'<h2>Kontrol kapsamı</h2><p>'+h(d.services)+'</p>':''}
 ${d.facilities?'<h2>Şube olanakları</h2>'+paragraphs(d.facilities):''}
 ${d.gallery?'<div class="photos">'+d.gallery.split('\n').filter(s=>s.includes('|')).map(row=>{const [src,alt]=row.split('|').map(s=>s.trim());return figure(asset(src,files),alt)}).join('')+'</div>':''}
 ${d.transport?'<h2>Ulaşım</h2>'+paragraphs(d.transport):''}
 ${pairs(d.regions).map(([area,time,how])=>'<h3>'+area+'</h3><p>'+[time,how].filter(Boolean).join(' · ')+'</p>').join('')}
 ${questions(d)}${imported(d.supplementalHtml,base,files)}<div class="morelinks">${other}<a href="${base}paketler/">Paketleri karşılaştırın</a><a href="${base}rapor-sorgula/">Raporunuza ulaşın</a></div>
 </article>${b?contact(b):'<aside class="office editorial-help"><h2>Ekspertiz öncesi</h2><p>İhtiyacınıza uygun paketi karşılaştırıp şubenizi seçin.</p><button class="btn primary" data-panel="book">Randevu Al</button><div><a href="'+base+'subeler/">Şubeler</a><a href="'+base+'paketler/">Fiyatlar</a></div></aside>'}</div>
 ${links.length?'<section class="related"><h2>'+(isBranch?'Şubeden ve merkezden':'İlgili rehberler')+'</h2><div class="stories">'+cards(links,base,known,files,true)+'</div></section>':''}</div>`
}
export function schema(x,origin,assetOrigin=origin){
 const d=x.details,url=origin+route(x),image=(d.shareImage||d.image)?new URL(d.shareImage||d.image,assetOrigin).href:undefined;
 const published=d.publishAt?d.publishAt+':00+03:00':x.created_at;
 const value=x.kind==='blog'?{'@type':'BlogPosting',headline:x.title,author:{'@type':/dereligil/i.test(d.author)?'Person':'Organization',name:d.author,...(/dereligil/i.test(d.author)?{url:origin+'yazar/esat-dereligil'}:{})},publisher:{'@type':'Organization',name:'OtoTR Ekspertiz'},dateModified:Date.parse(published)>Date.parse(x.updated_at)?published:x.updated_at,datePublished:published,mainEntityOfPage:url}
 :{'@type':'AutomotiveBusiness',name:'OtoTR Ekspertiz '+d.city+' '+d.district,telephone:'+'+mobile(d.phone),address:{'@type':'PostalAddress',streetAddress:d.address,addressLocality:d.district,addressRegion:d.city,addressCountry:'TR'},geo:{'@type':'GeoCoordinates',latitude:+d.lat,longitude:+d.lon},hasMap:d.mapsUrl,openingHoursSpecification:[[d.weekdays,['Monday','Tuesday','Wednesday','Thursday','Friday']],[d.saturday,['Saturday']],[d.sunday,['Sunday']]].filter(([time])=>time!=='Kapalı').map(([time,dayOfWeek])=>({'@type':'OpeningHoursSpecification',dayOfWeek,opens:time.split('-')[0],closes:time.split('-')[1]}))};
 return {'@context':'https://schema.org',...value,url,inLanguage:'tr-TR',description:x.summary,image};
}

export function frontPosts(posts){
 const latest=posts.filter(p=>!p.scope||p.details.featured).sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at));
 const featured=latest.find(p=>p.details.featured);
 return [...new Set([...(featured?[featured]:[]),...latest])].slice(0,3)
}
