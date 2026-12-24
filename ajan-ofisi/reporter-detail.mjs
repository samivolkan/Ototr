import {isGrowthSummary,renderGrowthSummary} from './unit-summary.mjs?v=1';
import {reportTitle,reportPeriods,states,dimensions,compare,goalActual} from './reporter-model.mjs?v=live-review-1';

export const escapeHtml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const e=escapeHtml;
const number=value=>typeof value==='number'&&Number.isFinite(value)?value.toLocaleString('tr-TR',{maximumFractionDigits:2}):'—';
const stamp=value=>Number.isFinite(Date.parse(value))?new Date(value).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul',day:'2-digit',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'}):'Henüz kaydedilmedi';
const icons={report:'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',check:'M5 12l4 4L19 6',clock:'M12 8v4l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',attention:'M12 8v5 M12 17h.01 M3 20L12 3l9 17z',people:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M13 3a4 4 0 0 1 0 8 M22 21v-2a4 4 0 0 0-3-3.87 M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',arrow:'M5 12h14 M13 6l6 6-6 6',source:'M4 5h16v14H4z M4 10h16 M9 10v9',activity:'M3 12h4l3-8 4 16 3-8h4'};
const icon=(name,cls='')=>`<svg class="rd-icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]||icons.report}"/></svg>`;

function metricCards(r,actions){
 const row=r.snapshot.sections.find(s=>s.id==='review_agent')?.rows?.[0];
 const v={...(row?.fresh===true?row.values||{}:{})};
 const current=r.snapshot.coordinator_review?.current_counts;
 if(current){for(const key of ['published','human','failed','unknown'])v['agent_'+key]=current[key];}
 const live=r.period==='live'&&row;
 const cards=live?[
  ['Yayın sonucu belirsiz',v.agent_unknown,'Tekrar göndermeden Google’da doğrula','attention',v.agent_unknown?'red':'success'],
  ['İnsan incelemesi',v.agent_human,'Yetkili ekip değerlendirecek','people',v.agent_human?'amber':'success'],
  ['Hata kaydı',v.agent_failed,'Teknik kontrol gerekiyor','attention',v.agent_failed?'red':'success']
 ]:[
  ['Rapor başlığı',r.snapshot.sections.length,'Bu raporun kapsamı','report','neutral'],
  ['Veri bulunan başlık',r.snapshot.sections.filter(s=>s.rows?.some(x=>x.fresh===true)).length,'En az bir güncel kaynak kaydı','source','success'],
  ['Dönem hedefi',r.snapshot.sections.reduce((n,s)=>n+(s.config?.goals||[]).filter(g=>g.period===r.period).length,0),'Tanımlanmış karşılaştırmalar','activity','neutral'],
  ['Açık takip aksiyonu',actions.filter(a=>a.report_id===r.id&&a.status==='open').length,'Bu rapora bağlı işler','clock','amber']
 ];
 if(live&&current)cards.push(['Yayın doğrulaması',v.agent_unknown,'Google sonucu bekleniyor','clock','amber']);
 return `<div class="rd-kpis" aria-label="Rapor özeti">${cards.map(([label,value,note,i,tone])=>`<article class="rd-kpi ${tone}"><div class="rd-kpi-top"><span>${e(label)}</span>${icon(i)}</div><strong>${number(value)}</strong>${typeof value==='number'?'':'<small>Veri bekleniyor</small>'}</article>`).join('')}</div>`;
}

function flow(r){
 const returned=r.status==='revision_requested',presented=!!r.presented_at,reviewed=!!r.reviewed_at;
 const stages=[
  ['Raportör',returned?'Düzeltme bekliyor':'Rapor oluşturuldu',returned?'current':'done',r.created_at],
  ['Koordinatör',returned?'Yeniden inceleme bekleniyor':reviewed?'İnceleme kaydedildi':'Analiz ve yönlendirme bekliyor',returned?'next':reviewed?'done':'current',r.reviewed_at],
  ['Yönetim',presented?'Rapora erişim sunuldu':'Sunum bekleniyor',presented?'done':reviewed&&!returned?'current':'next',r.presented_at],
  ['Karar',r.status==='decided'?'Karar kaydedildi':r.status==='decision_pending'?'Kararın bekleniyor':r.reviewed_at&&!r.decision_question?'Karar gerekmiyor':'Gerekirse karar istenir',r.status==='decided'?'done':r.status==='decision_pending'?'current':'next',r.decided_at]
 ];
 return `<details class="rd-panel rd-flow"><summary>Rapor hangi aşamada?</summary><ol>${stages.map(([label,note,state,time],i)=>`<li class="${state}" ${state==='current'?'aria-current="step"':''}><span class="rd-step">${state==='done'?icon('check'):i+1}</span><div><b>${label}</b><p>${note}</p>${time?`<time datetime="${e(time)}">${stamp(time)}</time>`:''}</div></li>`).join('')}</ol></details>`;
}

function measurements(r){return r.snapshot.sections.map(s=>{
 const rows=s.rows||[],goals=(s.config?.goals||[]).filter(g=>g.period===r.period);
 return `<details class="report-section rd-panel"><summary><span>${icon('activity')}${r.snapshot.coordinator_review?'İlk rapor ölçümleri · '+e(stamp(r.created_at)):e(s.name)}</span><small>${s.coverage==='complete'?'Doğrulanmış kayıtlar':s.coverage==='missing'?'Kaynak bekleniyor':'Kısmi kapsam'}</small></summary><div class="rd-measure-content">${rows.map(row=>{
  const previous=s.previous_rows?.find(p=>p.branch===row.branch&&p.fresh===true),hasPrevious=!!previous;
  return `<div class="rd-row-meta"><b>${e(row.label||row.branch)}</b><span>${e(row.region||'')} · ${row.fresh===true?'Kayıtlı kaynak okuması':'Güncellik doğrulanmadı'}</span></div><div class="rd-table-wrap"><table><thead><tr><th scope="col">Ölçüm</th><th scope="col">Gerçekleşen</th>${hasPrevious?'<th scope="col">Önceki dönem</th>':''}</tr></thead><tbody>${(s.metrics||[]).map(m=>`<tr><td>${e(m.label)}</td><td class="rd-value">${row.fresh===true&&typeof row.values?.[m.id]==='number'?number(row.values[m.id]):'<span class="rd-no-data">Veri bekleniyor</span>'}</td>${hasPrevious?`<td>${number(previous.values?.[m.id])}</td>`:''}</tr>`).join('')}</tbody></table></div>${!hasPrevious?'<p class="rd-table-note">Karşılaştırılabilir önceki kayıt bulunmuyor; değişim oranı hesaplanmadı.</p>':''}`;
 }).join('')||`<p class="rd-empty-data">Bu başlıkta doğrulanmış ölçüm yok. Veri eksikliği sıfır sonuç olarak değerlendirilmez.</p><p class="rd-table-note">${(s.metrics||[]).map(m=>e(m.label)).join(' · ')}</p>`}
 ${goals.length?`<div class="rd-targets"><h4>Hedef karşılaştırması</h4>${goals.map(g=>{const actual=goalActual(s,g),c=compare(actual,g.value,g.direction),threshold=Number.isFinite(s.config.threshold)?s.config.threshold:10,exceeded=c&&!c.met&&(c.percent===null||Math.abs(c.percent)>=threshold);return `<div class="${exceeded?'rd-target-warning':''}"><b>${e(s.metrics.find(m=>m.id===g.metric)?.label||g.metric)}</b><span>${e(dimensions[g.dimension]||g.dimension)} · ${e(g.scope)}</span><p>${number(actual)} / hedef ${number(g.value)} · ${c?`Fark ${number(c.delta)} (${c.percent===null?'oran hesaplanamaz':number(c.percent)+'%'}) · ${c.met?'Hedef karşılandı':exceeded?'Uyarı eşiği aşıldı':'Hedef karşılanmadı'}`:'Karşılaştırma için doğrulanmış kapsam gerekiyor'}</p></div>`;}).join('')}</div>`:r.period!=='live'?'<p class="rd-table-note">Bu dönem için hedef tanımlanmamış.</p>':''}
 <details class="rd-source"><summary>Kaynak ve kapsam bilgisi</summary><p>${e(s.source)}</p><p>${e(s.limitation)}</p><small>Kırılımlar: ${(s.config?.dimensions||[]).map(k=>e(dimensions[k]||k)).join(' · ')}</small></details></div></details>`;
 }).join('');}

function reviewControls(r,isOwner){
 let html='';
 if(['coordinator_pending','revision_requested'].includes(r.status))html+=`<details class="rd-editor rd-panel"><summary>${icon('report')}${r.reviewed_at?'İnceleme notlarını düzenle':'Nasıl karar veriyorum?'}<span>Yanıt veya yönlendirme değişikliği gerekirse</span></summary><div class="rd-editor-body"><p>Değerlendirme ve sonraki adımı aşağıdaki alanlarda gözden geçirebilirsin. CEO kararı gereken soruyu da burada düzenleyebilirsin.</p><form data-review="${e(r.id)}"><label>Değerlendirme<textarea name="analysis" required minlength="10" maxlength="4000">${e(r.analysis||'')}</textarea></label><label>Yönlendirme ve sonraki adımlar<textarea name="directions" required minlength="5" maxlength="4000">${e(r.directions||'')}</textarea></label><label>CEO’ya iletilecek karar sorusu <span class="rd-optional">Gerekiyorsa</span><textarea name="question" maxlength="2000" placeholder="Yönetim kararı gerekiyorsa soruyu ve seçenekleri belirtin.">${e(r.decision_question||'')}</textarea></label><button class="primary">İncelemeyi kaydet</button></form></div></details>`;
 if(r.status==='coordinator_pending'&&r.reviewed_at)html+=`<section class="rd-panel rd-publish"><div><h3>${r.decision_question?'CEO kararına sunmaya hazır':'Yönetime sunmaya hazır'}</h3><p>${r.decision_question?'Bu işlem raporu CEO karar kuyruğuna taşır.':'Koordinatör incelemesi tamamlandı.'}</p></div><button class="primary" data-present="${e(r.id)}">${r.decision_question?'CEO kararı için sun':'Yönetime sun'} ${icon('arrow')}</button></section>`;
 if(r.status==='coordinator_pending')html+=`<details class="rd-editor rd-panel"><summary>${icon('arrow')}Düzeltme talebi<span>Gerekçe ile geri gönder</span></summary><div class="rd-editor-body"><form data-return="${e(r.id)}"><label>Düzeltme gerekçesi<textarea name="note" required minlength="5" maxlength="2000"></textarea></label><button>Düzeltme iste</button></form></div></details>`;
 if(r.status==='revision_requested'&&r.period!=='live')html+=`<button data-refresh-sources="${e(r.id)}">Kaynakları yeniden oku ve Koordinatöre sun</button>`;
 if(r.status==='decision_pending')html+=`<section class="rd-panel rd-decision"><p class="rd-eyebrow">YÖNETİM KARARI</p><h3>${e(r.decision_question||'Kararın bekleniyor')}</h3>${isOwner?`<form data-decide="${e(r.id)}"><label>Kararın ve gerekçen<textarea name="decision" required minlength="5" maxlength="4000"></textarea></label><button class="primary">Kararımı kaydet</button><p class="rd-table-note">Karar kaydı oluşturulur. Ödeme, yayın veya yetki işlemi çalıştırılmaz.</p></form>`:'<p>Karar, atanmış yönetim hesabının yanıtını bekliyor.</p>'}</section>`;
 if(r.reviewed_at)html+=`<details class="rd-editor rd-panel"><summary>${icon('check')}Takip aksiyonu oluştur<span>Sorumlu ve tarih belirle</span></summary><div class="rd-editor-body"><form data-action="${e(r.id)}"><label>Yapılacak iş<input name="title" required minlength="3" maxlength="1000"></label><div class="rd-form-row"><label>Sorumlu birim / kişi<input name="assignee" required minlength="2" maxlength="100"></label><label>Son tarih<input name="due_date" type="date" required></label></div><button class="primary">Aksiyonu kaydet</button></form></div></details>`;
 return html;
}

function renderActions(r,actions){
 const rows=actions.filter(a=>a.report_id===r.id).sort((a,b)=>(a.status==='done')-(b.status==='done')||a.title.localeCompare(b.title,'tr'));
 if(!rows.length)return '';
 return `<section class="rd-panel rd-tasks"><div class="rd-section-head"><h3>Takip işleri</h3><span>${rows.filter(a=>a.status==='open').length} açık</span></div>${rows.map(a=>`<details class="rd-task"><summary><span class="rd-task-state ${a.status==='done'?'done':''}">${a.status==='done'?'Tamamlandı':'Açık'}</span><b>${e(a.title.split(':')[0])}</b></summary><p>${e(a.title)}</p>${a.completion_note?`<p>${e(a.completion_note)}</p>`:''}<small>${e(a.assignee)} · ${e(a.due_date)}</small></details>`).join('')}</section>`;
}

export function renderReportDetail(r,{isOwner=false,actions=[]}={}){
 const live=r.period==='live'&&!isGrowthSummary(r),draft=r.snapshot.analysis_origin==='rule_based_draft'&&!r.reviewed_at;
 const automation=r.snapshot.automation,branch=r.snapshot.sections.flatMap(s=>s.rows||[])[0];
 const title=live?'Yorum ajanı durum raporu':reportTitle(r);
 const pending=['coordinator_pending','revision_requested','decision_pending'].includes(r.status);
 return `<div class="rd-document"><header class="rd-hero"><div><p class="rd-eyebrow">${e(isGrowthSummary(r)?'Birim özeti':reportPeriods[r.period]||'Yönetim raporu')} <span> / </span> ${e(branch?.label||'OTOTR yönetim')}</p><h2 id="reportDetailTitle">${e(title)}</h2><p class="rd-subtitle">${live?'Yorum operasyonunun durumu, inceleme bekleyen kayıtlar ve sonraki adımlar.':'Dönem sonuçları, hedef karşılaştırmaları ve yönetim değerlendirmesi.'}</p></div><div class="rd-hero-state"><span class="rd-state ${pending?'pending':'complete'}"><i></i>${e(states[r.status]||r.status)}</span><small>Rapor oluşturulma</small><time datetime="${e(r.created_at)}">${stamp(r.created_at)}</time></div></header>
 ${isGrowthSummary(r)?renderGrowthSummary(r):metricCards(r,actions)}<p class="rd-snapshot-note">${live?`Birikimli iş kayıtları · ${r.snapshot.coordinator_review?'Koordinatör kontrolü: '+stamp(r.snapshot.coordinator_review.checked_at):'Kaynak okuması: '+stamp(r.created_at)}`:''}</p>
 <div class="rd-body"><div class="rd-main">
 <section class="rd-panel rd-analysis"><div class="rd-section-head"><h3>${icon('report')}Koordinatör değerlendirmesi</h3><span class="rd-analysis-label">${draft?'Ön analiz':r.snapshot.coordinator_review?'COO-01 · Ajan incelemesi':r.reviewed_at?'İnceleme kaydedildi':'İnceleme bekliyor'}</span></div>${draft?'<p class="rd-draft-note">Otomatik ön analiz hazır. Koordinatör incelemesi ve yönetim sunumu henüz tamamlanmadı.</p>':''}<div class="rd-analysis-text"><h4>Durum özeti</h4><p>${e(r.analysis||'Koordinatör değerlendirmesi henüz kaydedilmedi.')}</p><h4>Yönlendirmeler</h4><p>${e(r.directions||'İnceleme sonrasında sorumlu ve sonraki adımlar burada görünecek.')}</p></div>${r.decision_question&&r.status!=='decision_pending'?`<div class="rd-question"><b>Yönetimden beklenen karar</b><p>${e(r.decision_question)}</p></div>`:''}${r.decision?`<div class="rd-recorded-decision"><b>Kaydedilen karar</b><p>${e(r.decision)}</p><small>${stamp(r.decided_at)}</small></div>`:''}</section>
 ${renderActions(r,actions)}${measurements(r)}
 <p class="rd-action-message" role="status" aria-live="polite"></p>${reviewControls(r,isOwner)}
 </div><aside class="rd-side" aria-label="Rapor süreci ve kaynak bilgileri">${flow(r)}
 <details class="rd-panel rd-info"><summary>Rapor bilgileri</summary><dl><dt>Kapsam</dt><dd>${e(branch?.label||'Tanımlı rapor kapsamı')}</dd><dt>Rapor türü</dt><dd>${e(isGrowthSummary(r)?'Birim özeti':reportPeriods[r.period]||r.period)}</dd><dt>${live?'Kaynak okuma zamanı':'Dönem'}</dt><dd>${live?stamp(r.snapshot.generated_at||r.created_at):e(r.period_start)+' → '+e(r.period_end)+' (bitiş hariç)'}</dd>${automation?`<dt>Otomasyonun kayıtlı durumu</dt><dd>${automation.enabled?'Etkin':'Kapalı'}</dd><dt>Son Google kontrolü</dt><dd>${stamp(automation.last_google_success_at)}</dd>`:''}<dt>Rapor numarası</dt><dd class="rd-report-id">${e(r.id.slice(0,8).toUpperCase())}</dd></dl></details>
 ${live?'<button class="rd-new-report" data-live-review>Yeni anlık rapor oluştur '+icon('arrow')+'</button>':''}
 </aside></div><div class="rd-footnote"><span>OTOTR · Yönetim raporları</span><span>Türkiye saati · Yetkili erişim</span></div></div>`;
}
