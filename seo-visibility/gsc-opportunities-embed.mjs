const style=document.createElement('style');
style.textContent=`
.sc.gsc-opportunities-active .sc-body > :not(#opportunities){display:none!important}
#opportunities{padding:20px;min-width:0;color:inherit}
#opportunities article{border:1px solid #8885;border-radius:12px;padding:16px;margin:14px 0;overflow-wrap:anywhere}
#opportunities button,#opportunities input,#opportunities textarea{font:inherit;padding:9px 12px;margin:5px;border:1px solid #8887;border-radius:8px}
#opportunities textarea{display:block;width:min(95%,650px);min-height:70px}
#opportunities pre{white-space:pre-wrap;overflow-wrap:anywhere}
`;
document.head.append(style);
let mounted=false;
function mount(){
 const main=document.querySelector('main.sc.sd'),nav=main?.querySelector('nav'),body=main?.querySelector('.sc-body');
 if(!main||!nav||!body||nav.querySelector('[data-gsc-opportunities]'))return;
 const button=document.createElement('button');button.type='button';button.dataset.gscOpportunities='1';
 button.textContent='GSC fırsatları';button.setAttribute('aria-pressed','false');
 nav.append(button);
 if(!document.querySelector('#opportunities')){
  const panel=document.createElement('section');panel.id='opportunities';panel.hidden=true;
  panel.innerHTML='<h2>GSC fırsatları</h2><p>Son 28 günün 31–50 ve 51+ konumlu sorgularını inceleyin. Öneriler editör kontrolü gerektirir.</p><button type="button" id="loadOpportunities">Search Console verisini getir</button><p id="opportunityStatus" role="status"></p><div id="opportunityResults"></div>';
  body.append(panel);
 }
 const panel=document.querySelector('#opportunities');
 function activate(){
  main.classList.add('gsc-opportunities-active');panel.hidden=false;
  nav.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
  main.querySelector('.sd-toggle[aria-expanded=true]')?.click();
 }
 button.addEventListener('click',e=>{e.stopPropagation();activate();});
 nav.addEventListener('click',e=>{
  if(e.target.closest('[data-gsc-opportunities]'))return;
  if(e.target.closest('button')){main.classList.remove('gsc-opportunities-active');panel.hidden=true;button.setAttribute('aria-pressed','false');}
 },true);
 if(!mounted){mounted=true;import('../ajan-ofisi/seo-opportunities.mjs').catch(()=>{document.querySelector('#opportunityStatus').textContent='Analiz aracı yüklenemedi.';});}
 if(new URLSearchParams(location.search).get('opportunities')==='1')activate();
}
new MutationObserver(mount).observe(document.documentElement,{childList:true,subtree:true});
mount();
