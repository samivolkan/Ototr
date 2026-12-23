import {days,timingCells,wedge} from './social-timing-model.mjs';
const root=document.querySelector('#social-timing');
if(root){
 let channels=[],selected=null;
 const fmt=n=>n.toLocaleString('tr-TR',{maximumFractionDigits:1});
 const labels={instagram:'Instagram',linkedin:'LinkedIn',facebook:'Facebook',x:'X'};
 const platform=root.querySelector('[data-platform]'),range=root.querySelector('[data-range]');
 const chart=root.querySelector('[data-chart]'),detail=root.querySelector('[data-detail]'),recommend=root.querySelector('[data-recommend]'),status=root.querySelector('[data-status]');
 const motion=root.querySelector('[data-motion]');
 const preference=window.matchMedia('(prefers-reduced-motion: reduce)');
 let paused=preference.matches;
 function setMotion(){root.classList.toggle('motion-paused',paused);root.classList.toggle('motion-enabled',!paused);motion.setAttribute('aria-pressed',String(paused));motion.textContent=paused?'Hareketi aç':'Hareketi durdur';}
 motion.onclick=()=>{paused=!paused;setMotion();};
 preference.addEventListener('change',e=>{paused=e.matches;setMotion();});
 setMotion();
 function render(){
  const channel=channels.find(c=>c.platform===platform.value);
  const {cells,count,recommendations}=timingCells(channel?.posts||[],Number(range.value));
  const max=Math.max(0,...cells.map(c=>c.rate||0));
  const color=c=>c.rate===null?'#26334b':max===0?'#7667ab':`hsl(${260-220*c.rate/max} 75% ${54+12*c.rate/max}%)`;
  const hourLabels=[0,6,12,18].map(h=>{const a=h*Math.PI/12-Math.PI/2;return `<text x="${140+133*Math.cos(a)}" y="${144+133*Math.sin(a)}" text-anchor="middle" fill="#dbe5f7" font-size="9">${String(h).padStart(2,'0')}</text>`;}).join('');
  chart.innerHTML=`<svg viewBox="0 0 280 280" role="group" aria-label="Gün ve saat etkileşim ısı haritası">
   <g class="timing-slices">${cells.map((c,i)=>`<path class="timing-slice ${c.count?'has-data':''}" style="--reveal-delay:${c.day*85+c.hour*18}ms" d="${wedge(c.day,c.hour)}" fill="${color(c)}" ${c.count?'tabindex="0" role="button" aria-pressed="false"':''} data-cell="${i}" aria-label="${days[c.day]} ${c.hour}:00, ${c.count} gönderi"><title>${days[c.day]} ${c.hour}:00 · ${c.count} gönderi</title></path>`).join('')}</g>
   <g class="timing-labels" pointer-events="none">${hourLabels}<text x="140" y="137" text-anchor="middle" fill="white" font-size="17" font-weight="bold">${count}</text><text x="140" y="151" text-anchor="middle" fill="#c6d3e8" font-size="8">gönderi</text></g></svg>`;
  chart.classList.toggle('has-measurements',count>0);
  selected=null;detail.textContent=count?'Ayrıntı için renkli bir dilimi seçin.':'Bu kanal ve dönemde ölçülebilir gönderi bulunamadı.';
  recommend.innerHTML=recommendations.length?recommendations.map(c=>`<li>${days[c.day]} ${String(c.hour).padStart(2,'0')}:00 · %${fmt(c.rate)} · ${c.count} gönderi</li>`).join(''):'<li>Güvenilir öneri için veri yetersiz. En az 10 gönderi ve saat diliminde 3 örnek gerekir.</li>';
  status.textContent=channel?`@${channel.account_handle||'hesap belirtilmedi'} · Son veri alımı ${new Date(channel.captured_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})} · ${count} ölçülebilir gönderi`:'Bu kanal için doğrulanmış veri bağlantısı yok.';
  const select=e=>{const path=e.target.closest('[data-cell]');if(!path)return;const c=cells[Number(path.dataset.cell)];selected=c;
   chart.querySelectorAll('[data-cell]').forEach(p=>{const active=p===path;p.classList.toggle('is-selected',active);if(p.hasAttribute('role'))p.setAttribute('aria-pressed',String(active));});
   detail.textContent=c.count?`${days[c.day]} ${String(c.hour).padStart(2,'0')}:00 · ${c.count} gönderi · ${c.interactions} etkileşim · erişim ${c.reach} · %${fmt(c.rate||0)}`:'Bu dilimde ölçüm yok.';};
  chart.onclick=select;chart.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(e);}};
 }
 platform.onchange=render;range.onchange=render;render();
 async function load(){
  try{
   let session;
   if(typeof window.OTOTRGetERPAuthSession==='function')session=await window.OTOTRGetERPAuthSession();
   else {
    // Reuse the ERP client and its existing session on standalone office pages.
    const {r:supabase}=await import('../saha-satis/assets/feedbackLoader-puddZXLE.js');
    const {data,error}=await supabase.auth.getSession();if(error)throw Error('ERP oturumu okunamadı.');session=data.session;
   }
   if(!session?.access_token)throw Error('ERP oturumu gerekli.');
   const res=await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/rest/v1/rpc/social_timing_insights',{method:'POST',cache:'no-store',headers:{apikey:'sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE',Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:'{}'});
   const data=await res.json();if(!res.ok||data.source!=='social_timing_insights'||!Array.isArray(data.channels))throw Error('Yetki veya veri bağlantısı doğrulanamadı.');
   channels=data.channels.filter(c=>Object.hasOwn(labels,c.platform)&&Array.isArray(c.posts));render();
  }catch(e){status.textContent=e.message;chart.innerHTML='';recommend.innerHTML='';detail.textContent='';}
 }
 void load();
}
