const form=document.querySelector('[data-intake]');
const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new Date());
if(form){
 const kind={'randevu-form':'appointment','basvuru':'franchise','rapor-dogrulama':'report'}[form.dataset.intake];
 const out=form.querySelector('.intake-result'),btn=form.querySelector('button[type=submit]');
 function timeOptions(){
  const date=form.elements.preferredDate, time=form.elements.preferredTime;
  const selected=time.value, d=new Date(date.value+'T12:00:00Z'), weekend=[0,6].includes(d.getUTCDay());
  const start=weekend?540:510,end=weekend?1020:1110;
  time.replaceChildren(new Option('Saat seçin',''));
  for(let i=start;i<end;i+=30){const s=String(Math.floor(i/60)).padStart(2,'0')+':'+String(i%60).padStart(2,'0');time.add(new Option(s,s))}
  time.add(new Option('Fark etmez','Fark etmez'));if([...time.options].some(x=>x.value===selected))time.value=selected;
 }
 if(kind==='appointment'){
  const p=new URLSearchParams(location.search),b=form.elements.branchSlug,s=form.elements.service,d=form.elements.preferredDate;
  if([...b.options].some(x=>x.value===p.get('sube')))b.value=p.get('sube');
  if(p.has('paket')&&Number.isInteger(+p.get('paket'))&&+p.get('paket')>=0&&+p.get('paket')<4)s.selectedIndex=1+ +p.get('paket');
  d.min=today();d.max=new Date(Date.now()+90*86400000).toISOString().slice(0,10);
  d.addEventListener('change',timeOptions);b.addEventListener('change',timeOptions);timeOptions();
 }
 let last='',requestId='';
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(!form.reportValidity())return;
  const payload=Object.fromEntries(new FormData(form));
  for(const n of ['kvkkConsent','processingConsent','contactConsent'])if(form.elements[n])payload[n]=form.elements[n].checked;
  const signature=JSON.stringify(payload);if(signature!==last){last=signature;requestId=crypto.randomUUID()}
  payload.requestId=requestId;btn.disabled=true;out.dataset.error='false';out.textContent='İşlem yapılıyor…';
  try{
   const r=await fetch(window.OTOTR.intakeApi+'/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
   const result=await r.json();
   if(!r.ok||!result.ok)throw Error(result.error||'İşlem tamamlanamadı. Lütfen tekrar deneyin.');
   if(kind==='report'){
    const v=result.record||{};
    out.textContent='Rapor doğrulandı.'+[['Plaka',v.plate],['Tarih',v.date],['Şube',v.branch],['Paket',v.service],['Durum',v.status]].filter(x=>x[1]).map(([k,val])=>'\n'+k+': '+val).join('');
   }else{
    if(!result.referenceNo)throw Error('Kayıt onayı alınamadı. Lütfen yeniden deneyin.');
    out.textContent=(kind==='appointment'?'Randevu talebiniz alındı. Şubeniz tarih ve saat için sizinle iletişime geçecek.':'Başvurunuz alındı. Ekibimiz sizinle iletişime geçecek.')+'\nBaşvuru numaranız: '+result.referenceNo;
    form.reset();last='';requestId='';if(kind==='appointment')timeOptions();
   }
  }catch(err){out.dataset.error='true';out.textContent=err.name==='TimeoutError'?'Bağlantı zaman aşımına uğradı. Aynı bilgilerle yeniden deneyin.':(err.message==='Failed to fetch'?'Servise ulaşılamadı. Lütfen tekrar deneyin.':err.message)}
  finally{btn.disabled=false}
 });
}
