export const central = ['CEO','GENERAL_MANAGER','OPERATIONS'];
const districtFields = ['city','district','address','phone','whatsapp','mapsUrl','lat','lon','weekdays','saturday','sunday','bookingId','services','transport','regions','intro','secondPhone','notice','facilities','gallery'];
const generalFields = ['seoTitle','seoDescription','image','alt','questions','shareImage'];
export function ensure(ok,msg){if(!ok)throw Error(msg)}
export function cleanPage(p,actor,branches,current){
 const local=actor.role==='BRANCH_MANAGER', scope=p.scope||null, d=p.details||{}, details={};
 const status=p.status,kind=p.kind;
 ensure(local || central.includes(actor.role),'Yetkiniz yok.');
 ensure(!local || (actor.branch_id && scope===actor.branch_id && status==='draft' && (!current || current.status==='draft' && current.scope===actor.branch_id)),'Şube yetkisi sadece kendi taslaklarınızı kapsar.');
 ensure(!current || (current.kind===kind && current.scope===scope && current.revision===p.revision),'İçerik kapsamı veya sürüm değişti. Yeniden yükleyin.');
 ensure(['draft','published','archived'].includes(status) && ['branch','blog'].includes(kind),'Geçersiz tür veya durum.');
 const assigned=branches.find(b=>b.id===scope);
 ensure((scope===null && kind==='blog') || (assigned && (assigned.active||status!=='published')),'Etkin bir ERP şubesi seçin.');
 const clean=(v,max=500)=>{const s=String(v??'').trim();ensure(s.length<=max && !s.includes('\0'),'Metin uzunluğu veya biçimi geçersiz.');return s;};
 const slug=clean(p.slug,96),title=clean(p.title,160),summary=clean(p.summary,350),body=clean(p.body,30000);
 ensure(/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)&&slug.length>1&&title.length>=3,'Başlığı ve URL adını kontrol edin.');
 ensure(!current || current.status!=='published'||current.slug===slug,'Yayındaki adresi değiştirmeden önce yönlendirme planı hazırlayın.');
 for(const k of [...generalFields,...(kind==='blog'?['author','category','contentImage','caption']:districtFields)]) details[k]=clean(d[k],['services','transport','regions','questions','gallery'].includes(k)?6000:700);
 details.noindex=d.noindex===true;
 if(kind==='blog'){
  details.featured=d.featured===true && !local;
  details.publishAt=clean(d.publishAt,16);
  const date=details.publishAt;
  ensure(!date || (/^[0-9]{4}-[01][0-9]-[0-3][0-9]T[0-2][0-9]:[0-5][0-9]$/.test(date)&&Number.isFinite(Date.parse(date+':00+03:00'))),'Geçerli yayın tarihi girin.');
 }
 const lines=s=>s?s.split('\n').map(l=>l.trim()).filter(Boolean):[];
 const photos=lines(details.gallery);
 ensure(photos.length<=6,'Galeriye en çok 6 fotoğraf ekleyin.');
 for(const line of photos){
  const parts=line.split('|');
  ensure(parts.length===2&&parts[0].trim()&&parts[1].trim().length>=3,'Galeriye adres ve açıklama girin.');
 }
 for(const image of [details.image,details.contentImage,details.shareImage,...photos.map(s=>s.split('|')[0].trim())])
 ensure(!image || /^https:\/\/(www\.)?ototr\.com\/(?:uploads|assets)\/[a-z0-9_.\/%-]+\.(?:webp|avif|png|jpe?g)(?:\?v=\d+)?$/i.test(image),'OtoTR görsel adresi gerekli.');
 if(status==='published'){
  ensure(summary.length>=30 && body.length>=100,'Özet en az 30, içerik en az 100 karakter olmalı.');
  ensure(!details.image||details.alt.length>2,'Görselin alternatif açıklamasını girin.');
  if(kind==='blog')ensure(details.author && details.category,'Yazar ve kategori gerekli.');
  if(details.contentImage)ensure(details.caption,'İçerik fotoğrafının açıklaması gerekli.');
  if(kind==='branch'&&details.secondPhone)ensure(/^(?:\+?90|0)?[2-5]\d{9}$/.test(details.secondPhone.replace(/[\s()\-]/g,'')),'İkinci telefon numarasını kontrol edin.');
  for(const [k,n] of [['questions',2],['regions',3]])ensure(lines(details[k]).every(l=>l.split('|').length===n&&l.split('|').every(c=>c.trim())),'Soru veya bölge satırlarını kontrol edin.');
  if(kind==='branch'){
   for (const k of districtFields.slice(0,12))ensure(details[k],'Şube iletişim, saat ve randevu alanlarını tamamlayın.');
   ensure(details.address.length>7 && details.city.length>1 && details.district.length>1,'Adres bilgilerini tamamlayın.');
   ensure(/^https:\/\/(?:maps\.app\.goo\.gl\/|(?:www\.)?google\.com\/maps[/?]|maps\.google\.com\/|goo\.gl\/maps\/)\S+$/.test(details.mapsUrl),'Google Haritalar bağlantısını kontrol edin.');
   for(const f of ['phone','whatsapp'])ensure(/^(?:\+?90|0)?[2-5]\d{9}$/.test(details[f].replace(/[\s()\-]/g,'')),'Telefon numarasını kontrol edin.');
   ensure(+details.lat>=35&&+details.lat<=43&&+details.lon>=25&&+details.lon<=46,'Türkiye koordinatlarını ondalık nokta ile yazın.');
   ensure(/^[1-9]\d{0,8}$/.test(details.bookingId),'Geçerli randevu sistemi şube numarası gerekli.');
   for(const f of ['weekdays','saturday','sunday']){
    let t=details[f].replace(/[–—]/g,'-').replace(/\s/g,'').replaceAll('.',':');
    ensure(t==='Kapalı'||(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(t)&&t.slice(0,5)<t.slice(6)),'Saatler 08:30-18:30 veya Kapalı olmalı.');
    details[f]=t;
   }
  }
 }
 return {kind,scope,status,slug,title,summary,body,details};
}
export function pagePath(d){
 const norm=s=>String(s||'').toLocaleLowerCase('tr').replaceAll('ı','i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
 return norm(d.city)+'/'+norm(d.district);
}
export function publicRows(rows,branches,now=Date.now()){
 const allowed=new Set(branches.filter(b=>b.active).map(b=>b.id));
 const pubs=rows.filter(x=>x.status==='published'&&(!x.details.publishAt||Date.parse(x.details.publishAt+':00+03:00')<=now));
 const live=new Map(pubs.filter(x=>x.kind==='branch'&&allowed.has(x.scope)).map(x=>[x.scope,x.slug]));
 return pubs.filter(x=>x.scope===null&&x.kind==='blog'||live.has(x.scope)).map(x=>({kind:x.kind,slug:x.slug,title:x.title,summary:x.summary,body:x.body,details:x.details,scope:live.get(x.scope)||null,updated_at:x.updated_at,created_at:x.created_at}));
}
