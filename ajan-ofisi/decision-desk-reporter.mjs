import {reporterRpc} from './reporter-api.mjs?v=live-review-1';
import {reportTitle, reportPeriods} from './reporter-model.mjs?v=handoff-owner-2';

const filters = {
  coordinator_pending:'İnceleme', revision_requested:'Revizyon', decision_pending:'Yönetim kararı'
};
const labels = {...filters, management_presented:'Yönetime sunuldu', decided:'Karar kaydedildi'};
const dateFormat = new Intl.DateTimeFormat('tr-TR',{dateStyle:'medium',timeStyle:'short',timeZone:'Europe/Istanbul'});
const esc = value => String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const stamp = value => Number.isFinite(Date.parse(value)) ? dateFormat.format(new Date(value)) : '—';
const reportUrl = id => 'reporter.html?'+new URLSearchParams({report:id});
const buttons = {
  review:'İncelemeyi onayla', return:'Revizyon iste', present:'Yönetime sun', decide:'Yönetim kararını kaydet'
};

export function reportActionAllowed(report, action, isOwner) {
  if(action==='review') return ['coordinator_pending','revision_requested'].includes(report.status);
  if(action==='return') return report.status==='coordinator_pending';
  if(action==='present') return report.status==='coordinator_pending' && Boolean(report.reviewed_at);
  return action==='decide' && report.status==='decision_pending' && isOwner===true;
}

export function reportPayload(report,action,fields) {
  const keys={review:['analysis','directions','question'],return:['note'],present:[],decide:['decision']}[action];
  if(!keys)throw Error('Geçersiz rapor işlemi.');
  return {id:report.id,version:report.version,...Object.fromEntries(keys.map(key=>[key,String(fields[key]||'').trim()]))};
}

function currentLabel(report) {
  return report.status==='coordinator_pending' && report.reviewed_at?'İnceleme onaylandı':labels[report.status]||'Rapor';
}

function controls(report,isOwner) {
  const available=Object.keys(buttons).filter(action=>reportActionAllowed(report,action,isOwner));
  return available.map(action=>`<button type="button" data-report-action="${action}" aria-expanded="false">${buttons[action]}</button>`).join('');
}

function actionForm(report,action) {
  const review=`<label>Değerlendirme<textarea name="analysis" minlength="10" maxlength="4000" required>${esc(report.status==='revision_requested'?'':report.analysis)}</textarea></label>
    <label>Yönlendirme ve sonraki adımlar<textarea name="directions" minlength="5" maxlength="4000" required>${esc(report.directions)}</textarea></label>
    <details><summary>Yönetim sorusu ekle</summary><label>Karar sorusu<textarea name="question" maxlength="2000">${esc(report.decision_question)}</textarea></label></details>`;
  const input={review,return:'<label>Revizyon gerekçesi<textarea name="note" minlength="5" maxlength="2000" required></textarea></label>',
    present:'<p>Rapor, yönetim sunumuna alınacak.</p>',
    decide:'<label>Karar ve gerekçe<textarea name="decision" minlength="5" maxlength="4000" required></textarea></label>'}[action];
  return `<form data-report-form="${action}">${input}<div class="report-actions"><button>${action==='return'?'Raportöre iade et':buttons[action]}</button><button type="button" data-report-cancel>Vazgeç</button></div></form>`;
}

function evidence(report) {
  const sections=report.snapshot?.sections||[];
  return sections.map(section=>{
    const rows=(section.rows||[]).filter(row=>row.fresh===true);
    if(!rows.length)return '';
    const measured=rows.flatMap(row=>(section.metrics||[]).filter(metric=>typeof row.values?.[metric.id]==='number')
      .map(metric=>`<div><dt>${esc(metric.label)}</dt><dd>${row.values[metric.id].toLocaleString('tr-TR')}</dd></div>`));
    return `<div class="report-evidence"><strong>${esc(section.name)}</strong><p>${esc(section.source)}</p>${measured.length?`<dl class="report-measurements">${measured.slice(0,8).join('')}</dl>`:''}</div>`;
  }).filter(Boolean).join('')||'<p>Bu sürümde doğrulanmış ölçüm bulunmuyor.</p>';
}

