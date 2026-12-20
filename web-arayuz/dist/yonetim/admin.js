'use strict';
(() => {
const $ = id => document.getElementById(id);
const form = $('form');
const field = name => form.elements.namedItem(name);
const origin = 'https://bsjkohwbtrfwrqcyhsfz.supabase.co';
const base = origin + '/functions/v1/ototr-web-preview';
const storage = 'sb-bsjkohwbtrfwrqcyhsfz-auth-token';
const onPages = location.origin === 'https://samivolkan.github.io';
const permitted = ['CEO','GENERAL_MANAGER','OPERATIONS','BRANCH_MANAGER'];
const labels = {published:'Yayında',draft:'Taslak',missing:'Eksik',archived:'Arşivde'};
const roles = {CEO:'CEO',GENERAL_MANAGER:'Genel Müdür',OPERATIONS:'Operasyon',BRANCH_MANAGER:'Şube Müdürü'};
const about = ['title','slug','summary','body'];
const shared = ['questions','shareImage','image','alt','seoTitle','seoDescription'];
const profile = ['city','district','address','phone','whatsapp','mapsUrl','lat','lon','weekdays','saturday','sunday','bookingId','services','transport','intro','regions','secondPhone','notice','facilities','gallery'];
const writing = ['author','category','contentImage','caption','publishAt'];
const longDate = new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeZone:'Europe/Istanbul'});
let data = null, item = null, view = 'branch', demo = false, dirty = false, busy = false, customSlug = false;
let sessionOwner = '', epoch = 0, counter = 1, currentRows = [], expiration;
const manager = () => data?.role === 'BRANCH_MANAGER';
const readOnly = () => manager() && ['published','archived'].includes(item?.status);
const txt = s => String(s ?? '').trim();
const slug = s => txt(s).toLocaleLowerCase('tr-TR').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').slice(0,96).replace(/^-|-$/g,'');
const branch = id => data?.branches.find(b => b.id === id);
const place = b => b?.name || [b?.city,b?.district].filter(Boolean).join(' / ') || 'Şube';
const isActive = b => !!b && b.active !== false;
const canEdit = row => !manager() || !['published','archived'].includes(row.status);
const tag = (name,text,cls) => {
  const e=document.createElement(name); if(text!=null)e.textContent=text; if(cls)e.className=cls; return e;
};
const note = (id,message,error=false) => {
  const e=$(id); e.textContent=message; e.hidden=!message; e.classList.toggle('error',error);
};
const scheduled=r=>r.status==='published'&&r.details?.publishAt&&Date.parse(r.details.publishAt+':00+03:00')>Date.now();
const statusTag = status => tag('span',status==='scheduled'?'Planlandı':labels[status] || 'Bilinmiyor','state '+(Object.hasOwn(labels,status)?status:''));
const setBusy = val => {
  busy = val;
  for(const id of ['connect','try','refresh','new','logout','save','publish','archive','back','preview'])$(id).disabled=val;
  if(item) for(const fs of form.querySelectorAll('fieldset'))fs.disabled=val||readOnly();
};
function getSession(){
  if(!onPages || txt(window.OTOTR?.url).replace(/\/$/,'')!==origin || txt(window.OTOTR?.api).replace(/\/$/,'')!==base)
    throw Error('ERP bağlantısı yalnızca yapılandırılmış OtoTR GitHub önizlemesinde kullanılabilir.');
  let session, claims;
  try{
    session=JSON.parse(localStorage.getItem(storage));
    const body=session.access_token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/');
    claims=JSON.parse(atob(body.padEnd(Math.ceil(body.length/4)*4,'=')));
  }catch{throw Error('Oturum bulunamadı. ERP’ye aynı tarayıcıda giriş yapıp tekrar bağlanın.')}
  if(claims.iss!==origin+'/auth/v1'||claims.role!=='authenticated'||!claims.sub||!(Number(claims.exp)*1000>Date.now()+2000))
    throw Error('ERP oturumu geçersiz veya süresi dolmuş. ERP sekmesinde girişinizi yenileyin.');
  if(sessionOwner&&claims.sub!==sessionOwner)throw Error('ERP hesabınız değişti. Yeniden bağlanın.');
  return {token:session.access_token,owner:claims.sub,expires:Number(claims.exp)*1000};
}
function armSession(expires){
  clearTimeout(expiration);
  expiration=setTimeout(()=>{
    if(!data||demo)return;
    try{armSession(getSession().expires)}catch(e){leave(e.message)}
  },Math.max(500,Math.min(2147483647,expires-Date.now()-500)));
}
function leave(message='Yönetim oturumu kapatıldı. ERP hesabınızda değişiklik yapılmadı.'){
  epoch++; clearTimeout(expiration);
  if($('modal').open)$('modal').close();
  data=null;item=null;sessionOwner='';demo=false;dirty=false;currentRows=[];
  for(const id of ['rows','scope-filter','dialog-body','scope','checks'])$(id).replaceChildren();
  for(const id of ['editTitle','search-title','search-url','search-description','listTitle','identity','role','route','change','message','hint'])$(id).textContent='';
  for(const input of form.querySelectorAll('input,textarea')){input.value='';input.checked=false}
  $('query').value='';$('status').value='';$('listTitle').textContent='Yayın yönetimi';
  for(const id of ['identity','logout','message','list','editor','demo'])$(id).hidden=true;
  $('auth').hidden=false;setBusy(false);note('login-message',message);
  window.scrollTo(0,0);
}
async function request(payload){
  const {token,owner,expires}=getSession();
  const headers={Authorization:'Bearer '+token,Accept:'application/json'};
  const publicKey=txt(window.OTOTR.key);
  if(publicKey)headers.apikey=publicKey;
  if(payload)headers['Content-Type']='application/json';
  let r;
  const ctl=new AbortController(), timer=setTimeout(()=>ctl.abort(),18000);
  try{
    r=await fetch(base+'/admin',{method:payload?'POST':'GET',body:payload?JSON.stringify(payload):undefined,
      cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',headers,signal:ctl.signal});
  }catch{throw Error('Bağlantı kurulamadı. İnternet bağlantınızı kontrol edin ve kaydı yeniden denemeden önce listeyi yenileyin.')}
  finally{clearTimeout(timer)}
  if(r.status===401||r.status===403){
    const msg=r.status===401?'ERP oturumunu yenilemeniz gerekiyor.':'Bu işlem için web yönetimi yetkiniz bulunmuyor.';
    if(data)leave(msg);throw Error(msg);
  }
  const result=await r.json().catch(()=>null);
  if(r.status===409)throw Error('Kayıt başka bir oturumda güncellenmiş veya kısa ad kullanılıyor. Metninizi kopyalayıp listeyi yenileyin.');
  if(!r.ok||!result||result.error)throw Error(typeof result?.error==='string'?result.error.slice(0,300):'İşlem tamamlanamadı. Lütfen tekrar deneyin.');
  if(getSession().owner!==owner)throw Error('ERP hesabı değişti. Tekrar bağlanın.');
  sessionOwner=owner;armSession(expires);return result;
}
function example(){
  const b={id:'demo-bursa',name:'Bursa · Örnek Şube',city:'Bursa',district:'Örnek',address:'Örnek Mahallesi, Deneme Caddesi 1',active:true};
  const second={id:'demo-ikinci',name:'Kocaeli · Yeni Şube',city:'Kocaeli',district:'Örnek',address:'',active:true};
  return {role:'GENERAL_MANAGER',branches:[b,second],items:[
    {id:'example-1',kind:'branch',scope:b.id,status:'draft',slug:'bursa-ornek-oto-ekspertiz',title:'Bursa Örnek Oto Ekspertiz',revision:1,
      details:{city:b.city,district:b.district,address:b.address,weekdays:'08:30-18:30',saturday:'09:00-17:00',sunday:'Kapalı'},
      summary:'Bu taslakla şube bilgilerini düzenlemeyi ve yayın kontrollerini deneyin.',body:''},
    {id:'example-2',kind:'blog',scope:null,status:'published',slug:'ekspertize-hazirlik',title:'Ekspertiz öncesi hazırlık',revision:1,
      details:{author:'OtoTR',category:'Rehber',featured:true},summary:'Araç ekspertizi öncesinde basit bir hazırlıkla kontrol sürecini kolaylaştırabilirsiniz.',
      body:'## Aracı hazırlayın\n\nAracı temiz ve kuru getirin. Ruhsatı ve varsa bakım kayıtlarını yanınızda bulundurun.\n\n## Paketinizi inceleyin\n\nÖzellikle kontrol edilmesini istediğiniz noktaları şube ekibiyle önceden paylaşın.'}
  ]};
}
async function load(offline=false){
  if(busy)return;
  const ticket=++epoch;setBusy(true);
  const login=!data;
  note(login?'login-message':'message',offline?'Deneme açılıyor…':'Yetki ve içerikler kontrol ediliyor…');
  try{
    const model=offline?(data||example()):await request();
    if(ticket!==epoch)return;
    if(!permitted.includes(model.role)||!Array.isArray(model.items)||!Array.isArray(model.branches))throw Error('Web yönetimi yetkisi veya içerik listesi doğrulanamadı.');
    demo=offline;data=model;
    if(login){view='branch';$('status').value='';$('query').value=''}
    $('auth').hidden=true;$('demo').hidden=!demo;
    $('identity').hidden=$('logout').hidden=false;
    $('identity').textContent=demo?'Deneme':roles[data.role];
    $('logout').textContent=demo?'Denemeden çık':'Panelden çık';
    $('role').textContent=manager()?'Şube yönetimi':'Genel merkez';
    $('new').hidden=manager()&&!data.branches.length;
    scopeOptions($('scope-filter'),true);
    showList(login?'':'Liste güncellendi.');
  }catch(e){if(ticket===epoch)note(login?'login-message':'message',e.message,true)}
  finally{if(ticket===epoch)setBusy(false)}
}
function scopeOptions(select,filter,kind='blog'){
  select.replaceChildren();
  if(filter)select.add(new Option('Tüm yayın yerleri','*'));
  if(kind==='blog'&&!manager())select.add(new Option('Genel merkez',''));
  for(const b of data.branches)select.add(new Option(place(b)+(isActive(b)?'':' · Pasif'),b.id));
}
function entries(){
  const profiles=data.items.filter(i=>i.kind==='branch');
  const rows=data.branches.map(b=>profiles.find(i=>i.scope===b.id)||{
    kind:'branch',scope:b.id,title:place(b),slug:slug([b.city,b.district,'oto-ekspertiz'].filter(Boolean).join(' ')),
    summary:'',body:'',status:'missing',details:{city:b.city||'',district:b.district||'',address:b.address||''}
  });
  for(const p of profiles)if(!branch(p.scope))rows.push(p);
  return {profiles:rows,blogs:data.items.filter(i=>i.kind==='blog')};
}
function showList(message=''){
  item=null;dirty=false;form.reset();$('list').hidden=false;$('editor').hidden=true;
  note('message',message);render();window.scrollTo(0,0);$('listTitle').focus({preventScroll:true});
}
function render(){
  if(!data)return;
  const {profiles,blogs}=entries(),published=r=>r.status==='published'&&!scheduled(r)&&(!r.scope||(isActive(branch(r.scope))&&(r.kind==='branch'||profiles.some(b=>b.scope===r.scope&&b.status==='published'))));
  $('publishedCount').textContent=profiles.filter(published).length+' / '+profiles.length;
  $('missingCount').textContent=profiles.filter(x=>x.status==='missing').length;
  $('blogCount').textContent=blogs.filter(published).length;
  $('draftCount').textContent=data.items.filter(x=>x.status==='draft').length;
  const local=view==='branch';
  document.querySelectorAll('[data-type]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.type===view)));
  $('query').placeholder=local?'Şube, il veya ilçe ara':'Başlık, yazar veya kategori ara';
  $('scope-filter').hidden=local;
  $('status').querySelector('[value=missing]').hidden=!local;
  const match=slug($('query').value), status=$('status').value,scope=$('scope-filter').value;
  currentRows=(local?profiles:blogs).filter(r=>{
    const b=branch(r.scope),d=r.details||{};
    const haystack=[r.title,r.slug,b?.name,b?.city,b?.district,d.city,d.district,d.author,d.category].filter(Boolean).join(' ');
    return (!status||r.status===status)&&(local||scope==='*'||(r.scope||'')===scope)&&(!match||slugLong(haystack).includes(match));
  });
  const rows=$('rows'); rows.replaceChildren();
  if(!currentRows.length)rows.append(tag('p','Bu seçimle eşleşen kayıt bulunamadı.','empty'));
  for(const [i,r] of currentRows.entries()){
    const row=tag('article',null,'row'),name=tag('div',null,'record'),actions=tag('div',null,'buttons');
    const b=branch(r.scope),d=r.details||{},active=!r.scope||isActive(b);
    const caption=local?[b?.city||d.city,b?.district||d.district,d.phone].filter(Boolean):[r.scope?place(b):'Genel merkez',d.category,d.featured?'Öne çıkan':''].filter(Boolean);
    if(scheduled(r))caption.push(r.details.publishAt.replace('T',' ')+' TSİ');
    if(!active)caption.push('Pasif şube');
    name.append(tag('h3',r.title||place(b)),tag('p',caption.join(' · ')));
    const dt=new Date(r.updated_at);
    const stamp=tag('span',!r.updated_at||isNaN(dt.getTime())?'':longDate.format(dt),'stamp');
    if(!demo&&published(r)){
      const a=tag('a','Sayfayı aç','link');a.href='../yayin/?tur='+view+'&slug='+encodeURIComponent(r.slug);a.target='_blank';a.rel='noopener noreferrer';actions.append(a);
    }
    const edit=tag('button',!canEdit(r)?'İncele':r.status==='missing'?'Bilgileri gir':'Düzenle','btn small');
    edit.dataset.index=String(i);edit.setAttribute('aria-label',(r.title||place(b))+' · '+edit.textContent);actions.append(edit);
    row.append(name,statusTag(scheduled(r)?'scheduled':r.status),stamp,actions);rows.append(row);
  }
  $('hint').textContent=local?'ERP’de eklenen şubeler burada görünür. Eksik kaydı açıp bilgileri tamamlayın. Yalnızca aktif ve yayımlanan şubeler sitede yer alır.':'Genel merkez yazıları ve şubeye özel yazılar, seçilen yayın yerinde görüntülenir.';
}
function slugLong(s){return txt(s).toLocaleLowerCase('tr-TR').replace(/ı/g,'i').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-')}
function edit(r){
  if(!data||busy)return;
  if(manager()&&(!r.scope||!branch(r.scope)))return;
  item=r;form.reset();dirty=false;customSlug=!!r.slug;
  const local=r.kind==='branch';
  $('list').hidden=true;$('editor').hidden=false;note('message','');
  $('kind').textContent=local?'Şube profili':'Blog yazısı';
  $('editTitle').textContent=local?place(branch(r.scope)):(r.id?'Yazıyı düzenle':'Yeni blog yazısı');
  $('current-status').replaceChildren(statusTag(scheduled(r)?'scheduled':r.status));
  $('blog-fields').hidden=local;$('branch-fields').hidden=!local;
  scopeOptions($('scope'),false,r.kind);
  if(r.scope&&!branch(r.scope))$('scope').add(new Option('Pasif şube',r.scope));
  field('scope').value=r.scope||'';
  field('scope').disabled=local||manager()||!!r.id;
  for(const k of about)field(k).value=r[k]||'';
  field('slug').readOnly=!!r.id&&r.status!=='draft';
  for(const k of [...shared,...(local?profile:writing)])field(k).value=r.details?.[k]||'';
  field('featured').checked=!!r.details?.featured;field('noindex').checked=!!r.details?.noindex;
  for(const fs of form.querySelectorAll('fieldset'))fs.disabled=readOnly();
  $('archive').hidden=manager()||!r.id||r.status==='archived';
  $('publish').hidden=manager();$('save').hidden=readOnly();
  $('publish').textContent=r.status==='published'?'Yayını güncelle':'Yayımla';
  $('save').textContent=r.status==='published'?'Taslağa al':'Taslağı kaydet';
  $('change').textContent=readOnly()?'Bu kayıt salt okunur.':r.id?'Sürüm '+r.revision:'Yeni kayıt';
  $('access-note').textContent=manager()?'Şube yöneticileri taslak hazırlayabilir. Yayımlama yetkisi genel merkezdedir.':'Yayın öncesi iletişim bilgilerini, kapsamı ve metnin doğruluğunu kontrol edin.';
  inspect();window.scrollTo(0,0);$('editTitle').focus({preventScroll:true});
}
function read(){
  const local=item.kind==='branch';
  const value={kind:item.kind,scope:field('scope').value||null,details:{},status:item.status};
  if(item.id){value.id=item.id;value.revision=item.revision}
  for(const k of about)value[k]=field(k).value.trim();
  for(const k of [...shared,...(local?profile:writing)])value.details[k]=field(k).value.trim();
  value.details.noindex=field('noindex').checked;
  if(!local)value.details.featured=field('featured').checked;
  else for(const k of ['lat','lon'])value.details[k]=value.details[k].replace(',','.');
  return value;
}
function allowedImage(url){
  try{const u=new URL(url);return /^https:\/\/(www\.)?ototr\.com\/(?:uploads|assets)\/[a-z0-9_.\/%-]+\.(?:webp|avif|png|jpe?g)(?:\?v=\d+)?$/i.test(u.href)}
  catch{return false}
}
function allowedMap(url){
  try{const u=new URL(url);return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&((['www.google.com','google.com'].includes(u.hostname)&&/^\/maps(?:\/|$)/.test(u.pathname))||(['maps.google.com','maps.app.goo.gl'].includes(u.hostname)&&u.pathname.length>1))}
  catch{return false}
}
function timeOK(s){return s==='Kapalı'||(/^([01]\d|2[0-3]):[0-5]\d-([01]\d|2[0-3]):[0-5]\d$/.test(s)&&s.slice(0,5)<s.slice(6))}
function phoneOK(s){return /^(?:90|0)?[2-5]\d{9}$/.test(s.replace(/[+() -]/g,''))}
function checks(v){
  const d=v.details,local=v.kind==='branch',scope=branch(v.scope);
  const common=[
    ['title',v.title.length>=3&&v.title.length<=160,'Başlık 3–160 karakter olmalı.'],
    ['slug',/^[a-z0-9]+(-[a-z0-9]+)*$/.test(v.slug)&&v.slug.length>=2&&v.slug.length<=96,'Kısa ad için küçük Latin harfleri, rakam ve tire kullanın.'],
    ['slug',!data.items.some(r=>r.kind===v.kind&&r.id!==v.id&&r.slug===v.slug),'Bu kısa ad başka bir kayıtta kullanılıyor.'],
    ['scope',(!local&&!v.scope&&!manager())||!!scope,'Geçerli bir yayın yeri seçin.'],
    ['image',!d.image||allowedImage(d.image),'OtoTR üzerinde bir HTTPS fotoğrafı kullanın.']
  ];
  const linesOK=(value,count)=>!value||value.split('\n').map(txt).filter(Boolean).every(line=>line.split('|').length===count&&line.split('|').every(part=>txt(part)!==''));
  common.push(['shareImage',!d.shareImage||allowedImage(d.shareImage),'Paylaşım görseli için OtoTR fotoğraf bağlantısı kullanın.']);
  if(!local)common.push(['contentImage',!d.contentImage||allowedImage(d.contentImage),'Yazı içi görsel için OtoTR fotoğraf bağlantısı kullanın.']);
  const publish=[
    ['questions',linesOK(d.questions,2),'Her soruyu Soru | Cevap biçiminde yazın.'],
    ['regions',linesOK(d.regions,3),'Her bölgeyi Bölge | Süre | Ulaşım biçiminde yazın.'],
    ['caption',!d.contentImage||d.caption.length>0,'Yazı içi fotoğrafın açıklamasını yazın.'],
    ['summary',v.summary.length>=30&&v.summary.length<=350,'Özet 30–350 karakter olmalı.'],
    ['body',v.body.length>=100&&v.body.length<=30000,'Ana metin 100–30.000 karakter olmalı.'],
    ['scope',!v.scope||isActive(scope),'Pasif şubeye yayın yapılamaz.'],
    ['alt',!d.image||d.alt.length>2,'Fotoğrafın açıklamasını yazın.']
  ];
  if(!local&&v.scope)publish.push(['scope',data.items.some(x=>x.kind==='branch'&&x.scope===v.scope&&x.status==='published'),'Yazıyı yayımlamak için önce şube profilini yayımlayın.']);
  if(local)publish.push(
    ['secondPhone',!d.secondPhone||phoneOK(d.secondPhone),'İkinci telefon numarasını kontrol edin.'],
    ['gallery',!d.gallery||(linesOK(d.gallery,2)&&d.gallery.split('\n').filter(txt).length<=6&&d.gallery.split('\n').filter(txt).every(l=>allowedImage(txt(l.split('|')[0]))&&txt(l.split('|')[1]).length>=3)),'Galeri için en çok altı satıra geçerli görsel adresi | açıklama yazın.'],
    ['city',d.city.length>=2,'İl bilgisini girin.'],['district',d.district.length>=2,'İlçeyi girin.'],
    ['address',d.address.length>=8,'Açık adresi tamamlayın.'],
    ['phone',phoneOK(d.phone),'Şube telefonunu kontrol edin.'],
    ['whatsapp',phoneOK(d.whatsapp),'WhatsApp numarasını kontrol edin.'],
    ['mapsUrl',allowedMap(d.mapsUrl),'Geçerli Google Haritalar bağlantısını girin.'],
    ['lat',/^-?\d+(\.\d+)?$/.test(d.lat)&&+d.lat>=35&&+d.lat<=43,'Geçerli enlem girin.'],
    ['lon',/^-?\d+(\.\d+)?$/.test(d.lon)&&+d.lon>=25&&+d.lon<=46,'Geçerli boylam girin.'],
    ['weekdays',timeOK(d.weekdays),'Hafta içi saatlerini kontrol edin.'],
    ['saturday',timeOK(d.saturday),'Cumartesi saatlerini kontrol edin.'],
    ['sunday',timeOK(d.sunday),'Pazar saatlerini kontrol edin.'],
    ['bookingId',/^[1-9]\d*$/.test(d.bookingId),'Randevu şube ID’sini girin.']
  );
  return {common,publish};
}
function inspect(){
  const v=read(),d=v.details;
  const title=d.seoTitle||(v.title?v.title+' | OtoTR Ekspertiz':''),description=d.seoDescription||v.summary;
  const path=v.kind==='branch'?'/'+(slug(d.city)||'il')+'/'+(slug(d.district)||'ilce')+'/oto-ekspertiz':'/blog/'+(v.slug||'yazi-adi');
  $('route').textContent='Hedef adres · ototr.com'+path;
  $('summary-count').textContent=v.summary.length+' / 350 karakter · Yayın için en az 30';
  $('body-count').textContent=v.body.length.toLocaleString('tr-TR')+' / 30.000 karakter · Yayın için en az 100';
  $('search-url').textContent='ototr.com'+path;
  $('search-title').textContent=title||'Sayfa başlığı';
  $('search-description').textContent=description||'Sayfanın kısa açıklaması burada görünecek.';
  $('search-count').textContent='Başlık '+title.length+' · Açıklama '+description.length+' karakter. Arama motoru farklı bir metin gösterebilir.';
  const out=$('checks');out.replaceChildren();
  const {common,publish}=checks(v), failures=[...common,...publish].filter(x=>!x[1]);
  if(!failures.length)out.append(tag('li','Zorunlu alanlar tamamlandı.','ok'));
  for(const [id,,message] of failures){
    const b=tag('button',message);b.type='button';b.onclick=()=>field(id).focus();
    const li=tag('li');li.append(b);out.append(li)
  }
  if(title.length>65)out.append(tag('li','Arama başlığını kısaltmayı değerlendirin.','tip'));
  if(description.length>165)out.append(tag('li','Önemli bilgileri açıklamanın başına alın.','tip'));
  if(!/^(?:## )/m.test(v.body)&&v.body.length>400)out.append(tag('li','Metni alt başlıklarla bölmek okumayı kolaylaştırabilir.','tip'));
}

function preview(){
  const v=read(),d=v.details,out=$('dialog-body');
  out.replaceChildren();
  $('modal-title').textContent='Yayın önizlemesi';
  const add=(el,s,cls)=>out.append(tag(el,s,cls));
  const pic=(url,alt)=>{
    if(!allowedImage(url))return;
    if(demo){add('p','Deneme modunda harici fotoğraf yüklenmez.','note');return}
    const img=tag('img');img.src=url;img.referrerPolicy='no-referrer';img.alt=alt||'';img.loading='lazy';
    img.onerror=()=>img.replaceWith(tag('p','Fotoğraf yüklenemedi.','error'));
    out.append(img);
  };
  add('p',v.scope?place(branch(v.scope)):'Genel merkez','label');
  add('h2',v.title||'Başlıksız içerik');add('p',v.summary,'summary');
  if(d.publishAt)add('p','Planlanan yayın · '+d.publishAt.replace('T',' ')+' TSİ','note');
  if(d.author||d.category)add('p',[d.author,d.category].filter(Boolean).join(' · '),'note');
  pic(d.image,d.alt);
  if(d.intro)add('p',d.intro);
  for(const paragraph of v.body.split(/\n{2,}|\n(?=## )/)){
    if(/^## /.test(paragraph)){
      const [h,...rest]=paragraph.split('\n');add('h3',h.slice(3));if(rest.length)add('p',rest.join('\n'));
    }else if(paragraph)add('p',paragraph);
  }
  if(d.contentImage){pic(d.contentImage,d.caption);if(d.caption)add('p',d.caption,'note')}
  if(v.kind==='branch'){
    add('h3','Şube bilgileri');
    if(d.address)add('p',d.address);
    for(const [name,key] of [['Telefon','phone'],['İkinci telefon','secondPhone'],['Duyuru','notice'],['Olanaklar','facilities'],['WhatsApp','whatsapp'],['Hafta içi','weekdays'],['Cumartesi','saturday'],['Pazar','sunday'],['Hizmetler','services'],['Ulaşım','transport']])
      if(d[key])add('p',name+' · '+d[key]);
    if(d.gallery)for(const line of d.gallery.split('\n').filter(txt))pic(...line.split('|').map(txt));
    if(d.regions)for(const line of d.regions.split('\n').filter(Boolean))add('p',line.split('|').map(txt).join(' · '));
  }
  if(d.questions){add('h3','Sık sorulan sorular');for(const line of d.questions.split('\n').filter(Boolean)){
    const [q,...a]=line.split('|');add('strong',txt(q));add('p',txt(a.join('|')));
  }}
  $('modal').showModal();$('modal').scrollTop=0;
}
async function save(status){
  if(busy||!data||!item||readOnly()||(manager()&&status!=='draft'))return;
  const value=read();value.status=status;
  const {common,publish}=checks(value);
  const first=[...common,...(status==='published'?publish:[])].find(x=>!x[1]);
  if(first){note('change',first[2],true);field(first[0]).focus();return}
  if(!demo){
    const msg=status==='published'?'Bu içerik herkese açık web verisine eklenecek. Yayımlamak istiyor musunuz?':
      status==='archived'?'Bu kayıt arşivlensin mi? Yayındaysa siteden kaldırılacak.':
      item.status==='published'?'Taslağa alındığında içerik siteden kaldırılacak. Devam edilsin mi?':'';
    if(msg&&!window.confirm(msg))return;
  }
  const ticket=epoch;setBusy(true);note('change','Kaydediliyor…');
  try{
    let next;
    if(demo)next={...value,id:item.id||'demo-item-'+counter++,revision:(item.revision||0)+1,updated_at:new Date().toISOString()};
    else next=(await request(value)).item;
    if(epoch!==ticket)return;
    if(!next?.id||!next?.kind)throw Error('Kayıt yanıtı doğrulanamadı. Listenizi yenileyin.');
    const index=data.items.findIndex(x=>x.id===next.id);
    if(index<0)data.items.unshift(next);else data.items[index]=next;
    view=next.kind;$('status').value='';$('query').value='';$('scope-filter').value='*';
    showList(demo?'Deneme kaydı güncellendi. Değişiklik bu sekmeyle sınırlı.':
      scheduled(next)?'Yayın planlandı. Yazı, seçtiğiniz saatte erişime açılır.':status==='published'?'Yayın kaydedildi. Sayfayı liste üzerinden açabilirsiniz.':status==='archived'?'Kayıt arşivlendi.':'Taslak kaydedildi.');
  }catch(e){if(epoch===ticket)note('change',e.message,true)}
  finally{if(epoch===ticket)setBusy(false)}
}
function allowLeave(){return !dirty||window.confirm('Kaydedilmemiş değişiklikler silinecek. Devam edilsin mi?')}
$('connect').onclick=()=>load(false);
$('try').onclick=()=>load(true);
$('logout').onclick=()=>{if(!busy&&allowLeave())leave(demo?'Deneme sona erdi. Örnek veriler temizlendi.':undefined)};
$('back').onclick=()=>{if(!busy&&allowLeave())showList()};
$('refresh').onclick=()=>load(demo);
$('new').onclick=()=>edit({kind:'blog',scope:manager()?data.branches[0]?.id:($('scope-filter').value&&$('scope-filter').value!=='*'&&view==='blog'?$('scope-filter').value:null),status:'draft',details:{author:'OtoTR'}});
$('rows').onclick=e=>{const b=e.target.closest('button[data-index]');if(b&&currentRows[+b.dataset.index])edit(currentRows[+b.dataset.index])};
$('preview').onclick=preview;$('close').onclick=()=>$('modal').close();
$('modal').onclick=e=>{if(e.target!==$('modal'))return;const box=$('modal').getBoundingClientRect();if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)$('modal').close()};
$('publish').onclick=()=>save('published');$('save').onclick=()=>save('draft');$('archive').onclick=()=>save('archived');
for(const b of document.querySelectorAll('[data-type]'))b.onclick=()=>{
  if(busy||view===b.dataset.type)return;
  view=b.dataset.type;$('status').value='';$('query').value='';$('scope-filter').value='*';note('message','');render();
};
$('status').onchange=render;$('scope-filter').onchange=render;$('query').oninput=render;
form.onsubmit=e=>e.preventDefault();
form.oninput=e=>{
  if(!item||readOnly())return;
  if(e.target===field('slug'))customSlug=!!e.target.value;
  if(!customSlug&&e.target===field('title')&&!field('slug').readOnly)field('slug').value=slug(e.target.value);
  dirty=true;note('change','Kaydedilmemiş değişiklikler');inspect()
};
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
window.addEventListener('storage',e=>{
  if(!data||demo||(e.key!==storage&&e.key!==null))return;
  try{armSession(getSession().expires)}catch(err){leave(err.message)}
});
window.addEventListener('pageshow',()=>{
  if(data&&!demo){try{armSession(getSession().expires)}catch(e){leave(e.message)}}
});
if(!onPages){$('connect').disabled=true;note('login-message','ERP bağlantısı yalnızca OtoTR GitHub önizlemesinde kullanılabilir. Burada deneme modunu kullanabilirsiniz.')}
})();
