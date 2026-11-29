// Live aggregate-only read. No demo fallback and no reply publication action.
(function(){'use strict';let busy=false,lastAt=0;
 const button=()=>document.querySelector('.room-label[data-team="REV"]');
 function textPart(b,cls,text){let el=b.querySelector('.'+cls);if(!el){el=document.createElement('span');el.className=cls;b.append(el);}el.textContent=text;return el;}
 function paint(s){const b=button();const live=!!s;window.dispatchEvent(new CustomEvent('review-office-status',{detail:s}));
  if(b){b.dataset.source=live?'live':'unavailable';b.classList.toggle('working',live&&s.preparing>0);b.classList.toggle('reviewing',live&&s.waiting+s.human>0);b.querySelector('.room-name').textContent='Yorum Ekibi';
   textPart(b,'room-live-source',live?'CANLI':'BAĞLANTI BEKLENİYOR');
   textPart(b,'room-work-status',live?(s.preparing+s.waiting+s.human?`${s.preparing+s.waiting+s.human} iş bekliyor`:'Bekleyen iş yok'):'Güncel durum doğrulanamadı');
   const time=live?new Date(lastAt).toLocaleTimeString('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit'}):'';
   textPart(b,'room-live-time',live?'Son kontrol '+time:'İş sayısı gösterilmiyor');
   b.title=live?`Canlı: ${s.preparing} hazırlanıyor · ${s.waiting} süre bekliyor · ${s.human} insan incelemesi · ${s.published} doğrulanmış yayın · Son kontrol ${time}`:'Canlı yorum bağlantısı doğrulanamadı; örnek veri gösterilmez.';
  }
  document.querySelector('#reviewHandoff')?.classList.toggle('visible',live&&s.human>0);
  document.querySelector('[data-department="REV"]')?.classList.toggle('running',live&&s.preparing>0);
 }
 async function poll(){if(busy||document.hidden)return;busy=true;try{
  const auth=await window.OTOTRGetERPAuthSession?.();if(!auth?.access_token)throw Error('Oturum yok');
  const r=await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth',{method:'POST',headers:{Authorization:`Bearer ${auth.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({action:'office_review_status',branch_id:'branch-google-nilufer'}),signal:AbortSignal.timeout(15000)});
  if(!r.ok)throw Error('Okuma başarısız');const {summary:s}=await r.json();
  if(!s||!['preparing','waiting','human','published'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0))throw Error('Geçersiz özet');
  lastAt=Date.now();paint(s);
 }catch{lastAt=0;paint(null);}finally{busy=false;}}
 let attempts=0;const start=setInterval(()=>{if(window.OTOTRGetERPAuthSession||++attempts>=20){clearInterval(start);poll();}},500);
 setInterval(poll,30000);window.addEventListener('office-review-changed',poll);
 const expire=()=>{if(lastAt&&Date.now()-lastAt>90000){lastAt=0;paint(null);}};
 setInterval(expire,5000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){expire();poll();}});
})();
