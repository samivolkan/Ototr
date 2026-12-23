const status=document.querySelector('#opportunityStatus');
const results=document.querySelector('#opportunityResults');
const day=d=>d.toISOString().slice(0,10);
const shift=(s,n)=>day(new Date(Date.parse(s+'T12:00:00Z')+n*86400000));
async function request(action,fields){
 const session=await window.OTOTRGetERPAuthSession?.();
 if(!session?.access_token)throw Error('ERP oturumu gerekli.');
 const response=await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-search',{
   method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},
   body:JSON.stringify({action,...fields}),signal:AbortSignal.timeout(120000)
 });
 const body=await response.json();if(!response.ok)throw Error(body.error||'İşlem başarısız.');return body;
}
function element(tag,text){const e=document.createElement(tag);e.textContent=text;return e;}
function download(name,body,type){
 const url=URL.createObjectURL(new Blob([body],{type}));
 const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.querySelector('#loadOpportunities').onclick=async()=>{
 const button=document.querySelector('#loadOpportunities');button.disabled=true;results.replaceChildren();status.textContent='Veri alınıyor…';
 try{
  const end=shift(day(new Date()),-3),start=shift(end,-27);
  const data=await request('opportunities',{start,end});
  status.textContent=start+' – '+end+' · '+data.rows+' satır'+(data.limited?' · Kaynak satır sınırına ulaşıldı.':'');
  for(const item of data.items){
   const card=element('article','');card.append(element('h3',item.page),element('p',item.reason+' Gösterim '+item.impressions));
   card.append(element('p',item.content?'Başlıklar: '+item.content.headings.join(' · '):'Sayfa içeriği doğrulanamadı.'));
   for(const q of item.queries.slice(0,15)){
    const gap=item.content?.queries.find(v=>v.query===q.query);
    card.append(element('p',q.query+' · '+q.position.toFixed(1)+' · '+q.impressions+' gösterim · '+q.intent));
    card.append(element('p',q.change+(gap?.possibleGap?' · Bazı sözcükler HTML içinde bulunamadı. Editör kontrolü gerekli.':'')));
    if(q.otherPages.length)card.append(element('p','Aynı sorgudaki diğer URL’ler: '+q.otherPages.join(', ')+' · Çakışma doğrulanmadı.'));
   }
   results.append(card);
  }
  const md=element('button','Markdown indir');md.onclick=()=>download('ototr-gsc-'+end+'.md','# OTOTR GSC analizi\n\n'+JSON.stringify(data,null,2)+'\n\nArama niyetini ve mevcut sayfayı değerlendir. En önemli 10 işi gerekçelendir. Eksik veri uydurma.','text/markdown');
  const date=document.createElement('input');date.type='date';date.value=day(new Date());date.setAttribute('aria-label','Değişiklik tarihi');
  const note=document.createElement('textarea');note.placeholder='Uygulanan değişikliği ve URL’yi yazın';
  const save=element('button','Değişiklik kaydını indir');
  save.onclick=()=>{
    if(!note.value.trim()||!date.value||date.value<end||date.value>day(new Date())){status.textContent='Geçerli değişiklik tarihi ve açıklama gerekli.';return;}
    download('ototr-gsc-kayit-'+date.value+'.json',JSON.stringify({version:2,changed:date.value,note:note.value,baseline:data},null,2),'application/json');
  };
  results.prepend(md,date,note,save);
 }catch(e){status.textContent=e.message;}finally{button.disabled=false;}
};
const file=document.createElement('input');file.type='file';file.accept='.json';file.setAttribute('aria-label','Değişiklik kaydını seç');
document.querySelector('#opportunities').append(element('h3','28 gün sonra ölçüm'),file);
file.onchange=async()=>{
 try{
  const record=JSON.parse(await file.files[0].text());
  if(record.version!==2||!record.baseline?.items||!/^\d{4}-\d\d-\d\d$/.test(record.changed))throw Error('Geçersiz kayıt.');
  const start=shift(record.changed,1),end=shift(start,27);
  if(end>shift(day(new Date()),-3))throw Error('28 günlük dönem henüz tamamlanmadı.');
  const cohort=record.baseline.items.map(p=>({page:p.page,queries:p.queries.slice(0,100).map(q=>q.query)}));
  const measured=await request('measureOpportunities',{start,end,cohort});
  const box=element('pre','Önce '+record.baseline.start+' – '+record.baseline.end+' / Sonra '+start+' – '+end+'\n'+record.note+'\n');
  for(const p of measured.results){
    const old=record.baseline.items.find(x=>x.page===p.page);
    for(const q of p.queries){
      const b=old?.queries.find(x=>x.query===q.query);
      box.textContent+=p.page+' · '+q.query+' · '+(b?.impressions??'—')+' → '+(q.metrics?.impressions??'veri yok')+' gösterim\n';
    }
  }
  box.textContent+='Eksik satırlar sıfır kabul edilmez. Değişim tek başına nedensellik göstermez.';
  results.prepend(box);status.textContent='Aynı sorgu ve URL’lerle ölçüm tamamlandı.';
 }catch(e){status.textContent=e.message;}
};