export function mountReporterDesk(host,{rpc=reporterRpc,requestedId=null,onChanged=()=>{}}={}) {
  let data=null, selected=requestedId, filter='coordinator_pending', busy=false;
  let request=null, activeAction=null;
  const pane=host.querySelector('[data-report-detail]');
  const list=host.querySelector('[data-report-list]');
  const banner=host.querySelector('[data-report-message]');
  const filtersHost=host.querySelector('[data-report-filters]');
  const current=()=>data?.reports.find(report=>report.id===selected);

  function render() {
    if(!data)return;
    const counters=Object.keys(filters).map(key=>{
      const count=data.reports.filter(report=>report.status===key).length;
      return `<button type="button" data-report-filter="${key}" aria-pressed="${filter===key}">${filters[key]} <b>${count}</b></button>`;
    });
    filtersHost.innerHTML=counters.join('');
    const rows=data.reports.filter(report=>report.status===filter);
    list.innerHTML=rows.map(report=>`<li><button type="button" data-report-select="${esc(report.id)}" aria-pressed="${report.id===selected}"><strong>${esc(reportTitle(report))}</strong><small>${stamp(report.created_at)} · ${currentLabel(report)}</small></button></li>`).join('')||'<li class="muted">Bu filtrede rapor yok.</li>';
    const report=current();
    pane.innerHTML=report?`<h3 tabindex="-1">${esc(reportTitle(report))}</h3><p class="muted">${esc(reportPeriods[report.period]||report.period)} · Sürüm ${esc(report.version)} · ${currentLabel(report)}</p>
      ${report.status==='revision_requested'?`<p class="warning"><b>İade gerekçesi</b><br>${esc(report.analysis)}</p>`:''}
      ${report.status==='decision_pending'?`<p><b>İstenen yönetim kararı</b><br>${esc(report.decision_question)}</p>`:''}
      ${report.status!=='revision_requested'&&report.analysis?`<p class="report-notes">${esc(report.analysis)}</p>`:''}
      ${report.directions?`<p class="report-notes"><b>Yönlendirme</b><br>${esc(report.directions)}</p>`:''}
      ${report.decision?`<p class="report-notes"><b>Yönetim kararı</b><br>${esc(report.decision)}</p>`:''}
      ${(report.period==='live'||report.snapshot?.sections?.length)?`<details><summary>Kaynak ve ölçümler</summary>${evidence(report)}</details>`:''}
      <div class="report-actions">${controls(report,data.is_owner)}<a href="${esc(reportUrl(report.id))}">Tam raporu aç</a></div>
      <div data-report-editor></div>`:'<p class="muted">İncelemek için listeden bir rapor seç.</p>';
  }

  function editor(action) {
    activeAction=action;
    const report=current();
    if(!report)return;
    pane.querySelector('[data-report-editor]').innerHTML=action?actionForm(report,action):'';
    for(const button of pane.querySelectorAll('[data-report-action]')){
      button.setAttribute('aria-expanded',String(button.dataset.reportAction===action));
    }
    if(action)pane.querySelector('textarea,[data-report-form] button')?.focus();
  }

  function accept(value) {
    data=value;
    const report=current();
    if(report&&Object.hasOwn(filters,report.status))filter=report.status;
    activeAction=null;
    render();
  }

  async function refresh() {
    if(busy||activeAction)return;
    busy=true;
    host.setAttribute('aria-busy','true');
    try {
      accept(await rpc());
      banner.textContent=requestedId&&!current()?'İstenen rapora ulaşılamadı. Güncel Raportör listesi gösteriliyor.':'Raportör kayıtları doğrulandı.';
    } catch(error) {
      banner.textContent=error.message||'Raportör kaynağı doğrulanamadı.';
      if(data)banner.textContent+=' Son başarılı okuma gösteriliyor.';
    } finally {busy=false;host.removeAttribute('aria-busy');}
  }

  host.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if(!target||busy)return;
    if(target.dataset.reportFilter) {
      filter=target.dataset.reportFilter;
      selected=null;
      activeAction=null;
      render();
      filtersHost.querySelector('[aria-pressed="true"]')?.focus();
    } else if(target.dataset.reportSelect) {
      selected=target.dataset.reportSelect;
      activeAction=null;
      render();
      pane.querySelector('h3')?.focus();
    } else if(target.hasAttribute('data-report-cancel')) {
      const previous=activeAction;
      editor(null);
      pane.querySelector(`[data-report-action="${previous}"]`)?.focus();
    } else if(target.dataset.reportAction&&current()) {
      const action=target.dataset.reportAction;
      if(reportActionAllowed(current(),action,data.is_owner))editor(action);
    }
  });

  host.addEventListener('submit',async event=>{
    const action=event.target.dataset.reportForm,report=current();
    if(!action||!report)return;
    event.preventDefault();
    if(busy||!reportActionAllowed(report,action,data.is_owner))return;
    const form=event.target;
    const payload=reportPayload(report,action,Object.fromEntries(new FormData(form)));
    const signature=JSON.stringify([action,payload]);
    if(request?.signature!==signature)request={signature,id:crypto.randomUUID()};
    busy=true;
    if(event.submitter)event.submitter.disabled=true;
    host.setAttribute('aria-busy','true');
    try {
      accept(await rpc(action,payload,request.id));
      request=null;
      banner.textContent={review:'İnceleme onaylandı.',return:'Rapor revizyon için Raportör’e iade edildi.',present:'Rapor yönetime sunuldu.',decide:'Yönetim kararı kaydedildi.'}[action];
      pane.querySelector('h3')?.focus();
      onChanged();
    } catch(error) {
      banner.textContent=error.message||'Rapor işlemi doğrulanamadı.';
    } finally {
      if(event.submitter)event.submitter.disabled=false;
      busy=false;
      host.removeAttribute('aria-busy');
    }
  });
  return {refresh};
}
