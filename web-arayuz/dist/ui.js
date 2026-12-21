import './forms.js?v=20261221-intake';
import {frontPosts,branchData,phone,wa,slug,contact,lineup,cards,href,detail,route,h,schema} from './render.js?v=journey-reviews-20261221';
const base=document.body.dataset.root;
const files=document.body.dataset.files||base;
const state=JSON.parse(document.getElementById('public-data').textContent);
const known=new Set(state.routes);
let records=state.items;

const $ = (q,el=document)=>el.querySelector(q);
const $$ = (q,el=document)=>[...el.querySelectorAll(q)];
// Native fragment navigation keeps the current document and selection intact.
function goSection(id){
 if(location.hash==='#'+id)document.getElementById(id)?.scrollIntoView();
 else location.hash=id;
}
const drawn = {
  phone:'<path d="M6.3 3H4a2 2 0 0 0-2 2.2C3 14 10 21 18.8 22a2 2 0 0 0 2.2-2v-2.4a2 2 0 0 0-1.4-1.9l-3.1-1a2 2 0 0 0-2 .5L13 16.6A16 16 0 0 1 7.4 11L9 9.5a2 2 0 0 0 .4-2l-1.1-3A2 2 0 0 0 6.3 3Z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4M16.5 3v4M3 10h18m-13 5.3 2.6 2.4 5.1-4.8"/>',
  file:'<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6Z"/><path d="M14 2v6h6M8 12h8m-8 4h5"/>',
  chevron:'<path d="m6 9 6 6 6-6"/>',
  info:'<circle cx="12" cy="12" r="9.5"/><path d="M12 11v5m0-9v.35"/>',
  shield:'<path d="M12 2.3c3 2.1 6 3 8.5 3v6.2c0 4.8-4 8.8-8.5 10.2C7.4 20.3 3.5 16.4 3.5 11.5V5.3c2.5 0 5.5-.9 8.5-3Z"/><path d="m8.5 12 2.4 2.4 4.9-5"/>',
  scan:'<path d="M3 8V5a2 2 0 0 1 2-2h3m8 0h3a2 2 0 0 1 2 2v3M3 16v3a2 2 0 0 0 2 2h3m8 0h3a2 2 0 0 0 2-2v-3M3 12h18M8 9h8m-8 6h8"/>',
  wheel:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/><path d="M2 11q10-4 20 0M12 14v8M3 12q7 2 8 10m2 0q1-8 8-10"/>',
  disc:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/><path d="M12 5h.01m7 7h.01M12 19h.01M5 12h.01"/>',
  engine:'<path d="M3 9v7m0-3h3m0-5h2l2-2h5l2 3h2v2h3v6h-3v2H9l-3-3Zm4-5h5m-2.5 0v3"/>',
  compare:'<rect x="2" y="4" width="8" height="16" rx="2"/><rect x="14" y="4" width="8" height="16" rx="2"/><path d="M5 9h2m-2 4h2m10-4h2m-2 4h2"/>',
  location:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="2.5"/><path d="M12 1v3m0 16v3M1 12h3m16 0h3"/>',
  pin:'<path d="M20 10c0 5.4-8 12-8 12S4 15.4 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  search:'<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  store:'<path d="M4 12v9h16v-9M2 9l2-6h16l2 6M2 9a3.33 3.33 0 0 0 6.67 0 3.33 3.33 0 0 0 6.66 0A3.33 3.33 0 0 0 22 9ZM8.67 9l.8-6m5.86 6-.8-6M9.5 21v-6h5v6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',
  done:'<path d="m5 12 5 5L20 7"/>',
  map:'<path d="m3 5 6-2 6 2 6-2v16l-6 2-6-2-6 2V5Zm6-2v16m6-14v16"/>',
  qr:'<path d="M3 3h7v7H3zm11 0h7v7h-7zM3 14h7v7H3zm12 0h-1v3h3v4h4v-2m0-5v1h-2m-5 6v-1M6.5 6.5h.1m11 0h.1m-11 11h.1"/>',
  gearbox:'<path d="M5 4v16m7-16v16m7-16v9H5m0-9h.01M12 4h.01M19 4h.01M5 20h.01M12 20h.01"/>',
  diagnostics:'<path d="M5 5h14l3 9-3 4H5l-3-4 3-9Zm2 5h.01m5 0h.01m5 0h.01M8 14h.01m8 0h.01"/>',
  road:'<path d="M7 3 2 21M17 3l5 18M12 3v3m0 4v4m0 4v3"/>',
  clock:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6v6l3 2"/>'
};
function icon(name){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">'+drawn[name]+'</svg>';}
$$('i[data-i]').forEach(el=>el.outerHTML=icon(el.dataset.i));
const urlBase='https://ototr.com';
const packages=[
  {name:'Temel',price:'6.500',time:25,desc:'Kaporta, motor ve yürüyen aksamın durumunu öğrenmek isteyenler için.',features:['Kaporta ve boya ölçümü','Motor, şanzıman ve alt mekanik kontrolü','Yol testi ve dyno','OBD arıza taraması ve hasar kaydı sorgusu']},
  {name:'Uzman',price:'7.500',time:30,desc:'Temel paketin kontrollerine fren, süspansiyon ve güvenlik donanımlarını ekler.',features:['Temel paketteki tüm kontroller','Fren ve süspansiyon testleri','İç ve dış donanım, fiziksel airbag kontrolü','Conta kaçak testi ve üç aşamalı kilometre kontrolü']},
  {name:'Dolu Dolu',popular:true,price:'12.500',time:40,desc:'Motorun durumunu ve aracın hasar geçmişini daha yakından incelemek isteyenler için.',features:['Uzman paketindeki teknik kontroller','Motor aşınma ve duman testleri','Mor ışık incelemesi','Tramer 360 ile hasar ve değişen parça detayları']},
  {name:'OtoTR 360 Güvence',price:'17.500',time:45,desc:'Kapsamlı ekspertizle birlikte uygun araçlara geri alım güvencesi sunar.',features:['Dolu Dolu paketindeki tüm kontroller','7 gün / 1.000 km geri alım güvencesi','En fazla 60 aylık ve 100.000 km’ye kadar araçlar','Güvence başvurusu yazılı koşullara göre değerlendirilir.']}
];
let branches=records.filter(x=>x.kind==='branch').map(branchData);
const points=[
  ['Kaporta & Boya','Boya kalınlığını parça parça ölçüyor, onarım izlerini ve değişen parçaları inceliyoruz.',['Boya kalınlığı ve lokal işlemler','Kaput, çamurluklar ve kapılar','Şasi, podye ve direkler'],0],
  ['Motor & Mekanik','Motorun çalışmasını, sıvı seviyelerini ve sızıntı izlerini inceliyor, bulguları rapora işliyoruz.',['Yağ ve soğutma sistemi','Rölanti ve motor sesi','Alt mekanik ve sızıntı kontrolleri'],0],
  ['Conta Kaçak Testi','Soğutma sisteminde yanma gazı belirtisi olup olmadığını kontrol ediyoruz. Test sonucu diğer motor bulgularıyla birlikte değerlendirilir.',['Soğutma sistemi gözlemi','Yanma gazı (CO₂) kontrolü','Sonucun motor bulgularıyla değerlendirilmesi'],1],
  ['Şanzıman Kontrolü','Vites geçişlerini ve şanzımanın genel çalışma durumunu araç tipine uygun koşullarda değerlendiriyoruz.',['Vites geçişleri ve kavrama davranışı','Ulaşılabilen yağ sızıntısı izleri','Olağan dışı ses ve titreşim belirtileri'],null],
  ['KM Kontrolü','Aracın kilometre göstergesi ile erişilebilen elektronik ve geçmiş kayıtları karşılaştırarak tutarsızlık belirtilerini araştırıyoruz.',['Gösterge kilometresi','Erişilebilen elektronik kontrol ünitesi kayıtları','Ulaşılabilen geçmiş kilometre kayıtları'],1],
  ['OBD Kontrolü','Araçla uyumlu teşhis cihazıyla erişilebilen elektronik kontrol ünitelerini tarıyor, kayıtlı arıza kodlarını diğer bulgularla birlikte değerlendiriyoruz.',['Elektronik kontrol ünitelerinin taranması','Mevcut ve erişilebilen kayıtlı arıza kodları','İlgili sistem uyarılarının değerlendirilmesi'],0],
  ['İç Donanım','Kabin içindeki güvenlik ve konfor donanımlarını araçtaki mevcut ekipmana göre kontrol ediyoruz.',['Emniyet kemerleri ve uyarı lambaları','Cam, ayna ve klima kumandaları','Koltuklar ve iç döşemeler'],1],
  ['Mor Işık Kontrolü','Uygun yüzeyleri mor ışık altında inceleyerek onarım veya yüzey farklılığına işaret edebilecek izleri değerlendiriyoruz.',['Yüzey ve birleşim noktalarının görsel incelemesi','Olası müdahale izlerinin değerlendirilmesi','Kaporta ve boya bulgularıyla karşılaştırma'],2],
  ['Fren & Süspansiyon','Fren kuvvetlerini ve süspansiyonun tekerlekler arasındaki dengesini değerlendiriyoruz.',['Ön ve arka aks fren kuvvetleri','Sağ ve sol tekerlekler arasındaki fark','Amortisör performansı'],1],
  ['Yol Testi','Uygun ve güvenli koşullarda aracın sürüş davranışını inceleyerek diğer teknik bulgularla birlikte değerlendiriyoruz.',['Hızlanma ve vites geçişlerinin gözlenmesi','Direksiyon, fren ve yol tutuş davranışı','Olağan dışı ses ve titreşimlerin değerlendirilmesi'],0]
];
let chosen=2, branchId=state.branch||branches[0]?.id, currentPoint=0;
const header=$('.header'), nav=$('#menu'), menuButton=$('.menu-button'), corp=$('#corporate'), corpButton=$('#kurumsal');
function openCorp(value){corp.hidden=!value;corpButton.setAttribute('aria-expanded',value)}
function openNav(value){nav.classList.toggle('open',value);menuButton.setAttribute('aria-expanded',value);menuButton.setAttribute('aria-label',value?'Menüyü kapat':'Menüyü aç');if(!value)openCorp(false)}
menuButton.onclick=()=>openNav(!nav.classList.contains('open'));
corpButton.onclick=()=>openCorp(corp.hidden);
document.addEventListener('click',event=>{
 if(!event.target.closest('.company'))openCorp(false);
 if(!header.contains(event.target)||event.target.closest('a, [data-panel]'))openNav(false);
});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!panel.open){if(!corp.hidden){openCorp(false);corpButton.focus()}else if(nav.classList.contains('open')){openNav(false);menuButton.focus()}}
});
function syncNav(){
 header.classList.toggle('scrolled',scrollY>16);
 if(state.path)return;
 const links=$$('#menu>a[href^="#"]');
 const selected=links.filter(a=>$(a.hash).getBoundingClientRect().top<innerHeight*.34).at(-1);
 links.forEach(a=>{if(a===selected && $('#sorular').getBoundingClientRect().top>innerHeight*.34)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
}
addEventListener('scroll',syncNav,{passive:true});syncNav();
const pointButtons=$$('.point'), cycleButton=$('.point-cycle');
const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
let pointPlaying=!reducedMotion.matches, pointTimer=null, pointVisible=true;
function selectPoint(btn){
 currentPoint=Number(btn.dataset.point);
 pointButtons.forEach(b=>{const active=b===btn;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
 if(cycleButton)cycleButton.querySelector('.cycle-count').textContent=(currentPoint+1)+' / '+pointButtons.length;
}
function syncPointCycle(){
 clearInterval(pointTimer);pointTimer=null;
 if(!cycleButton)return;
 cycleButton.setAttribute('aria-label',pointPlaying?'Test noktalarının otomatik sıralamasını duraklat':'Test noktalarının otomatik sıralamasını başlat');
 cycleButton.querySelector('.cycle-icon').textContent=pointPlaying?'Ⅱ':'▶';
 if(pointPlaying&&pointVisible&&!document.hidden&&!document.querySelector('#panel')?.open)pointTimer=setInterval(()=>selectPoint(pointButtons[(currentPoint+1)%pointButtons.length]),3000);
}
function pausePointCycle(){pointPlaying=false;syncPointCycle()}
pointButtons.forEach(b=>{
 b.addEventListener('mouseenter',()=>{pausePointCycle();selectPoint(b)});
 b.addEventListener('focus',()=>{pausePointCycle();selectPoint(b)});
 b.onclick=()=>{pausePointCycle();selectPoint(b);showPanel('point')};
});
if(cycleButton){
 cycleButton.onclick=()=>{pointPlaying=!pointPlaying;syncPointCycle()};
 document.addEventListener('visibilitychange',syncPointCycle);
 reducedMotion.addEventListener('change',e=>{if(e.matches)pausePointCycle()});
 if('IntersectionObserver' in window)new IntersectionObserver(entries=>{pointVisible=entries[0].isIntersecting;syncPointCycle()},{threshold:.2}).observe(cycleButton.closest('.studio'));
 syncPointCycle();
}

function checks(items){return '<ul class="checks">'+items.map(label=>'<li>'+icon('done')+'<span>'+label+'</span></li>').join('')+'</ul>'}
function amount(i){return packages[i].price+' TL'}
function popularBadge(p){return p.popular?'<span class="popular-badge">En Çok Tercih Edilen</span>':''}
function button(text,page,ico='calendar',style='primary'){return '<button class="btn '+style+'" data-panel="'+page+'">'+icon(ico)+text+'</button>'}
function official(path,text,ico='file',style='primary'){
 const [page,hash]=path.replace(/^\//,'').split('#');
 return '<a class="btn full '+style+'" href="'+base+page+'/'+(hash?'#'+hash:'')+'">'+icon(ico)+text+'</a>';
}
if($('#package-list'))$('#package-list').innerHTML=packages.map((p,i)=>'<button class="select-row'+(p.popular?' popular-package':'')+'" data-pack="'+i+'"><span class="radio"></span><span class="copy">'+'<span class="package-name-line"><span class="package-name">'+p.name+'</span>'+popularBadge(p)+'</span><small class="package-meta"><span class="package-duration">'+p.time+' dk</span>'+(i===3?'<span class="package-guarantee">1.000 km Geri Alım Güvenceli Paket</span>':'')+'</small></span><span class="rate">'+amount(i)+'</span></button>').join('');
function selectPackage(i){
 chosen=i;if(!$('#package-info'))return;const p=packages[i];
 $$('[data-pack]').forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.pack)===i));
 $('#package-info').innerHTML='<h3 class="package-name-line"><span class="package-name">'+p.name+'</span>'+popularBadge(p)+'</h3><p>'+p.desc+'</p>'+checks(p.features)+(i===3?'<button class="text-action" data-panel="guarantee">Güvence koşullarını incele</button>':'')+button('Bu Paketle Randevu Al','book');
}
$$('[data-pack]').forEach(b=>b.onclick=()=>selectPackage(+b.dataset.pack));selectPackage(chosen);
const normalize=t=>t.toLocaleLowerCase('tr-TR').replaceAll('ı','i').normalize('NFD').replace(/[\u0300-\u036f]/g,'');
const branchList=$('#branch-list'),branchInfo=$('#branch-info'),branchFilter=$('#branch-filter'),locationMsg=$('#location-message');
let distances=null;
function selectBranch(id){
 branchId=id;
 const b=branches.find(x=>x.id===id);if(!b)return;
 setDock(b);if(!branchInfo)return;
 $$('[data-branch]').forEach(el=>el.setAttribute('aria-pressed',Number(el.dataset.branch)===id));
 const record=records.find(x=>x.kind==='branch'&&+x.details.bookingId===id);
 branchInfo.hidden=false;
 branchInfo.innerHTML='<h3>'+h(b.city)+' '+h(b.town)+'</h3><p>'+h(b.address)+'</p><p class="hours">Hafta içi '+h(b.hours)+'<br>'+h(b.weekend)+'</p><div class="actions">'+button('Randevu Al','book')+'<a class="btn secondary" href="'+h(b.map)+'" target="_blank" rel="noopener noreferrer">'+icon('map')+'Yol Tarifi</a></div><div class="morelinks branch-links"><a href="'+href(record,base,known)+'">Şube detayları</a><a class="branch-call" href="'+phone(b.phone)+'" aria-label="'+h(b.town)+' şubesini ara, '+h(b.phone)+'">'+icon('phone')+'<span>Ara<small>'+h(b.phone)+'</small></span></a><a href="'+homeWhatsAppLink(b.wa)+'" target="_blank" rel="noopener noreferrer">WhatsApp</a></div>';
}
function renderBranches(nearest=false){
 if(!branchFilter)return;
 const search=normalize(branchFilter.value.trim());
 let list=branches.filter(b=>normalize([b.city,b.town,b.city,b.address].join(' ')).includes(search));
 if(distances)list.sort((a,b)=>distances[a.id]-distances[b.id]);
 branchList.innerHTML=list.map(b=>'<button class="select-row" data-branch="'+b.id+'">'+icon('pin')+'<span class="copy">'+h(b.town)+'<small>'+h(b.city)+(distances?' · '+distances[b.id].toLocaleString('tr-TR',{maximumFractionDigits:1})+' km (kuş uçuşu)':'')+'</small></span><span class="radio"></span></button>').join('');
 if(!list.length){
  branchInfo.hidden=true;setDock();
  branchList.innerHTML='<p>Bu bölgede şube bulunamadı.</p><button class="text-action" id="all-branches">Tüm şubeleri göster</button>';
  $('#all-branches').onclick=()=>{branchFilter.value='';renderBranches()};return;
 }
 $$('[data-branch]').forEach(b=>b.onclick=()=>selectBranch(+b.dataset.branch));
 selectBranch(nearest||!list.some(b=>b.id===branchId)?list[0].id:branchId)
}
if(branchFilter){
 branchFilter.oninput=()=>{locationMsg.hidden=true;renderBranches()};
 renderBranches();
}
function distance(lat,lon,b){
 const rad=Math.PI/180;
 const a=Math.sin((b.lat-lat)*rad/2)**2+Math.cos(lat*rad)*Math.cos(b.lat*rad)*Math.sin((b.lon-lon)*rad/2)**2;
 return 12742*Math.asin(Math.sqrt(a))
}
if($('#locate'))$('#locate').onclick=()=>{
 const btn=$('#locate');
 const done=msg=>{btn.disabled=false;locationMsg.hidden=false;locationMsg.textContent=msg};
 const fail=()=>done('Konum alınamadı. Şehir veya ilçe adıyla arayabilirsiniz.');
 if(!navigator.geolocation){fail();return}
 btn.disabled=true;locationMsg.textContent='En yakın şube belirleniyor…';locationMsg.hidden=false;
 navigator.geolocation.getCurrentPosition(({coords})=>{
  marked=true;distances=Object.fromEntries(branches.map(b=>[b.id,distance(coords.latitude,coords.longitude,b)]));branchFilter.value='';renderBranches(true);done('Şubeler size olan uzaklığa göre sıralandı.');
 },fail,{timeout:9000,maximumAge:300000});
};

const panel=$('#panel'), content=$('#panel-content'), title=$('#panel-title');
let reportSession=0;
const external=' target="_blank" rel="noopener noreferrer"';
function options(items,value){return items.map(([id,n])=>'<option value="'+id+'" '+(id===value?'selected':'')+'>'+h(n)+'</option>').join('')}
function openBooking(){
 title.textContent='Ekspertiz randevusu';
 if(!branches.length){content.innerHTML='<a href="tel:+905527415143">Genel merkezi arayın</a>';return}

 content.innerHTML='<p>Şubenizi ve paketinizi seçin. Şubenize WhatsApp üzerinden randevu talebi iletin.</p><div class="panel-fields">'+
 '<label class="field">Şube<select id="book-branch">'+options(branches.map(b=>[b.id,b.city+' / '+b.town]),branchId)+'</select></label>'+
 '<label class="field">Ekspertiz paketi<select id="book-pack">'+options(packages.map((p,i)=>[i,p.name+(p.popular?' (En Çok Tercih Edilen)':'')+' · '+amount(i)]),chosen)+'</select></label>'+
 '<div class="summary-box" id="booking-summary" aria-live="polite"></div></div><a class="btn full primary" id="booking-link"'+external+'>'+icon('calendar')+'WhatsApp ile Randevu Talep Et</a><p class="subnote">Talebiniz WhatsApp’ta açılır; mesajı gönderin. Şube tarihi ve saati onaylayana kadar randevu kesinleşmez. İsterseniz şubeyi doğrudan arayabilirsiniz.</p>';
 const refresh=()=>{
  const i=+$('#book-pack').value, id=+$('#book-branch').value;
  const p=packages[i], b=branches.find(item=>item.id===id);
  const url=new URL(wa(b.wa));url.searchParams.set('text','Merhaba, '+b.city+' '+b.town+' şubeniz için '+p.name+' ekspertiz paketi randevusu almak istiyorum. Uygun tarih ve saatleri paylaşabilir misiniz?');
  $('#booking-link').href=url.href;
  $('#booking-summary').innerHTML='<span>Yaklaşık süre</span><b>'+p.time+' dk</b><span>KDV dahil tutar</span><b>'+amount(i)+'</b><span>Şube telefonu</span><b><a href="'+phone(b.phone)+'">'+h(b.phone)+'</a></b>';
  if(i===3)$('#booking-summary').insertAdjacentHTML('afterend','<a href="'+base+'geri-alim-garantisi/" class="text-action" id="terms" '+external+'>Geri alım koşullarını inceleyin</a>');
 };
 const update=()=>{$('#terms')?.remove();refresh()};
 $('#book-pack').onchange=update;$('#book-branch').onchange=update;refresh();
 $('#booking-link').onclick=()=>{selectPackage(+$('#book-pack').value);if(branchFilter){marked=true;branchFilter.value='';branchId=+$('#book-branch').value;renderBranches()}};
}
function openCompare(){
 title.textContent='Paketleri karşılaştırın';
 const rows=[['Kaporta ve boya',0],['Motor ve alt mekanik',0],['OBD arıza taraması',0],['Yol testi ve dyno',0],['Fren ve süspansiyon',1],['İç ve dış donanım',1],['Fiziksel airbag kontrolü',1],['Conta kaçak testi',1],['Üç aşamalı KM kontrolü',1],['Motor aşınma testi',2],['Mor ışık ve duman testi',2],['Tramer 360',2],['Geri alım güvencesi',3]];
 content.innerHTML='<div class="table-box" tabindex="0" role="region" aria-label="Paket karşılaştırma tablosu"><table><thead><tr><th scope="col">Kontroller</th>'+packages.map((p,i)=>'<th scope="col"'+(p.popular?' class="popular-column"':'')+'>'+'<span class="package-name-line"><span class="package-name">'+p.name+'</span>'+popularBadge(p)+'</span><small>'+amount(i)+'</small></th>').join('')+'</tr></thead><tbody>'+rows.map(([label,from])=>'<tr><td>'+label+'</td>'+packages.map((p,i)=>i>=from?'<td aria-label="Dahil">'+icon('done')+'</td>':'<td aria-label="Kapsam dışı">—</td>').join('')+'</tr>').join('')+'<tr><td>Randevu</td>'+packages.map((p,i)=>'<td><button data-choose="'+i+'" aria-label="'+p.name+' paketini seç">Seç</button></td>').join('')+'</tr></tbody></table></div><p class="subnote">Fiyatlara KDV dahildir. 360 Güvence için <a class="text-action" style="display:inline" href="'+base+'geri-alim-garantisi/">uygunluk koşulları</a> geçerlidir.</p>';
}
function showPoint(){
 const [label,desc,items,idx]=points[currentPoint];
 title.textContent=label;content.innerHTML='<p>'+desc+'</p>'+checks(items)+'<p class="subnote">'+(idx===null?'Kontrol kapsamı seçilen pakete ve aracın tipine göre değişebilir.':idx===0?'Tüm ekspertiz paketlerinde yer alır.':idx===1?'Uzman, Dolu Dolu ve OtoTR 360 Güvence paketlerinde yer alır.':'Dolu Dolu ve OtoTR 360 Güvence paketlerinde yer alır.')+'</p><button class="btn primary full" id="explore">Paketleri İncele</button>';
 $('#explore').onclick=()=>{panel.close();if(idx!==null)selectPackage(idx);goSection('paketler')};
}
function openPartner(){
 title.textContent='Franchise başvurusu';
 content.innerHTML='<div class="tabs"><button aria-pressed="true" id="application">Ön Başvuru</button><button aria-pressed="false" id="partnership">Ön Görüşme</button></div><div id="partner-flow"></div>';
 const flow=$('#partner-flow');
 function update(apply){
  $('#application').setAttribute('aria-pressed',apply);$('#partnership').setAttribute('aria-pressed',!apply);
  {
   flow.innerHTML='<p class="panel-copy">Şube açmayı düşündüğünüz bölgeyi yazın. Başvuru talebinizi genel merkeze WhatsApp üzerinden iletin.</p><form id="contact-form" class="panel-form"><label class="field">Yatırım ili<input name="city" required maxlength="40" autocomplete="address-level1" placeholder="Örn. Bursa"></label><label class="field">İlçe<input name="district" required maxlength="55" autocomplete="address-level2" placeholder="Örn. Nilüfer"></label><label class="field">Lokasyon durumu<select name="place"><option>Yer arıyorum</option><option>Hazır bir yerim var</option><option>Mevcut işletmemi dönüştürmek istiyorum</option></select></label><button type="submit" class="btn full primary">WhatsApp’ta Devam Et</button></form><p class="subnote">Göndermeden önce mesajı WhatsApp’ta düzenleyebilirsiniz. Mesajı gönderdikten sonra genel merkez sizinle iletişime geçer; form kendi başına resmi başvuru kaydı oluşturmaz.</p>';
   $('#contact-form').onsubmit=e=>{
    e.preventDefault();const form=e.currentTarget;
    for(const inp of $$('input',form)){if(!inp.value.trim()){inp.value='';inp.reportValidity();return}}
    const d=new FormData(form);
    const msg='Merhaba, '+d.get('city').trim()+' / '+d.get('district').trim()+' bölgesinde OtoTR franchise yatırımı hakkında görüşmek istiyorum. '+d.get('place')+'.';
    window.open('https://wa.me/905527415143?text='+encodeURIComponent(msg),'_blank','noopener,noreferrer')
   }
  }
 }
 $('#application').onclick=()=>update(true);$('#partnership').onclick=()=>update(false);update(true);
}
function openReport(){
 title.textContent='Online rapor';
 content.innerHTML='<div class="tabs"><button id="report-main" aria-pressed="true">Tam Rapor</button><button id="report-check" aria-pressed="false">Rapor Doğrulama</button></div><div id="report-flow"></div>';
 const flow=$('#report-flow');
 function render(full){
  const session=++reportSession;
  $('#report-main').setAttribute('aria-pressed',full);$('#report-check').setAttribute('aria-pressed',!full);
  if(!full){
   if(panel.open)panel.close();location.href=base+'rapor-sorgula/#rapor-dogrulama';
   return;
  }
  flow.innerHTML='<p class="panel-copy">OtoTR’nin size gönderdiği özel bağlantıyı yapıştırın veya raporunuzdaki QR kodun fotoğrafını seçin.</p><form class="panel-form" id="report-link"><label class="field">Rapor bağlantısı<input type="text" inputmode="url" autocomplete="off" spellcheck="false" autocapitalize="off" id="private-url" placeholder="https://ototr.com/…" required></label><button class="btn primary full" type="submit">'+icon('file')+'Raporumu Aç</button></form><div class="or">veya</div><input type="file" id="codefile" hidden accept="image/jpeg,image/png,image/webp,image/heic,image/heif"><button class="btn secondary upload" id="upload">'+icon('qr')+'QR Kod Fotoğrafı Seç</button><p class="error" role="alert" id="code-error" hidden></p><p class="subnote">QR fotoğrafı yalnızca cihazınızda okunur. Bağlantı ve fotoğraf bu sitede saklanmaz.</p><button id="report-lost" class="text-action">Bağlantım yok, şubemi bul</button>';
  const field=$('#private-url'),error=$('#code-error'),file=$('#codefile'),upload=$('#upload');
  function message(msg){error.hidden=false;error.textContent=msg}
  function parseReport(value){
   let u;try{u=new URL(value.trim())}catch{return null}
   if(u.protocol!=='https:'||u.port||u.username||u.password||!['ototr.com','ototr.com.tr'].some(d=>u.hostname===d||u.hostname.endsWith('.'+d))||u.pathname==='/'&&!u.search&&!u.hash)return null;
   return u.href;
  }
  field.oninput=()=>{error.hidden=true};
  $('#report-link').onsubmit=e=>{
   e.preventDefault();const href=parseReport(field.value);
   if(!href){message('Size gönderilen, ototr.com veya ototr.com.tr alan adına ait tam HTTPS bağlantısını girin.');field.focus();return}
   window.open(href,'_blank','noopener,noreferrer')
  };
  $('#report-lost').onclick=()=>{panel.close();if(state.path==='')goSection('subeler');else location.href=base+'subeler/'};
  upload.onclick=()=>file.click();
  file.onchange=async()=>{
   const img=file.files[0];if(!img)return;
   file.value='';error.hidden=true;upload.disabled=true;upload.textContent='Kod okunuyor…';field.value='';
   try{
    const data=await readPhoto(img);if(session!==reportSession)return;
    const link=data&&parseReport(data);
    if(!link){message(data?'Bu kod doğrulanabilir bir OtoTR bağlantısı içermiyor.':'QR kod okunamadı. Kodu yakından, net ve tam olarak gösteren bir fotoğraf seçin.');return}
    field.value=link;field.focus();field.select();
   }catch{message('Fotoğraf okunamadı. JPG veya PNG deneyin ya da size iletilen bağlantıyı kullanın.')}
   finally{upload.disabled=false;upload.innerHTML=icon('qr')+'QR Kod Fotoğrafı Seç'}
  };
 }
 $('#report-main').onclick=()=>render(true);$('#report-check').onclick=()=>render(false);render(true)
}
async function readPhoto(file){
 if(file.size>25*1024*1024)throw new Error('size');
 if(!window.jsQR)await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=files+'assets/jsQR.js';s.onload=resolve;s.onerror=reject;document.head.append(s)});
 const bitmap=await createImageBitmap(file);const canvas=document.createElement('canvas');
 const scale=Math.min(1,2200/Math.max(bitmap.width,bitmap.height));const w=canvas.width=Math.ceil(bitmap.width*scale),h=canvas.height=Math.ceil(bitmap.height*scale);
 const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.drawImage(bitmap,0,0,w,h);bitmap.close();
 const result=window.jsQR(ctx.getImageData(0,0,w,h).data,w,h);canvas.width=0;return result?.data;
}
function showPanel(page){
 reportSession++;content.innerHTML='';panel.dataset.page=page;
 switch(page){
 case 'point':showPoint();break;
 case 'book':if(panel.open)panel.close(); if(state.path==='randevu'){goSection('randevu-form');}else{const branch=records.find(r=>r.kind==='branch'&&Number(r.details.bookingId)===branchId);location.href=base+'randevu/?'+new URLSearchParams({sube:branch?.slug||'',paket:chosen})}return;
 case 'compare':openCompare();break;
 case 'partner':if(panel.open)panel.close();if(state.path==='franchise')goSection('basvuru');else location.href=base+'franchise/#basvuru';return;
 case 'report':openReport();break;
 case 'guarantee':
  title.textContent='Geri alım güvencesi';
  content.innerHTML='<p>OtoTR 360 Güvence paketinde, satın alma anında mevcut olup ekspertiz kapsamında incelenen ve raporda belirtilmeyen kritik kusurlar için geri alım başvurusu değerlendirilir.</p>'+checks(['7 gün / 1.000 km sınırı','En fazla 60 aylık araç','En fazla 100.000 km'])+'<p class="subnote">Her araç veya kusur kapsama girmez. Yayımlanan şartlar ve istisnalar geçerlidir. Bu güvence bir sigorta ürünü değildir.</p>'+official('/geri-alim-garantisi','Tüm Koşulları İncele','shield','secondary')+'<button class="text-action" data-choose="3">360 Güvence ile randevu al</button>';break;
 case 'about':
  title.textContent='OtoTR Ekspertiz';
  content.innerHTML='<img class="partner-photo" src="'+files+'assets/nilufer.webp" alt="OtoTR şube konsepti"><p>İkinci el araç alımında kaporta, motor, mekanik ve güvenlik kontrollerini yapıyor, ölçümleri ve bulguları tek bir dijital raporda topluyoruz. Nilüfer, İnegöl ve Gebze şubelerimizde aynı rapor düzenini kullanıyoruz.</p>'+official('/kurumsal','OtoTR’yi Tanıyın','store','secondary');break;
 default:return
 }
 if(!panel.open)panel.showModal();
 syncPointCycle();
 panel.scrollTop=0;$('.close').focus({preventScroll:true})
}
document.addEventListener('click',e=>{
 const panelButton=e.target.closest('[data-panel]'),packageButton=e.target.closest('[data-choose]');
 if(panelButton){if(panelButton.dataset.location)selectBranch(+panelButton.dataset.location);showPanel(panelButton.dataset.panel)}
 if(packageButton){selectPackage(+packageButton.dataset.choose);showPanel('book')}
});
$('.close').onclick=()=>panel.close();
panel.addEventListener('click',e=>{if(e.target===panel)panel.close()});
panel.addEventListener('close',()=>{reportSession++;content.replaceChildren();syncPointCycle()});


