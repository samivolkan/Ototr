// Read-only office summary link; existing legacy summaries retain their own labels.
const link=document.createElement('a');link.className='quiet-button';link.href='records.html';link.textContent='Ajan kayıtları ve görevler';document.querySelector('.topbar')?.append(link);
if(['localhost','127.0.0.1'].includes(location.hostname)){
 const box=document.createElement('div');box.className='team-note';box.id='standardRecordsSummary';document.querySelector('.sidebar-footer')?.before(box);
 try{const r=await fetch('/api/records/state');if(!r.ok)throw Error();const s=(await r.json()).ozet;box.textContent=`Standart kayıtlar: ${s.sami_kuyrugu_sayisi} Sami kararı · ${s.bugun_kalan_dk} dk kalan · ${s.tamamlanan.length} kanıtlı tamamlanan`;}
 catch{box.textContent='Standart kayıt servisi: bağlantı eksik';}
}
