const style=document.createElement('style');
style.textContent=`
.sc.mcp-pilot-active .sc-body > :not(#mcp-pilot){display:none!important}
#mcp-pilot{padding:20px;overflow-wrap:anywhere}
#mcp-pilot article{border:1px solid #8885;padding:14px;border-radius:12px;margin:12px 0}
#mcp-pilot button{font:inherit;padding:9px 14px;border:1px solid #8888;border-radius:8px}
`;
document.head.append(style);
function mount(){
  const main=document.querySelector('main.sc.sd'),nav=main?.querySelector('nav'),body=main?.querySelector('.sc-body');
  if(!main||!nav||!body||nav.querySelector('[data-mcp-pilot]'))return;
  const tab=document.createElement('button');tab.type='button';tab.dataset.mcpPilot='1';tab.textContent='GSC MCP test';tab.setAttribute('aria-pressed','false');nav.append(tab);
  const panel=document.createElement('section');panel.id='mcp-pilot';panel.hidden=true;
  panel.innerHTML='<h2>Google Search Console MCP denemesi</h2><article><p>Mevcut Google bağlantısının salt okunur yetkisiyle Google MCP sunucusunu test eder. Üretim SEO bağlantısı değişmez.</p><button type="button" data-run>Bağlantıyı test et</button><p role="status" data-status></p><div data-result></div></article><p>Test, OTOTR mülkünü listeler ve son tamamlanmış 7 günlük dönemden en fazla 5 sayfayı sorgular. Bağlantı sahibi oturumu gerekir.</p>';
  body.append(panel);
  const button=panel.querySelector('[data-run]'),status=panel.querySelector('[data-status]'),result=panel.querySelector('[data-result]');
  tab.addEventListener('click',()=>{
    main.classList.remove('gsc-opportunities-active','llms-audit-active','local-seo-active');
    main.classList.add('mcp-pilot-active');panel.hidden=false;
    nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));
  });
  nav.addEventListener('click',e=>{if(e.target.closest('button')&&!tab.contains(e.target)){
    main.classList.remove('mcp-pilot-active');panel.hidden=true;tab.setAttribute('aria-pressed','false');
  }},true);
  button.addEventListener('click',async()=>{
    button.disabled=true;status.textContent='Google MCP bağlantısı test ediliyor…';result.replaceChildren();
    try{
      const session=await window.OTOTRGetERPAuthSession?.();
      if(!session?.access_token)throw Error('Bağlantı sahibi ERP oturumu gerekli.');
      const response=await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-mcp-pilot',{
        method:'POST',cache:'no-store',signal:AbortSignal.timeout(100000),
        headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'
      });
      const data=await response.json();
      if(!response.ok||!data.ok){
        const errors={LOGIN_REQUIRED:'ERP oturumu gerekli.',OWNER_REQUIRED:'Bağlantı sahibi yetkisi gerekli.',
          GSC_NOT_CONFIGURED:'GSC bağlantısı bulunamadı.',GSC_SCOPE_REQUIRED:'GSC okuma izni eksik.',
          GOOGLE_RECONNECT_REQUIRED:'Google bağlantısını yeniden doğrulamak gerekiyor.',MCP_HTTP_401:'Google MCP bu yetkiyi kabul etmedi.',
          PROPERTY_NOT_VISIBLE:'OTOTR mülkü MCP üzerinden görünmüyor.'};
        throw Error(errors[data.error]||'MCP testi tamamlanamadı ('+(data.error||response.status)+').');
      }
      status.textContent='MCP bağlantısı ve sorgu başarılı · '+data.checkedAt;
      const p=document.createElement('p');p.textContent=data.property+' · '+data.period.startDate+' – '+data.period.endDate;result.append(p);
      const list=document.createElement('ul');
      for(const r of data.rows||[]){const li=document.createElement('li');li.textContent=(r.page||'Sayfa')+' · '+r.clicks+' tıklama · '+r.impressions+' gösterim';list.append(li);}
      result.append(list);
    }catch(e){status.textContent=e.message||'MCP testi başarısız.';}
    finally{button.disabled=false;}
  });
  window.addEventListener('pagehide',()=>{result.replaceChildren();status.textContent='';});
}
new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true});
mount();