// Home WhatsApp opens the selected branch directly with an editable message.
function homeWhatsAppLink(number){
 const url=wa(number);
 return state.path===''?url+'?text='+encodeURIComponent('Merhabalar, şubenizin konumunu alabilir miyim?'):url;
}
// Quick actions are contextual on location pages. No location lookup until requested.
function setDock(branch){
 const d=$('.dock');
 if(!d)return;
 const number=branch?.phone||'0552 741 51 43';
 const label=branch?branch.town:'Genel merkez';
 const call=$('.dial',d),chat=$('.chat',d),maps=$('.drive',d);
 call.href=phone(number);chat.href=homeWhatsAppLink(branch?.wa||number);
 call.setAttribute('aria-label',label+' · Ara '+number);
 chat.setAttribute('aria-label',label+' · WhatsApp');
 const directions=Boolean(branch?.map&&(state.kind==='branch'||state.path==='subeler'));
 maps.href=directions?branch.map:state.path===''?'#subeler':base+'subeler/';
 maps.target=directions?'_blank':'_self';
 maps.setAttribute('aria-label',directions?label+' yol tarifi':state.path===''?'Ana sayfadaki şubeleri göster':'Şubeleri incele');
 $('.drive-label',d).textContent=directions?'Yol Tarifi':'Şubeler';
 $('.docklabel',d).textContent='Ara';
 call.title=label+' · '+number;chat.title=label+' · WhatsApp';
}
function populate(rows){
 const localImage=u=>{if(!u)return '';if(u.startsWith('assets/'))return u;try{return state.assets?.[new URL(u,urlBase).pathname]||''}catch{return ''}};
 const originals=state.items;
 rows=rows.filter(r=>!originals.some(x=>x.migrated&&x.slug===r.slug)).map(r=>{
  const old=originals.find(x=>x.kind===r.kind&&x.slug===r.slug);
  const d={...r.details};
  if(r.kind==='branch'&&old){for(const k of ['image','alt','gallery','supplementalHtml','seoTitle','seoDescription'])if(old.details[k])d[k]=old.details[k]}
  for(const k of ['image','shareImage','contentImage'])d[k]=localImage(d[k]);
  if(d.gallery)d.gallery=d.gallery.split('\n').map(row=>{const [u,a]=row.split('|');return localImage(u.trim())+'|'+(a||'')}).filter(row=>!row.startsWith('|')).join('\n');
  return {...r,details:d};
 });
 rows.push(...originals.filter(x=>x.migrated||!rows.some(r=>r.slug===x.slug&&r.kind===x.kind)));
 records=rows;
 branches=records.filter(x=>x.kind==='branch').map(branchData);
 const news=records.filter(x=>x.kind==='blog'&&!x.migrated);
 const visibleBranch=branches.find(b=>b.id===branchId);
 branchId=visibleBranch?.id||branches[0]?.id;if(distances&&branches.some(b=>!(b.id in distances)))distances=null;
 if(branchList)renderBranches();
 if(branchInfo?.hidden||(!state.branch&&!branchList))setDock();
 else setDock(branches.find(b=>b.id===branchId));
 for(const place of $$('.lineup'))place.innerHTML=lineup(rows.filter(x=>!place.dataset.city||slug(x.details.city)===place.dataset.city),base,known,!!place.dataset.city);
 const latest=$('#news');
 if(latest){
  const articles=state.path==='blog'?news:frontPosts(news);
  latest.innerHTML=cards(articles,base,known,files,state.path==='blog');
 }
 const dest=$('#publication');
 if(dest && (state.key||new URLSearchParams(location.search).has('slug'))){
  const q=new URLSearchParams(location.search),key=state.key||q.get('slug'),kind=state.kind||q.get('tur');
  const rec=rows.find(x=>x.slug===key&&x.kind===kind);
  if(rec){
   if(rec.body&&!rec.migrated){
    dest.innerHTML=detail(rec,records,base,known,files);
    const heading=$(".shared-page-heading h1");if(heading){heading.textContent=rec.title;dest.querySelector("h1")?.remove();dest.querySelector(".publication-article .kicker")?.remove();}
    dest.dataset.updated=rec.updated_at;
    const crumb=$('.page-breadcrumb [aria-current=page]');if(crumb)crumb.textContent=rec.title;
    document.title=rec.details.seoTitle || rec.title+' | OtoTR Ekspertiz';
    $('meta[name="description"]').content=rec.details.seoDescription||rec.summary;
    if(rec.details.noindex)$('meta[name="robots"]').content='noindex,follow,noarchive';
    for(const [key,value] of Object.entries({title:document.title,description:$('meta[name="description"]').content,image:new URL(rec.details.shareImage||rec.details.image||'assets/hero.webp',new URL(files,location.href)).href,url:'https://ototr.com/'+route(rec)}))if(value)$('meta[property="og:'+key+'"]').content=value;
    const ld=$('#record-schema');if(ld)ld.textContent=JSON.stringify(schema(rec,'https://ototr.com/',new URL(files,location.href).href));
   }
   const slot=branches.find(b=>b.slug===rec.scope);if(slot)selectBranch(slot.id);
  }else{
   dest.innerHTML='<div class="wrap inside"><h2>Yayın bulunamadı</h2><p>Bu içerik yayından kaldırılmış olabilir.</p><a class="text-action" href="'+base+'">Ana sayfaya dön</a></div>';
   setDock();
  }
 }
 filterArticles()
}
let marked=false;
branchList?.addEventListener('click',e=>{if(e.target.closest('[data-branch]'))marked=true});
function filterArticles(){
 const q=$('#query-blog');if(!q)return;
 const match=normalize(q.value.trim());let n=0;
 for(const a of $$('.story')){
  const show=normalize(a.innerText||a.textContent).includes(match);
  a.hidden=!show;if(show)n++;
 }
 for(const section of $$('.blog-section'))section.hidden=!$('.story:not([hidden])',section);
 $('#story-count').textContent=n? n+' yazı':'Bu arama için yazı bulunamadı.';
}
$('#query-blog')?.addEventListener('input',filterArticles);
if(!state.branch&&(!branchList||branchInfo?.hidden))setDock();
else setDock(branches.find(b=>b.id===(state.branch||branchId)));
filterArticles();
if(state.path==='yayin'&&new URLSearchParams(location.search).has('slug')){
 $('#publication').innerHTML='<div class="wrap inside"><p role="status">Yayın yükleniyor…</p></div>'
}
const api=window.OTOTR.api+'/content';
async function refreshPublic(){
 try{
  const response=await fetch(api,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(10000)});
  if(!response.ok)throw Error('network');
  const {items}=await response.json();
  if(!Array.isArray(items))throw Error('data');
  if(panel.open)panel.addEventListener('close',()=>populate(items),{once:true});else populate(items);
 }catch{
  if(state.path==='yayin'&&$('#publication [role=status]'))$('#publication').innerHTML='<div class="wrap inside"><p>Yayın servisine ulaşılamadı.</p><button class="text-action" id="retry">Tekrar Dene</button></div>';
  if($('#retry'))$('#retry').onclick=()=>location.reload();
 }
}
// Static published content stays independent of the editor service.
 // Only the unpublished-content preview needs the network.
 if(state.path==='yayin'&&new URLSearchParams(location.search).has('slug')){
  refreshPublic();
  window.addEventListener('pageshow',e=>{if(e.persisted)refreshPublic()});
 }


