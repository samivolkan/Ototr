import {branchPeople, caseOwner, commercialLabels, leadSegments, funnel} from './portfolio.mjs?v=1.1.0';
import {branches, roles, stages, outcomes, periods, caseStates, coordinatorActions, reviewActions, proofTypes, people} from './policy.mjs?v=1.1.0';
import {isOverdue} from './model.mjs?v=1.1.0';
import {coachingStates} from './coaching.mjs?v=1.1.0';
import {fileTypes, formatMetric, metricLabels, ratioLabel} from './reporting.mjs?v=1.1.0';
import {exercises} from './exercises.mjs?v=1.1.0';
import {stream} from './fixtures.mjs?v=1.1.0';

export const escape = value => String(value ?? '').replace(/[&<>"']/g, key => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[key]);
export const stamp = value => value == null ? '—' : new Date(value).toLocaleString('tr-TR', {
  timeZone:'Europe/Istanbul', day:'numeric', month:'short', hour:'2-digit', minute:'2-digit',
});
const e = escape;
const opt = (key, name, selected) => `<option value="${e(key)}"${key === selected ? ' selected' : ''}>${e(name)}</option>`;
const options = (items, selected) => Object.entries(items).map(([key,name]) => opt(key,name,selected)).join('');
const chip = (text, style = '') => `<span class="tag ${style}">${e(text)}</span>`;
const pri = item => chip(item.priority, {Kritik:'critical',Yüksek:'high'}[item.priority]);
const metric = (name,value) => `<div class="metric"><strong>${e(value)}</strong><span>${e(name)}</span></div>`;
const branchLabel = id => branches[id] || 'Merkez ve şubeler';
const auditRows = rows => rows.map(row => `<li><div class="pair"><strong>${e(row.subject)}</strong>
    ${chip(row.result)}</div><small>${e(stamp(row.at))} · ${e(roles[row.actor])}</small>${e(row.message)}</li>`).join('');
const noteField = (label = 'Karar gerekçesi') => `<label>${label}<textarea name="note" rows="2" maxlength="300" minlength="3" required></textarea></label>`;
const subjectAudit = (state,id) => `<details><summary>İşlem izi</summary><ul class="list">${auditRows(state.audit.filter(row => row.subject === id).toReversed())}</ul></details>`;
const evidence = refs => `<ul class="compact mono">${refs.map(ref => `<li>${e(ref)}</li>`).join('')}</ul>`;
const branchFilter = selection => `<label>Şube<select data-filter="branch" aria-label="Şube">${opt('', 'Tüm demo şubeleri',selection)}${options(branches,selection)}</select></label>`;

export function feedScreen(state, ui) {
  const audit = (ui.audit ? state.audit.filter(row => [row.subject,row.message].some(value =>
    value.toLocaleLowerCase('tr-TR').includes(ui.audit.toLocaleLowerCase('tr-TR')))) : state.audit).toReversed();
  const cases = Object.values(state.cases).filter(item => !['closed','declined'].includes(item.status));
  const visits = Object.values(state.visits).filter(visit => ['branch','hq','returned'].includes(visit.status));
  return `<div class="layout">
  <article class="panel">
    <div class="pair"><h2>Demo veri akışı</h2>${chip(ui.cursor + ' / ' + stream.length + ' olay')}</div>
    <p>Kaynak takvimi 8–10 Aralık 2026. Bir sonraki olayla demo saati ilerler. 24 saat ilerletmek bekleyen olayları da teslim eder.</p>
    <div class="actions">
      <button class="primary" data-action="play"${ui.cursor >= stream.length ? ' disabled' : ''}>${ui.playing ? 'Akışı durdur' : 'Akışı başlat'}</button>
      <button data-action="step"${ui.cursor >= stream.length ? ' disabled' : ''}>Bir olay getir</button>
      <button data-action="advance">24 saat ilerlet</button>
      <button data-action="reset">Demoyu sıfırla</button>
    </div>
    <div class="grid">${metric('Kaynak olayları', ui.cursor)}${metric('Ziyaret onayı ve iade',visits.length)}
      ${metric('Açık koordinatör dosyası',cases.length)}${metric('Kesintide bekletilen',state.source.held.length)}</div>
    <details><summary>Akışta sırada ne var?</summary><ol class="compact">${stream.slice(ui.cursor,ui.cursor + 6).map(row =>
      `<li>${e(stamp(row.at))} · ${e(row.label || row.kind)}</li>`).join('') || '<li>Senaryo akışı tamamlandı.</li>'}</ol></details>
  </article>
  <aside class="panel">
    <h2>İşlem akışı</h2>
    <form data-form="audit" class="filters"><label>Kayıt veya kaynak kimliği<input name="query" value="${e(ui.audit)}" maxlength="75"></label><button>Ara</button>
    ${ui.audit ? '<button type="button" data-action="clearAudit">Filtreyi kaldır</button>' : ''}</form>
    <ul class="list rail">${auditRows(audit.slice(0,70)) || '<li>Eşleşen kayıt yok.</li>'}</ul>
  </aside></div>`;
}

export function reviewScreen(state, ui) {
  const items = Object.values(state.visits).filter(item => !ui.branch || ui.branch === item.branch)
    .sort((a,b) => b.stageAt - a.stageAt);
  const current = items.filter(item => item.id.startsWith('Z-'));
  const branchItems = ui.showSeed ? items : current;
  const selected = branchItems.find(item => item.id === ui.visit) || branchItems[0];
  const statusRole = selected?.status === 'hq' ? 'hq' : 'branch';
  const allowed = selected?.status === 'branch' ? ['forward','return'] : selected?.status === 'hq' ? ['accept','return','reject'] : [];
  return `<div class="layout">
    <article class="panel"><h2>Ziyaret onayları</h2>
      <p>Sonuç akışı Saha → Şube → Genel Merkez. Şube yöneticisinin kendi sonucu doğrudan Genel Merkeze gider.</p>
      <div class="filters">${branchFilter(ui.branch)}<label>Demo kaynağı<select data-filter="history" aria-label="Demo kaynağı">
      ${opt('current','Akış ziyaretleri',ui.showSeed ? 'with' : 'current')}${opt('with','Geçmiş örnekler dahil',ui.showSeed ? 'with' : 'current')}</select></label></div>
      <ul class="list rail">${branchItems.map(item => `<li><div class="pair">
        <button data-action="visit" data-id="${e(item.id)}" aria-pressed="${item.id === selected?.id}">${e(item.id)} · ${e(item.gallery)}</button>
        ${chip(stages[item.status],item.status === 'accepted' ? 'good' : '')}</div>
        <small>${e(branchLabel(item.branch))} · ${e(people[item.person])} · ${e(outcomes[item.outcome] || 'Plan')}</small>
        </li>`).join('') || '<li>Akıştan ilk ziyaret kaydını getirin.</li>'}</ul>
    </article><aside class="panel">${selected ? `
    <h2>${e(selected.id)} · ${e(branchLabel(selected.branch))}</h2>
    <p>${e(stages[selected.status])} · sürüm ${selected.rev}<br><small>Son geçiş ${e(stamp(selected.stageAt))} · Ziyaret saati ${e(stamp(selected.completedAt ?? selected.due))}</small></p>
    ${allowed.length ? `<form data-form="review" data-id="${e(selected.id)}" data-role="${statusRole}" data-rev="${selected.rev}" data-branch="${e(selected.branch)}">
      <fieldset><legend>Demo rolü · ${e(roles[statusRole])}</legend>${noteField()}
      <div class="actions">${allowed.map((action,index) => `<button name="action" value="${action}" ${index === 0 ? 'class="primary"' : ''}>${e(reviewActions[action])}</button>`).join('')}</div></fieldset></form>` : ''}
    ${['returned','accepted'].includes(selected.status) && selected.id.startsWith('Z-') ? `<form data-form="adjust" data-id="${e(selected.id)}" data-rev="${selected.rev}">
    <fieldset><legend>Saha · düzeltme olayı</legend><label>Güncellenmiş sonuç<select name="outcome" aria-label="Güncellenmiş sonuç">${options(outcomes,selected.outcome)}</select></label>
    ${noteField('Düzeltme gerekçesi')}<button>Yeni sürümü kaynak akışına ver</button></fieldset></form>` : ''}
    ${selected.followup ? `<p>Sonraki temas <strong>${e(stamp(selected.followup.due))}</strong> · ${e(selected.followup.proof)}</p>` : ''}
    ${['offer','interest'].includes(selected.outcome) && ['branch','hq','accepted'].includes(selected.status) && selected.id.startsWith('Z-') ?
      `<form data-form="followup" data-id="${e(selected.id)}" data-rev="${selected.rev}">
      <fieldset><legend>Saha · sonraki galeri teması</legend>
      <div class="filters"><label>Temas · saat sonra<input name="hours" type="number" min="1" max="168" value="24" required></label>
      <label>Takip planı belgesi<input name="ref" pattern="[A-Z][A-Z0-9\\-]{2,70}" placeholder="PLAN-TEMAS-01" required></label></div>
      ${noteField('Temas planı ve kanal')}<button>Teması planla</button></fieldset></form>` : ''}
    <details><summary>Kaynak ve sürüm dayanakları</summary>${evidence(selected.evidence)}</details>${subjectAudit(state,selected.id)}`
    : '<h2>Ziyaret ayrıntısı</h2><p class="muted">Ziyaret verisi geldiğinde onay sahibi ve dayanaklar burada görünür.</p>'}</aside></div>`;
}

export function portfolioScreen(state, ui, snapshot) {
  const search = ui.accountQuery.toLocaleLowerCase('tr-TR');
  const filtered = snapshot.rows.filter(row => (!ui.accountStage || row.stage === ui.accountStage) &&
    (!search || (row.title + ' ' + row.id).toLocaleLowerCase('tr-TR').includes(search)));
  const row = filtered.find(item => item.key === ui.account) || filtered[0];
  return `<article class="panel"><div class="pair"><h2>Galeri portföyü</h2>${chip('Demo saati · ' + stamp(state.at))}</div>
    <div class="filters">${branchFilter(ui.branch)}</div>
    <div class="grid">${metric('Portföydeki galeri',snapshot.all)}${metric('İlk ekspertize ulaşan',snapshot.inspected)}
      ${metric('Tekrar iş getiren galeri',snapshot.repeats)}${metric('İlk ekspertiz → tekrar iş',ratioLabel(snapshot.repeatRate))}</div>
    <details><summary>Satış hunisi ve aşama sayıları</summary>
      <p class="muted">Bir galeri ara aşamaları atlayabilir. Tekrar iş için iki farklı ziyarete bağlı doğrulanmış ekspertiz aranır.</p>
      <div class="funnel">${snapshot.totals.map(stage => `<div class="funnel-row"><span>${e(funnel[stage.key])}</span>
        <meter min="0" max="${snapshot.all || 1}" value="${stage.attained}" aria-label="${e(funnel[stage.key])} aşamasına ulaşan"></meter>
        <strong>${stage.attained} ulaştı</strong><small>${stage.current} güncel aşama</small></div>`).join('')}</div>
    </details></article>
    <div class="layout portfolio-layout"><article class="panel"><h2>Galeri iş listesi</h2>
    <form class="filters" data-form="accountSearch"><label>Galeri adı veya kodu<input name="query" value="${e(ui.accountQuery)}" maxlength="75"></label>
      <button>Ara</button><label>Aşama<select data-filter="accountStage" aria-label="Aşama">${opt('','Tüm aşamalar',ui.accountStage)}${options(funnel,ui.accountStage)}</select></label></form>
    <ul class="list rail">${filtered.map(item => `<li><div class="pair"><button data-action="account" data-id="${e(item.key)}"
      aria-pressed="${item.key === row?.key}">${e(item.title)}</button>${chip(funnel[item.stage],item.repeat ? 'good' : '')}</div>
      <small>${e(branchLabel(item.branch))} · ${e(people[item.owner] || 'Saha sorumlusu belirlenebilir')}${item.lost ? ' · Kayıp' : ''}</small>
      <small>${e(item.action.label)} · ${e(item.action.at ? stamp(item.action.at) : roles[item.action.owner])}</small></li>`).join('') || '<li>Bu filtrede galeri yok.</li>'}</ul>
    </article><aside class="panel">${row ? `<h2>${e(row.title)}</h2>
      <p>${e(row.id)} · ${e(branchLabel(row.branch))}${row.segment ? ' · ' + e(leadSegments[row.segment]) : ''}</p>
      <div class="grid">${metric('Portföy yaşı · gün',row.daysOpen)}${metric('Kesin görüşme',row.accepted.length)}
        ${metric('Doğrulanmış iş emri',row.work.length)}${metric('Açık onay / düzeltme',row.reviews.length)}</div>
      <p class="prompt"><strong>${e(row.action.label)}</strong><br>${e(roles[row.action.owner])}${row.action.at ? ' · ' + e(stamp(row.action.at)) : ''}</p>
      ${row.action.kind === 'case' ? `<button data-action="goCase" data-id="${e(row.action.id)}">Koordinatör dosyasını incele</button>` :
        row.action.kind === 'visit' ? `<button data-action="goVisit" data-id="${e(row.action.id)}">Ziyaret kaydını incele</button>` : ''}
      ${!row.plans.length ? `<form data-form="fieldPlan" data-id="${e(row.id)}" data-branch="${e(row.branch)}"><fieldset><legend>Saha · yeni demo ziyaret planı</legend>
        <div class="filters"><label>Danışman<select name="person" aria-label="Danışman">
          ${branchPeople[row.branch].map(id => opt(id,people[id],row.owner)).join('')}</select></label>
          <label>Ziyaret · TSİ<input name="when" type="datetime-local" required></label></div>
        ${noteField('Ziyaret amacı')}<button>Planı kaydet</button></fieldset></form>` : ''}
      <details><summary>Ziyaret ve iş emri geçmişi</summary><ul class="list">${row.visits.map(visit => `<li>
        <button data-action="goVisit" data-id="${e(visit.id)}">${e(visit.id)}</button> · ${e(stages[visit.status])} · ${e(outcomes[visit.outcome] || 'Plan')}
        <small>${e(stamp(visit.completedAt ?? visit.due))}</small></li>`).join('') || '<li>Adayın kaynak kaydı var. İlk ziyaret henüz planlanmadı.</li>'}
        ${row.work.map(order => `<li>${e(order.id)} · ${e(order.visit)} · ${e(stamp(order.at))}<small>${e(order.proof)}</small></li>`).join('')}</ul></details>
      <details><summary>İlişkili açık dosyalar ve kaynaklar</summary>
        <ul class="list">${row.cases.map(item => `<li><button data-action="goCase" data-id="${e(item.id)}">${e(item.title)}</button> · ${e(roles[caseOwner(item)])}</li>`).join('')}</ul>
        ${evidence(row.evidence)}</details>` : '<h2>Galeri ayrıntısı</h2><p>Seçili filtrede galeri kaydı yok.</p>'}</aside></div>`;
}

function decisionBoard(health) {
  const timing = health.medianHours == null ? '—' : health.medianHours.toLocaleString('tr-TR',{maximumFractionDigits:1}) + ' sa';
  return `<article class="panel"><h2>Karar iş yükü ve terminler</h2><div class="grid">
    ${metric('Açık dosya',health.active)}${metric('Kritik',health.critical)}${metric('Termin geçti',health.late)}
    ${metric('İlk Koordinatör kararı · ortanca',timing)}</div>
    <details><summary>Bekleme sahibi ve kapanış disiplini</summary>
      <p>${health.opened} açılış · ${health.closed} kanıtlı kapanış · termin bilgisi olan ${health.inSla}/${health.knownClosures} zamanında.</p>
      <div class="table-wrap"><table aria-label="Karar sorumluları"><thead><tr><th>Şu anda beklediği rol</th><th>Açık</th><th>Kritik</th><th>4 saat içinde</th><th>Geciken</th></tr></thead>
      <tbody>${health.owners.map(row => `<tr><th scope="row">${e(roles[row.role])}</th><td>${row.active}</td><td>${row.critical}</td>
        <td>${row.risk}</td><td>${row.late}</td></tr>`).join('')}</tbody></table></div></details></article>`;
}

function commercialPanel(state,item) {
  const decision = state.commercial[item.decision];
  const history = Object.values(state.commercial).filter(row => row.caseId === item.id).toReversed();
  const result = decision && decision.status !== 'information' ? `
    <p><strong>${e(commercialLabels[decision.status])}</strong> · ${e(decision.id)}</p>
    ${decision.expiresAt ? `<p>${e(decision.terms)} · ${decision.limit}${decision.kind === 'pricing' ? '%' : ' hak'} ·
      ${decision.expiresAt > state.at ? 'Geçerli olduğu son zaman' : 'Geçerlilik doldu'} ${e(stamp(decision.expiresAt))}</p>` : ''}` : '';
  const applied = decision && Object.values(state.packages).some(pkg => pkg.entries.some(entry => entry.managementDecision === decision.id));
  const packages = !applied && decision?.status === 'approved' && decision.kind === 'campaign' && decision.expiresAt > state.at
    ? Object.values(state.packages).filter(pkg => pkg.branch === decision.branch &&
      [pkg.id,state.visits[pkg.visit]?.gallery].includes(decision.subject) &&
      !pkg.entries.some(entry => entry.managementDecision === decision.id)) : [];
  return `${result}
    ${item.status === 'escalated' ? `<form data-form="commercial" data-id="${e(item.id)}" data-rev="${item.rev}">
      <fieldset><legend>Demo Genel Merkez · ticari karar</legend>
        <div class="filters"><label>Yetkili karar<select name="action" aria-label="Yetkili karar">${options(commercialLabels)}</select></label>
        <label>${item.kind === 'pricing' ? 'İskonto üst sınırı · %' : 'Hediye hakkı · adet'}<input name="limit" type="number" min="1"${item.kind === 'pricing' ? ' max="100"' : ''}></label>
        <label>Onay geçerliliği · saat<input name="hours" type="number" min="1" max="720" value="24"></label></div>
        <label>Onay koşulu ve kapsamı<input name="terms" minlength="3" maxlength="300"></label>
        ${noteField('Genel Merkez gerekçesi')}<button class="primary">Ticari kararı kaydet</button></fieldset></form>` : ''}
    ${packages.length === 1 ? `<form data-form="commercialGift" data-id="${e(decision.id)}" data-package="${e(packages[0].id)}">
      <button>Onaylı hediyeyi demo kaynağında işle</button></form>` : ''}
    ${history.length ? `<details><summary>Ticari karar geçmişi</summary><ul class="list">${history.map(row => `<li>
      <small>${e(row.id)} · ${e(commercialLabels[row.status])} · ${e(stamp(row.at))}</small>${e(row.note)}</li>`).join('')}</ul></details>` : ''}`;
}

const proofLabels = {
 source_reconciled:'Kaynak yeniden oynatma ve mutabakat belgesi', source_verified:'Kaynak doğrulama belgesi',
 visit_reconciled:'Güncel ziyaret karar kaydı', slot_verified:'Doğrulanmış şube slotu',
 contact_plan:'Takip görüşmesi planı', loss_reason:'Kanıtlı kayıp nedeni',
 management_decision:'Yetkili yönetim kararı', finance_reconciled:'Finans mutabakat belgesi',
 work_order_verified:'Doğrulanmış iş emri', incident_review:'Maskeli şikâyet incelemesi',
 ownership_review:'Şube ve galeri sahipliği incelemesi', performance_review:'Dönem ve hedef incelemesi',
};

export function coordinatorScreen(state, ui, all, health) {
  const items = all.filter(item => !ui.openOnly || !['closed','declined'].includes(item.status));
  const item = items.find(row => row.id === ui.caseId) || items[0];
  const roleInfo = item && roles[item.owner];
  const actionable = item && !['closed','declined'].includes(item.status);
  const reviewable = item?.status === 'proof';
  const awaiting = ['assigned','escalated'].includes(item?.status);
  const coachRecord = state.coaching[item?.id];
  const commercial = ['pricing','campaign'].includes(item?.kind);
  return `${decisionBoard(health)}<div class="layout portfolio-layout">
    <article class="panel"><h2>Koordinatör karar kuyruğu</h2>
      <p>Öncelik sırasına göre iş ata, termin belirle, yetkili kararı iste veya sunulan dayanağı incele.</p>
      <div class="filters">${branchFilter(ui.branch)}
      <label>Dosya durumu<select data-filter="queue" aria-label="Dosya durumu">${opt('open','Açık dosyalar',ui.openOnly ? 'open' : 'all')}${opt('all','Tüm dosyalar',ui.openOnly ? 'open' : 'all')}</select></label>
      <button data-view="raportor">Raportör teslimlerini aç</button></div>
      <ul class="list rail">${items.map(row => `<li><div class="pair">
        <button data-action="case" data-id="${e(row.id)}" aria-pressed="${row.id === item?.id}">${e(row.title)}</button>${pri(row)}</div>
        <small>${e(branchLabel(row.branch))} · ${e(caseStates[row.status])} · ${e(roles[caseOwner(row)])}</small>
        <small>${e(row.subject)} · ${e(stamp(row.due))}${isOverdue(state,row) ? ' · Termin geçti' : ''}</small></li>`).join('') ||
        '<li>Açık dosya yok. Veri akışındaki istisnalar geldikçe burada görünür.</li>'}</ul>
    </article>
    <aside class="panel">${item ? `<div class="pair"><h2>${e(item.title)}</h2>${pri(item)}</div>
      <p class="mono">${e(item.id)} · sürüm ${item.rev}</p>
      <p>${e(caseStates[item.status])} · ${e(roleInfo)} · ${e(stamp(item.due))}${isOverdue(state,item) ? ' · Termin geçti' : ''}</p>
      <p class="prompt">${e(item.recommendation)}</p>
      <details><summary>Dayanaklar · ${item.evidence.length}</summary>${evidence(item.evidence)}
      <button data-action="auditSubject" data-id="${e(item.id)}">Akışta ara</button></details>
      ${item.proof ? `<p>${e(proofLabels[item.proof.type])} · <strong>${e(item.proof.reference)}</strong></p>` : ''}
      ${actionable ? `<form data-form="case" data-id="${e(item.id)}" data-rev="${item.rev}">
      <fieldset><legend>Demo rolü · Koordinatör</legend>
        <div class="filters"><label>Karar<select name="action" aria-label="Karar">${Object.entries(coordinatorActions).filter(([key]) =>
          reviewable ? ['close','rework'].includes(key) : ['assign','defer','escalate','decline'].includes(key) && (key !== 'decline' || item.priority !== 'Kritik'))
          .map(([key,label]) => opt(key,label)).join('')}</select></label>
        <label>Termin · saat sonra<input name="hours" type="number" min="1" max="168" value="4"></label></div>
        ${noteField()}<button class="primary">Kararı işle</button>
      </fieldset></form>` : ''}
      ${commercial ? commercialPanel(state,item) : ''}
      ${awaiting && !commercial ? `<form data-form="proof" data-id="${e(item.id)}" data-rev="${item.rev}" data-role="${e(item.owner)}">
        <fieldset><legend>Demo rolü · ${e(roleInfo)}</legend>
        <label>${e(proofLabels[proofTypes[item.kind]])}<input name="ref" placeholder="KANIT-DEMO-01" pattern="[A-Z][A-Z0-9\\-]{2,70}" required></label>
        ${noteField('Doğrulama notu')}<button>Kanıtı Koordinatöre sun</button>
        </fieldset></form>` : ''}
      ${subjectAudit(state,item.id)}
      ${coachRecord && ['asked','tested','revision'].includes(coachRecord.status) ?
        `<button data-view="egitim">Açık eğitim turuna git</button>` : `<form data-form="coaching" data-id="${e(item.id)}" data-rev="${coachRecord?.rev || 0}" data-action="ask">
        <fieldset><legend>Ajana eğitim geri bildirimi</legend>${noteField('Sonraki provada beklenen davranış')}<button>Geri bildirimi gönder</button></fieldset></form>`}
    ` : '<h2>Karar ayrıntısı</h2><p class="muted">İstisna geldiğinde buradan karar verilebilir.</p>'}</aside></div>`;
}

const rollup = (report, rows, group) => `<div class="table-wrap"><table aria-label="${group}">
  <thead><tr>${[group,'Kabul','Kesin görüşme','Şube bekleyen','Merkez bekleyen','Düzeltme','Ekspertiz','Dönüşüm',...(group === 'Şube' ? ['Hedef'] : [])]
    .map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>
  <tbody>${rows.map(row => `<tr><th scope="row">${e(row.person ? people[row.person] + ' · ' + branchLabel(row.branch) : branchLabel(row.branch))}</th>
  <td>${row.accepted}</td><td>${row.completed}</td><td>${row.branchWait}</td><td>${row.hqWait}</td><td>${row.returned}</td><td>${row.inspection}</td>
  <td>${ratioLabel(row.conversion)}${row.completed < 3 ? ' · küçük örneklem' : ''}</td>
  ${group === 'Şube' ? `<td>${row.target == null ? '—' : report.source.hasCoverage ? row.completed + ' / ' + row.target + (row.mature ? '' : ' · geçici') : 'Kapsam yok'}</td>` : ''}</tr>`).join('')}
  </tbody></table></div>`;
const periodsBar = ui => `<div class="filters">
  <label>Dönem<select data-filter="period" aria-label="Dönem">${options(periods,ui.period)}</select></label>
  <label>Referans tarih<input type="date" data-filter="day" value="${e(ui.day)}" min="2026-01-01" max="2027-01-31" required></label>
  ${branchFilter(ui.branch)}</div>`;

function reportSummary(r) {
  return `<p><strong>${e(r.start)} – ${e(r.end)}</strong> · ${r.openPeriod ? 'Dönem devam ediyor' : 'Dönem kapandı'} ·
    ${chip(r.complete ? 'Demo kaynak kapsamı doğrulandı' : 'Koşullu veri',r.complete ? 'good' : 'high')}</p>
    <p class="muted">Ölçüm kesiti ${e(stamp(r.measuringUntil))} · Son kaynak okuması ${e(stamp(r.lastSourceAt))}${r.comparator ? ' · Önceki kesit ' + e(r.previousStart) + ' – ' + e(stamp(r.previousUntil)) : ''}</p>`;
}
export function performanceScreen(ui,r) {
  return `<article class="panel"><h2>KPI ve Performans</h2>${periodsBar(ui)}${reportSummary(r)}
    <div class="grid">${['completed','sale','conversion','inspection','declared','net'].map(key =>
      metric(metricLabels[key],r.source.hasCoverage ? formatMetric(key,r.current[key]) : 'Kapsam yok')).join('')}</div>
    <div class="layout"><section><h3>Şube ve danışman</h3>${rollup(r,r.rows,'Şube')}
      ${r.persons.length ? rollup(r,r.persons,'Danışman') : '<p class="muted">Bu dönemde danışman sonucu gelmedi.</p>'}</section>
      <aside><h3>Performans değerlendirmesi</h3>
      <ul class="list">${r.findings.map(f => `<li><strong>${e(f.title)}</strong><br>${e(f.detail)}</li>`).join('')}</ul>
      <button data-action="performance">Yeni hedef sapmalarını Koordinatöre ilet</button></aside></div>
    <details><summary>Tüm göstergeler ve dönem karşılaştırması</summary>
      <div class="table-wrap"><table aria-label="Dönem karşılaştırması"><thead><tr><th>Gösterge</th><th>Seçili dönem</th><th>Önceki karşılaştırılabilir kesit</th></tr></thead><tbody>
      ${Object.entries(metricLabels).map(([key,label]) => `<tr><th scope="row">${e(label)}</th><td>${e(r.source.hasCoverage ? formatMetric(key,r.current[key]) : 'Kapsam yok')}</td>
      <td>${e(r.comparator ? formatMetric(key,r.comparator[key]) : '—')}</td></tr>`).join('')}</tbody></table></div>
      <p>Kabul edilen ulaşılamadı kaydı, kesin görüşme paydasına girmez. Net tahsilat doğrulanmış ödeme eksi iadedir. Hedef oranı kesin görüşme üzerinden hesaplanır.</p>
    </details><details><summary>Paket defteri ve güncel hak bakiyeleri</summary>
      <p class="muted">Hareketi seçili döneme giren paketler. Bakiye demo saatindeki durumu gösterir.</p>
      <ul class="list">${r.ledger.map(pkg => `<li><strong>${e(pkg.id)} · ${e(branchLabel(pkg.branch))}</strong>
        <small>${e(pkg.visit)} · ${pkg.size} hak · ${e(formatMetric('declared',pkg.amount))} beyan · ${e(formatMetric('net',pkg.collected))} net tahsilat</small>
        <p>Ücretli kalan ${pkg.paidLeft} · Hediye kalan ${pkg.giftLeft}</p>
        <small class="mono">${e(pkg.evidence.join(', '))}</small></li>`).join('') || '<li>Bu dönemde paket hareketi yok.</li>'}</ul>
    </details><details><summary>Kaynak kapsamı ve kanıt</summary>
      <p>${r.source.gaps.length} mutabakatı açık kesinti · ${r.source.quality.length} açık kaynak uyuşmazlığı</p>${evidence(r.current.evidence)}</details>
  </article>`;
}

const reportStates = {submitted:'Koordinatör incelemesinde', acknowledged:'Koordinatör inceledi', revision:'Revizyon istendi', superseded:'Yeni sürüm oluşturuldu'};
const fileNames = {portfolio:'Portföy tablosu · CSV',brief:'Yönetim özeti · MD', performance:'Performans tablosu · CSV', handoff:'Devir ve kaynak paketi · JSON', learning:'Geri bildirim ve eğitim · MD'};
export function reporterScreen(state, ui,r) {
  const reports = Object.values(state.reports).toReversed();
  const saved = state.reports[ui.reportId] || reports[0];
  return `<div class="layout"><article class="panel"><h2>Raportör · dönem paketi</h2>
    ${periodsBar(ui)}${reportSummary(r)}
    <p>Yönetim özeti, performans, galeri portföyü, kanıtlı devir ve eğitim notu aynı veri kesitinden hazırlanır.</p>
    <ul class="compact">${Object.values(fileNames).map(label => `<li>${e(label)}</li>`).join('')}</ul>
    <div class="actions"><button class="primary" data-action="publish">Raporu hazırla ve demo Koordinatöre ilet</button></div>
    <h3>Rapor teslimleri</h3><ul class="list">${reports.map(row => `<li><div class="pair">
    <button data-action="report" data-id="${e(row.id)}" aria-pressed="${row.id === saved?.id}">${e(periods[row.snapshot.period])} · ${e(row.snapshot.start)} · v${row.rev}</button>
    ${chip(reportStates[row.status])}</div><small>${e(branchLabel(row.snapshot.branch))}</small></li>`).join('') ||
      '<li>Henüz rapor teslimi yok.</li>'}</ul>
    </article><aside class="panel"><h2>Koordinatör · teslim incelemesi</h2>
    ${saved ? `<p>${e(reportStates[saved.status])} · ${e(branchLabel(saved.snapshot.branch))}<br><span class="mono">${e(saved.id)}</span></p>
    ${reportSummary(saved.snapshot)}
    <div class="actions">${Object.keys(fileTypes).map(key => `<button data-action="download" data-id="${e(saved.id)}" data-file="${key}">${e(fileNames[key])}</button>`).join('')}</div>
    ${saved.status === 'submitted' ? `<form data-form="reportReview" data-id="${e(saved.id)}" data-rev="${saved.rev}">${noteField('Rapor değerlendirmesi')}
      <div class="actions"><button name="action" value="acknowledged" class="primary">İncelemeyi kaydet</button><button name="action" value="revision">Revizyon iste</button></div></form>` : ''}
    <details><summary>Rapor teslim geçmişi</summary><ul class="list">${saved.trail.map(t => `<li>
      <small>${e(stamp(t.at))} · ${e(roles[t.role])}</small>${e(t.note)}</li>`).join('')}</ul></details>` :
      '<p class="muted">Gönderilen demo raporu, sürümü ve dosyaları burada görünür.</p>'}</aside></div>`;
}

export function trainingScreen(state, ui) {
  const lessons = Object.values(state.coaching).toReversed();
  return `<div class="layout"><article class="panel"><h2>Ajana geri bildirim</h2>
    <p>Koordinatörün kaynaklı geri bildirimi, ajanın ilgili provayı çalıştırması ve Koordinatörün sonucu doğrulamasıyla ilerler.</p>
    ${lessons.map(lesson => {
      const item = state.cases[lesson.id];
      const action = lesson.status === 'tested' ? 'verify' : 'replay';
      return `<details open><summary>${e(item.title)} · ${e(coachingStates[lesson.status])}</summary>
        <p class="mono">${e(lesson.id)} · eğitim sürümü ${lesson.rev}</p><p class="prompt">${e(lesson.instruction)}</p>
        ${lesson.response ? `<p>${e(lesson.response.nextAction)}</p><ul class="compact">${lesson.response.checks.map(test =>
          `<li>${e(test.title)} · ${test.passed ? 'Geçti' : e(test.error)}</li>`).join('')}</ul>
          ${evidence(lesson.response.evidence)}` : ''}
        ${lesson.status !== 'verified' ? `<form data-form="coaching" data-id="${e(lesson.id)}" data-rev="${lesson.rev}" data-action="${action}">
          ${action === 'verify' ? `${noteField('Koordinatör doğrulama notu')}<div class="actions">
            <button class="primary" name="action" value="verify">Provayı doğrula</button><button name="action" value="revise">Yeni prova iste</button></div>`
            : '<button class="primary">Ajan olarak ilgili provayı çalıştır</button>'}</form>` : ''}
        <ul class="list">${lesson.trail.map(entry => `<li><small>${e(stamp(entry.at))} · ${e(roles[entry.role])}</small>${e(entry.note)}</li>`).join('')}</ul></details>`;
    }).join('') || '<p class="muted">Bir koordinatör dosyasından eğitim geri bildirimi gönderin.</p>'}
    </article><aside class="panel"><h2>Bağımsız senaryo provaları</h2>
      <p>Her prova kendi sentetik kopyasında çalışır.</p>
      <button data-action="allExercises" class="primary">Tüm provaları çalıştır</button>
      <ul class="list">${exercises.map(test => {
        const run = ui.testResults[test.id];
        return `<li><div class="pair"><button data-action="exercise" data-id="${test.id}">${e(test.title)}</button>
          ${run ? chip(run.passed ? 'Geçti' : 'Kaldı',run.passed ? 'good' : 'critical') : ''}</div>
          ${run?.error ? `<small>${e(run.error)}</small>` : ''}</li>`;
      }).join('')}</ul></aside></div>`;
}
