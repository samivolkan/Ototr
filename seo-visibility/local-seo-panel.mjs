import {parseGrid, compareGrid, plan, risks, selectGoogleSources} from './local-seo-core.mjs?v=local-3';

const names = {nilufer:'Nilüfer', inegol:'İnegöl', gebze:'Gebze'};
const states = {pass:'Geçti', review:'İnceleme gerekli', unknown:'Doğrulanamadı'};
const urls={nilufer:'https://ototr.com/bursa/nilufer/oto-ekspertiz',inegol:'https://ototr.com/bursa/inegol/oto-ekspertiz',gebze:'https://ototr.com/kocaeli/gebze/oto-ekspertiz'};
async function googleRequest(action, fields={}) {
  const session=await window.OTOTRGetERPAuthSession?.();
  if(!session?.access_token)throw Error('ERP oturumu gerekli.');
  let response;
  try{response=await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-search',{
    method:'POST',cache:'no-store',signal:AbortSignal.timeout(60000),
    headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...fields})
  });}catch{throw Error('Google kaynak servisine ulaşılamadı.');}
  const data=await response.json();
  if(!response.ok)throw Error(({LOGIN:'ERP oturumu gerekli.',DENIED:'Bu rapor için yetki gerekli.',ONLY_OWNER:'Bağlantı sahibi yetkisi gerekli.'})[data.error]||'Google kaynak isteği tamamlanamadı.');
  return data;
}
const style = document.createElement('style');
style.textContent = `
.sc.local-seo-active .sc-body > :not(#local-seo-panel){display:none!important}
#local-seo-panel{padding:20px;overflow-wrap:anywhere}
#local-seo-panel article{border:1px solid #8885;border-radius:12px;padding:12px;margin:10px 0}
#local-seo-panel button,#local-seo-panel select,#local-seo-panel input{font:inherit;padding:8px;margin:5px;border:1px solid #8888;border-radius:8px}
#local-seo-panel a{text-decoration:underline;color:inherit}
#local-seo-panel li{margin:6px 0}
`;
document.head.append(style);
function el(tag, text) {const n=document.createElement(tag); if(text!==undefined)n.textContent=text; return n;}
function section(parent, title) {const a=el('article'); a.append(el('h3',title)); parent.append(a); return a;}
function mount() {
  const main=document.querySelector('main.sc.sd'), nav=main?.querySelector('nav'), body=main?.querySelector('.sc-body');
  if(!main||!nav||!body||nav.querySelector('[data-local-seo]'))return;
  const tab=el('button','Yerel SEO'); tab.type='button'; tab.dataset.localSeo='1'; tab.setAttribute('aria-pressed','false'); nav.append(tab);
  const panel=el('section'); panel.id='local-seo-panel'; panel.hidden=true; body.append(panel);
  panel.innerHTML='<h2>Şube bazlı Yerel SEO</h2><p>Açık sayfa kontrolleri, yetkili Google verileri ve risk değerlendirmesi.</p><label>Şube <select data-branch><option value="nilufer">Nilüfer</option><option value="inegol">İnegöl</option><option value="gebze">Gebze</option></select></label><p data-status role="status"></p><div data-public></div><article><h3>Google kaynakları</h3><p>Yetkili ERP oturumu gerekir. Son kayıtlı kaynak durumu okunur. Haritalar sırası ayrıca ölçülür.</p><button type="button" data-google>Kaynak durumunu oku</button><div data-google-result role="status"></div></article><article><h3>Geo-grid karşılaştırması</h3><p>Aynı sorgu, cihaz, dil, saat ve koordinatlarla alınmış CSV ölçümlerini kullanın. Dosya tarayıcıda kalır. Sıralanmayan ölçülmüş noktalar için NR yazın. Ölçülmeyen noktaları eklemeyin.</p><label>CSV dosyası <input type="file" accept=".csv,text/csv" data-grid></label><button type="button" data-template>CSV başlığını indir</button><div data-grid-result role="status"></div></article><div data-plan></div><div data-risk></div>';
  const q=s=>panel.querySelector(s);
  const live=section(panel,'Yetkili Google dizin denetimi');
  live.append(el('p','Google URL Denetimi, seçili şubenin son dizin kaydını sorgular. Canlı URL testi değildir.'));
  const audit=el('button','Google dizin kaydını sorgula');audit.type='button';live.append(audit);
  const auditResult=el('div');auditResult.setAttribute('role','status');live.append(auditResult);
  let report=null, grid=[], generation=0;
  const branch=()=>q('[data-branch]').value;
  function publicReport(){
    const target=q('[data-public]'); target.replaceChildren();
    if(!report)return;
    const b=report.branches.find(x=>x.id===branch()); if(!b)return;
    const a=section(target,names[b.id]+' · Açık sayfa denetimi');
    a.append(el('p','Son ölçüm '+new Date(report.checkedAt).toLocaleString('tr-TR')+' · '+b.url));
    const list=el('ul');
    for(const c of b.checks){const item=el('li',states[c.result]+' · '+c.label+' — '+c.evidence); if(c.result!=='pass')item.append(el('p',c.action)); list.append(item);}
    a.append(list,el('p','Bu kontrol GBP doğrulamasını, Google dizinini veya sıralamayı kanıtlamaz.'));
    const link=el('a','Şube sayfasını aç'); link.href=b.url; a.append(link);
  }
  function gridReport(){
    const target=q('[data-grid-result]');target.replaceChildren();
    const groups=compareGrid(grid,branch());
    if(!groups.length){target.append(el('p','Bu şube için yüklenmiş ölçüm yok.'));return;}
    const pct=x=>x===null?'—':Math.round(x*100)+'%';
    for(const g of groups)target.append(el('p',g.query+' · '+g.date+' · '+g.points+' nokta · İlk 3 payı '+pct(g.top3)+
      (g.previousDate?' · Önceki '+g.previousDate+' · Ortak '+g.matched+' nokta: '+pct(g.previousMatchedTop3)+' → '+pct(g.matchedTop3):' · Önceki ölçüm yok')));
  }
  const p=section(q('[data-plan]'),'12 haftalık çalışma planı');
  const pl=el('ol');for(const [period,title,desc] of plan){const li=el('li');li.append(el('strong',period+' · '+title),el('p',desc));pl.append(li);}p.append(pl);
  const r=section(q('[data-risk]'),'Riskli yöntemler');
  for(const [title,desc,level] of risks){const d=el('details');d.append(el('summary',level+' · '+title),el('p',desc));r.append(d);}
  const ref=el('a','Google yorum politikası');ref.href='https://support.google.com/business/answer/7400114?hl=tr';r.append(ref);
  const spam=el('a','Google arama spam politikası');spam.href='https://developers.google.com/search/docs/essentials/spam-policies?hl=tr';r.append(el('p'),spam);
  tab.addEventListener('click',()=>{
    main.classList.remove('gsc-opportunities-active','llms-audit-active');
    main.classList.add('local-seo-active'); panel.hidden=false;
    nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));
  });
  nav.addEventListener('click',e=>{if(e.target.closest('button')&&!tab.contains(e.target)){
    main.classList.remove('local-seo-active');panel.hidden=true;tab.setAttribute('aria-pressed','false');
  }},true);
  q('[data-branch]').addEventListener('change',()=>{generation++;q('[data-google-result]').replaceChildren();auditResult.replaceChildren();audit.disabled=false;publicReport();gridReport();});
  audit.addEventListener('click',async()=>{
    const id=branch(), gen=generation;
    audit.disabled=true;auditResult.textContent='Yetkili denetim çalışıyor…';
    try{
      const result=await googleRequest('inspect',{url:urls[id]});
      if(gen!==generation)return;
      auditResult.replaceChildren();
      auditResult.append(el('p','Dizin durumu: '+(result.state||'Bilinmiyor')+' · '+(result.reason||'Açıklama yok')),
        el('p','Son tarama: '+(result.crawl||'Bilinmiyor')+' · Sorgu: '+(result.checked||'Bilinmiyor')));
    }catch(e){if(gen===generation)auditResult.textContent=e.message||'Denetim tamamlanamadı.';}
    finally{if(gen===generation)audit.disabled=false;}
  });
  q('[data-google]').addEventListener('click',async()=>{
    const id=branch(), gen=generation, target=q('[data-google-result]');
    target.textContent='Yetkili kaynak durumu okunuyor…';
    try{
      const data=selectGoogleSources(await googleRequest('status'),urls[id]);
      if(gen!==generation)return;
      target.replaceChildren();
      if(!data.known){target.append(el('p','Şube Google envanterinde bulunamadı.'));return;}
      const m=data.performance?.total;
      target.append(el('p',m?'GSC · '+(data.period?.start||'')+' – '+(data.period?.end||'')+' · Tıklama '+m.clicks+' · Gösterim '+m.impressions:'GSC · Şubeye ait kayıt yok.'));
      const p=data.profile;
      target.append(el('p',p?'GBP · '+p.profileTitle+' · Son alım '+p.checked+' · Arama '+(p.calls??'—')+' · Yol tarifi '+(p.directions??'—')+' · Web '+(p.website??'—'):'GBP · '+(data.profileError==='PROFILE_UNMATCHED'?'Tekil profil eşleşmesi yok. Şubeler → Profil bağla ekranında Google hesabının erişimini kontrol edin.':data.profileError?'Son alım hatalı.':'Doğrulanmış profil verisi yok.')));
      target.append(el('p','GBP etkileşimleri ve GSC tıklamaları ayrı kaynaklardır. Geo-grid sıralaması bu veriden türetilmez.'));
    }catch(e){if(gen===generation)target.textContent=e.message||'Kaynak okunamadı.';}
  });
  q('[data-grid]').addEventListener('change',async e=>{
    const file=e.target.files?.[0];if(!file)return;
    try{if(file.size>5_000_000)throw Error('CSV en fazla 5 MB olabilir.');grid=parseGrid(await file.text());gridReport();}
    catch(err){grid=[];q('[data-grid-result]').textContent=err.message;}
  });
  q('[data-template]').addEventListener('click',()=>{
    const url=URL.createObjectURL(new Blob(['branch,query,lat,lon,rank,date\n'],{type:'text/csv;charset=utf-8'}));
    const a=el('a');a.href=url;a.download='ototr-geo-grid.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  window.addEventListener('pagehide',()=>{generation++;grid=[];auditResult.replaceChildren();q('[data-google-result]').replaceChildren();q('[data-grid-result]').replaceChildren();q('[data-grid]').value='';});
  fetch(new URL('./local-seo-audit.json',import.meta.url),{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error();return r.json();})
    .then(r=>{report=r;publicReport();}).catch(()=>{q('[data-public]').textContent='Açık sayfa raporu yüklenemedi.';});
  gridReport();
}
new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true});
mount();