// Review carousel: mobile swipe, accessible controls and automatic advance.
// Pause on interaction, focus, visibility changes or reduced-motion preferences.
const reviewSection=document.querySelector('.customer-reviews');
if(reviewSection){
 const track=reviewSection.querySelector('.review-track'),cards=[...track.querySelectorAll('.customer-review')],dots=[...reviewSection.querySelectorAll('[data-review-dot]')];
 const reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let current=0,pausedUntil=0,stopped=false;
 const offset=i=>cards[i].offsetLeft-cards[0].offsetLeft;
 const max=()=>Math.max(0,track.scrollWidth-track.clientWidth);
 const lastIndex=()=>Math.max(0,cards.findIndex((_,i)=>offset(i)>=max()-3));
 const updateDots=()=>dots.forEach((d,j)=>{d.hidden=j>lastIndex();j===current?d.setAttribute('aria-current','true'):d.removeAttribute('aria-current')});
 const select=i=>{const count=lastIndex()+1;current=(i+count)%count;track.scrollTo({left:Math.min(offset(current),max()),behavior:reduced.matches?'instant':'smooth'});updateDots();};
 const pause=()=>{pausedUntil=Date.now()+12000};
 const pauseButton=reviewSection.querySelector('[data-review-pause]');
 pauseButton.addEventListener('click',()=>{stopped=!stopped;pauseButton.setAttribute('aria-pressed',String(stopped));pauseButton.setAttribute('aria-label',stopped?'Otomatik geçişi başlat':'Otomatik geçişi duraklat');pauseButton.textContent=stopped?'▶':'Ⅱ';});
 updateDots();addEventListener('resize',()=>{current=Math.min(current,lastIndex());updateDots()});
 reviewSection.querySelector('[data-review-prev]').addEventListener('click',()=>{pause();select(current-1)});
 reviewSection.querySelector('[data-review-next]').addEventListener('click',()=>{pause();select(current+1)});
 dots.forEach((d,i)=>d.addEventListener('click',()=>{pause();select(i)}));
 track.addEventListener('pointerdown',pause,{passive:true});track.addEventListener('wheel',pause,{passive:true});
 let debounce;
 track.addEventListener('scroll',()=>{clearTimeout(debounce);debounce=setTimeout(()=>{const x=track.scrollLeft;let closest=0;for(let i=1;i<cards.length;i++){if(Math.abs(Math.min(offset(i),max())-x)<Math.abs(Math.min(offset(closest),max())-x))closest=i;}current=closest;dots.forEach((d,j)=>j===current?d.setAttribute('aria-current','true'):d.removeAttribute('aria-current'));},180)},{passive:true});
 const timer=setInterval(()=>{if(stopped||reduced.matches||document.hidden||reviewSection.matches(':hover,:focus-within')||Date.now()<pausedUntil)return;const b=reviewSection.getBoundingClientRect();if(b.bottom<0||b.top>innerHeight)return;select(track.scrollLeft>=max()-3?0:current+1)},6500);
 addEventListener('pagehide',()=>clearInterval(timer),{once:true});
}
