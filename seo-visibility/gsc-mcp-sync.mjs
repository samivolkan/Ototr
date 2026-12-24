const endpoint='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-mcp-sync';
async function request(action,extra={}){
 const session=await window.OTOTRGetERPAuthSession?.();
 if(!session?.access_token)throw Error('Bağlantı sahibi ERP oturumu gerekli.');
 const r=await fetch(endpoint,{method:'POST',cache:'no-store',signal:AbortSignal.timeout(180000),
  headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...extra})});
 const data=await r.json();
 if(!r.ok||!data.ok)throw Error(({OWNER_REQUIRED:'Bağlantı sahibi yetkisi gerekli.',SYNC_RUNNING:'Senkronizasyon zaten çalışıyor.',
  GOOGLE_RECONNECT_REQUIRED:'Google bağlantısını yeniden doğrulayın.',LOGIN_REQUIRED:'ERP oturumu gerekli.'})[data.error]||data.error||'İşlem başarısız.');
 return data;
}
function mount(){
 const panel=document.querySelector('#mcp-pilot');
 if(!panel||panel.querySelector('#mcp-sync'))return;
 const area=document.createElement('section');area.id='mcp-sync';panel.append(area);
 area.innerHTML='<h2>Otomatik SEO analizi</h2><article><p>Günlük senkronizasyon ve 28 günlük dönem karşılaştırması.</p><button data-load>Son durumu yükle</button> <button data-sync>Şimdi senkronize et</button><p role="status" data-msg></p><div data-report></div></article>';
 const msg=area.querySelector('[data-msg]'),report=area.querySelector('[data-report]');
 const buttons=[...area.querySelectorAll('button')];
 const el=(tag,txt)=>{const x=document.createElement(tag);x.textContent=txt;return x;};
 async function show(){
  const {state,changes}=await request('status');report.replaceChildren();
  report.append(el('p','Son başarılı senkronizasyon: '+(state.last_success||'Henüz yok')));
  if(state.last_error)report.append(el('p','Son hata: '+state.last_error));
  const p=state.payload;if(!p)return;
  report.append(el('p',p.period.startDate+' – '+p.period.endDate+' · Önceki '+p.previousPeriod.startDate+' – '+p.previousPeriod.endDate));
  report.append(el('p','Sorgu satırları: '+p.coverage.currentRows+' / '+p.coverage.previousRows+(p.coverage.capped?' · Satır sınırına ulaşıldı.':'')+' · Google tüm sorguları sağlamayabilir.'));
  for(const f of p.findings||[]){
   const card=document.createElement('article');card.append(el('h3',f.page),el('p',f.reason),el('p',f.action));
   const list=document.createElement('ul');for(const q of f.evidence)list.append(el('li',q.query+' · '+q.impressions+' gösterim · konum '+q.position.toFixed(1)+(q.previousClicks!=null?' · önceki tıklama '+q.previousClicks:'')+(q.otherPages?.length?' · diğer URL: '+q.otherPages.join(', '):'')));card.append(list);
   const b=el('button','Uygulanan değişikliği kaydet');b.onclick=async()=>{
    const note=window.prompt('Bu sayfada uygulanan değişikliği kısaca yazın.');
    if(!note?.trim())return;
    b.disabled=true;try{await request('applied',{page:f.page,note});await show();msg.textContent='Değişiklik kaydedildi.';}catch(e){msg.textContent=e.message;}finally{b.disabled=false;}
   };card.append(b);report.append(card);
  }
  if(changes.length){report.append(el('h3','Değişiklik takibi'));for(const c of changes){
   report.append(el('p',c.page+' · '+c.note+' · '+(c.measured_at?'Ölçüldü '+JSON.stringify(c.measurement):'28 günlük veri bekleniyor')));
  }}
 }
 async function run(sync){
  buttons.forEach(b=>b.disabled=true);msg.textContent=sync?'Google verileri çekiliyor…':'Durum yükleniyor…';
  try{if(sync)await request('sync');await show();msg.textContent=sync?'Senkronizasyon tamamlandı.':'Durum güncellendi.';}
  catch(e){msg.textContent=e.message;}finally{buttons.forEach(b=>b.disabled=false);}
 }
 buttons[0].onclick=()=>run(false);buttons[1].onclick=()=>run(true);
}
new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true});mount();
