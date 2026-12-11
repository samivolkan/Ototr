const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const isGrowthSummary=r=>r?.snapshot?.unit_id==='MGR-SEO'&&r.snapshot.kind==='unit_summary';
export function growthRows(reports){
 const unique=new Map();
 for(const r of reports.filter(isGrowthSummary)){
  const key=r.snapshot.summary_key;
  if(!key)continue;
  const previous=unique.get(key);
  if(!previous||r.version>previous.version)unique.set(key,r);
 }
 return [...unique.values()].filter(r=>['coordinator_pending','decision_pending'].includes(r.status)).map(r=>({
  id:'unit:'+r.id,recordId:r.id,source:'growth',from:'SEO',to:'COO',group:'action',
  title:'Dijital Büyüme · Birim özeti',state:r.status==='decision_pending'?'Sami’nin kararı bekleniyor':'Koordinatör incelemesinde',
  waiting:r.snapshot.result,report:r
 }));
}
export function renderGrowthSummary(r){
 const s=r.snapshot;
 const list=(values,empty)=>values?.length?'<ul>'+values.map(v=>`<li>${esc(v)}</li>`).join('')+'</ul>':`<p>${empty}</p>`;
 const evidence=(s.evidence||[]).map(v=>{
  let safe=false;try{safe=new URL(v.url).protocol==='https:';}catch{}
  return safe?`<a href="${esc(v.url)}" target="_blank" rel="noopener noreferrer">${esc(v.label)}</a>`:esc(v.label);
 }).join(' · ')||'Kanıt bekleniyor';
 const decision=r.status==='decision_pending'&&r.decision_question?esc(r.decision_question):'Şu anda kararınız beklenmiyor.';
 return `<section class="growth-summary" aria-label="Dijital Büyüme özeti"><h4>Sonuç</h4><p>${esc(s.result)}</p><h4>Kanıt</h4><p>${evidence}</p><h4>Engeller · Birim tamamlayacak</h4>${list(s.blockers,'Bildirilen engel yok.')}<h4>Sami’den beklenen karar</h4><p>${decision}</p><details><summary>Metrikler ve kapsam</summary><p>Organik: ${esc(s.organic||'Veri iletilmedi.')}</p><p>Ücretli: ${esc(s.paid||'Veri iletilmedi.')}</p><p>${esc(s.scope)}</p></details></section>`;
}
