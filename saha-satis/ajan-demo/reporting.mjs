import {buildPortfolio, commercialLabels, decisionHealth, funnel} from './portfolio.mjs?v=1.1.0';
import {branches, roles, periods, caseStates, stages, version} from './policy.mjs?v=1.1.0';
import {addCase, demoTime, istDay, isOverdue} from './model.mjs?v=1.1.0';

const dayMs = 86_400_000;
export const coverageFrom = demoTime('2026-11-01', '00:00');
export const targetPlan = {
  nil: {week: 4, month: 12},
  gbz: {week: 3, month: 9},
};
const percent = (n, d) => d ? n / d : null;
const iso = at => new Date(at).toISOString();
const startDay = at => demoTime(istDay(at), '00:00');
const monthStart = (at, offset) => {
  const day = istDay(at);
  const utc = new Date(Date.UTC(Number(day.slice(0,4)), Number(day.slice(5,7)) - 1 + offset, 1));
  return demoTime(utc.toISOString().slice(0,10), '00:00');
};

export function range(day, period) {
  const at = demoTime(day, '00:00');
  if (!Number.isFinite(at) || istDay(at) !== day || !Object.hasOwn(periods, period)) throw Error('Geçerli dönem ve tarih seç.');
  if (period === 'day') return {start: at, end: at + dayMs, previous: at - dayMs};
  if (period === 'month') return {start: monthStart(at, 0), end: monthStart(at, 1), previous: monthStart(at, -1)};
  const start = startDay(at) - ((new Date(at + 3 * 3_600_000).getUTCDay() + 6) % 7) * dayMs;
  return {start, end: start + 7 * dayMs, previous: start - 7 * dayMs};
}

function metrics(state, start, end, branch, person = '') {
  const includes = at => Number.isFinite(at) && at >= start && at < end;
  const inScope = record => !branch || record.branch === branch;
  const owned = visit => visit && inScope(visit) && (!person || visit.person === person);
  const visits = Object.values(state.visits).filter(visit => owned(visit) && includes(visit.completedAt));
  const accepted = visits.filter(visit => visit.status === 'accepted' && visit.acceptedRev === visit.rev);
  const pending = visits.filter(visit => ['branch','hq','returned'].includes(visit.status));
  const completed = accepted.filter(visit => visit.outcome !== 'unavailable');
  const sale = completed.filter(visit => visit.outcome === 'sale');
  const linked = record => owned(state.visits[record.visit]);
  const orders = Object.values(state.work).filter(order => linked(order) && includes(order.at) &&
    state.visits[order.visit].status === 'accepted' && state.visits[order.visit].acceptedRev === state.visits[order.visit].rev);
  const packages = Object.values(state.packages).filter(linked);
  const collections = packages.flatMap(pkg => pkg.entries).filter(entry => ['payment','refund'].includes(entry.kind) && includes(entry.at));
  const uses = packages.flatMap(pkg => pkg.used).filter(use => includes(use.at));
  return {
    reported: visits.length, branchWait: pending.filter(visit => visit.status === 'branch').length,
    hqWait: pending.filter(visit => visit.status === 'hq').length, returned: pending.filter(visit => visit.status === 'returned').length,
    rejected: visits.filter(visit => visit.status === 'rejected').length,
    accepted: accepted.length, completed: completed.length, unavailable: accepted.length - completed.length,
    galleries: new Set(completed.map(visit => visit.branch + ':' + visit.gallery)).size,
    sale: sale.length, conversion: percent(sale.length, completed.length), inspection: orders.length,
    package10: packages.filter(pkg => includes(pkg.at) && pkg.size === 10).length,
    package20: packages.filter(pkg => includes(pkg.at) && pkg.size === 20).length,
    declared: packages.filter(pkg => includes(pkg.at)).reduce((sum,pkg) => sum + pkg.amount, 0),
    collected: collections.filter(entry => entry.kind === 'payment').reduce((sum,entry) => sum + entry.amount, 0),
    refunded: -collections.filter(entry => entry.kind === 'refund').reduce((sum,entry) => sum + entry.amount, 0),
    net: collections.reduce((sum,entry) => sum + entry.amount, 0),
    paidUsed: uses.filter(use => use.right === 'paid').length, giftUsed: uses.filter(use => use.right === 'gift').length,
    evidence: [...new Set([
      ...visits.flatMap(visit => [...visit.evidence, visit.proof]),
      ...orders.flatMap(order => [order.evidence, order.proof]),
      ...packages.flatMap(pkg => [
        ...pkg.entries.filter(entry => includes(entry.at)).flatMap(entry => [entry.event, entry.proof, entry.managementDecision]),
        ...pkg.used.filter(use => includes(use.at)).flatMap(use => [use.event, use.proof]),
      ]),
    ].filter(Boolean))].sort(),
  };
}

function coverage(state, start, end, branch) {
  const gaps = state.source.gaps.filter(gap => !gap.verified && gap.from < end && (gap.restored ?? Infinity) >= start);
  const quality = Object.values(state.cases).filter(item => ['invalid','conflict'].includes(item.kind) &&
    !['closed','declined'].includes(item.status) && (!branch || !item.branch || item.branch === branch) &&
    item.evidence.some(id => {
      const event = state.events[id]?.event || Object.values(state.events[item.subject]?.conflicts || []).find(c => c.id === id)?.event;
      return event?.at >= start && event.at < end;
    }));
  return {hasCoverage: start >= coverageFrom && end > start, gaps: gaps.map(gap => gap.id), quality: quality.map(item => item.id)};
}

const active = item => !['closed', 'declined'].includes(item.status);
const rank = {Kritik: 0, Yüksek: 1, Orta: 2};
export function queue(state, branch = '') {
  return Object.values(state.cases).filter(item => !branch || !item.branch || item.branch === branch)
    .sort((a,b) => Number(active(b)) - Number(active(a)) || rank[a.priority] - rank[b.priority] || a.due - b.due);
}

export function buildReport(state, {day, period, branch = ''}) {
  if (branch && !Object.hasOwn(branches, branch)) throw Error('Geçersiz şube filtresi.');
  const {start, end, previous} = range(day, period);
  const measuredEnd = Math.max(start, Math.min(end, state.at + 1));
  const previousEnd = Math.min(start, previous + (measuredEnd - start));
  const current = metrics(state, start, measuredEnd, branch);
  const comparator = metrics(state, previous, previousEnd, branch);
  const source = coverage(state, start, measuredEnd, branch);
  const priorSource = coverage(state, previous, previousEnd, branch);
  const complete = source.hasCoverage && !source.gaps.length && !source.quality.length;
  const comparable = complete && priorSource.hasCoverage && !priorSource.gaps.length && !priorSource.quality.length;
  const rows = Object.keys(branches).filter(id => !branch || id === branch).map(id => {
    const stats = metrics(state, start, measuredEnd, id);
    const target = targetPlan[id][period] ?? null;
    const branchSource = coverage(state, start, measuredEnd, id);
    const mature = state.at >= end && branchSource.hasCoverage && !branchSource.quality.length && !branchSource.gaps.length &&
      stats.branchWait + stats.hqWait + stats.returned === 0;
    return {branch: id, ...stats, target, mature, targetRate: target === null ? null : stats.completed / target};
  });
  const persons = [...new Set(Object.values(state.visits).filter(v => (!branch || v.branch === branch) &&
    Number.isFinite(v.completedAt) && v.completedAt >= start && v.completedAt < measuredEnd).map(v => v.branch + ':' + v.person))]
    .sort().map(key => {
      const [id, person] = key.split(':');
      return {branch: id, person, ...metrics(state, start, measuredEnd, id, person)};
    });
  const cases = queue(state, branch).filter(active).map(item => ({
    id: item.id, title: item.title, status: item.status, priority: item.priority, branch: item.branch, owner: item.owner,
    due: iso(item.due), overdue: isOverdue(state, item), recommendation: item.recommendation, evidence: [...item.evidence],
    lastFeedback: item.feedback.at(-1) ?? null,
  }));
  const history = queue(state, branch).filter(item => item.feedback.length).map(item => ({
    id:item.id, status:item.status, feedback:structuredClone(item.feedback),
  }));
  const coaching = Object.values(state.coaching).filter(lesson => {
    const item = state.cases[lesson.id];
    return !branch || !item.branch || item.branch === branch;
  }).map(lesson => structuredClone(lesson));
  const ledger = Object.values(state.packages).filter(pkg => (!branch || pkg.branch === branch) &&
    (pkg.at >= start && pkg.at < measuredEnd || pkg.entries.some(entry => entry.at >= start && entry.at < measuredEnd) ||
      pkg.used.some(use => use.at >= start && use.at < measuredEnd))).map(pkg => ({
    id:pkg.id, branch:pkg.branch, visit:pkg.visit, size:pkg.size, amount:pkg.amount, collected:pkg.collected,
    paidLeft:pkg.size - pkg.used.filter(use => use.right === 'paid').length,
    giftLeft:pkg.gift - pkg.used.filter(use => use.right === 'gift').length,
    evidence:[...pkg.entries.flatMap(entry => [entry.event, entry.proof, entry.managementDecision]), ...pkg.used.flatMap(use => [use.event,use.proof])].filter(Boolean),
  }));
  const accounts = buildPortfolio(state,branch);
  const portfolio = {
    totals:accounts.totals, all:accounts.all, inspected:accounts.inspected, repeats:accounts.repeats, lost:accounts.lost,
    firstRate:accounts.firstRate, repeatRate:accounts.repeatRate,
    rows:accounts.rows.map(row => ({
      id:row.id, title:row.title, stage:row.stage, branch:row.branch, owner:row.owner, lost:row.lost,
      reviews:row.reviews.length, work:row.work.length, next:row.action, evidence:row.evidence,
    })),
  };
  const commercial = Object.values(state.commercial || {}).filter(item => !branch || item.branch === branch);
  const decisionFlow = decisionHealth(state,branch,start,measuredEnd);
  const findings = [];
  if (!complete) findings.push({title:'Veri koşullu', detail:'Kaynak kapsamı, kesinti veya karantina nedeniyle göstergeler ön izleme niteliğinde.'});
  if (current.branchWait + current.hqWait + current.returned)
    findings.push({title:'Onay ve düzeltme bekleyenler', detail:'Açık kayıtların bekleme süresini ait olduğu rol ile incele. Kesin ziyaret ve dönüşüme katma.'});
  if (current.completed < 3) findings.push({title:'Küçük örneklem', detail:'Üçün altında tamamlanmış görüşme var. Eğilim veya danışman sıralaması çıkarma.'});
  if (!comparable) findings.push({title:'Karşılaştırma askıda', detail:'Karşılaştırma için iki dönemin kapsama ve veri kalitesi birlikte doğrulanmalı.'});
  for (const row of rows) {
    if (row.target !== null && row.mature && row.completed < row.target)
      findings.push({title:'Hedef sapması · ' + branches[row.branch], detail:row.completed + '/' + row.target + ' kesin görüşme. Saha planı ve engelleri incele.', targetBranch:row.branch});
  }
  if (!findings.length) findings.push({title:'Dönem kontrolü', detail:'Kesin ziyaret, doğrulanmış ekspertiz ve finans hareketlerini kaynak kayıtlarıyla takip et.'});
  return {
    mode: 'sentetik-demo', policy: version, day, period, branch, asOf: iso(state.at), lastSourceAt: iso(state.source.last),
    start: istDay(start), end: istDay(end - 1), measuringUntil: iso(measuredEnd),
    previousStart: istDay(previous), previousUntil: iso(previousEnd), openPeriod: state.at < end,
    complete, comparable, source, priorSource, current, comparator: comparable ? comparator : null, rows, persons, cases, findings, history, coaching, ledger, portfolio, commercial, decisionFlow,
  };
}

export function sendPerformance(state, options) {
  const report = buildReport(state, options);
  const next = structuredClone(state);
  for (const finding of report.findings.filter(item => item.targetBranch)) {
    const branch = finding.targetBranch;
    const subject = branch + ':' + options.period + ':' + report.start;
    addCase(next, 'target', subject, 'KPI-' + branch.toUpperCase() + '-' + report.start + '-' + options.period.toUpperCase(), branch);
  }
  if (next.audit.length === state.audit.length) return {state, ok:false, error:'Koordinatöre devredilecek yeni, olgun hedef sapması yok.'};
  next.version++;
  return {state: next, ok:true};
}

function fingerprint(report) {
  const {asOf, lastSourceAt, measuringUntil, previousUntil, ...content} = report;
  return JSON.stringify(content);
}
const reportKey = report => [report.period, report.start, report.branch || 'all'].join(':');

export function reportAction(state, command) {
  const fail = error => ({state, ok:false, error});
  if (command.type !== 'publish' && command.type !== 'reportReview') return fail('Bilinmeyen rapor işlemi.');
  const next = structuredClone(state);
  if (command.type === 'publish') {
    if (command.role !== 'reporter') return fail('Koordinatöre raporu Raportör iletir.');
    const report = buildReport(state, command.options);
    const key = reportKey(report);
    const previous = Object.values(state.reports).filter(item => item.key === key).at(-1);
    const mark = fingerprint(report);
    if (previous?.fingerprint === mark && previous.status !== 'revision') return fail('Bu kapsam ve içerikte rapor zaten hazırlanmış.');
    const rev = (previous?.rev ?? 0) + 1;
    const id = 'RAP-' + key + '-V' + rev;
    if (previous) next.reports[previous.id].status = 'superseded';
    next.reports[id] = {
      id, key, rev, fingerprint: mark, status: 'submitted', snapshot: report,
      trail: [{at: iso(state.at), role:'reporter', action:'submitted', note:'Dönem paketi koordinatöre iletildi.'}],
    };
  } else {
    const saved = next.reports[command.id];
    const {action, note} = command;
    if (command.role !== 'coordinator' || saved?.status !== 'submitted' || saved.rev !== command.rev ||
      !['acknowledged','revision'].includes(action) || typeof note !== 'string' || note.trim().length < 3 || note.length > 300)
      return fail('Geçerli rapor sürümü, Koordinatör rolü ve gerekçe gerekiyor.');
    if (action === 'acknowledged' && (!saved.snapshot.complete || fingerprint(buildReport(state, saved.snapshot)) !== saved.fingerprint))
      return fail('Rapor koşullu veya değişmiş. Revizyon iste ve güncel kanıtla yeniden oluştur.');
    saved.status = action;
    saved.trail.push({at: iso(state.at), role:command.role, action, note:note.trim()});
  }
  next.version++;
  return {state: next, ok:true};
}

const money = cents => (cents / 100).toLocaleString('tr-TR', {style:'currency', currency:'TRY'});
export const ratioLabel = ratio => ratio === null ? '—' : new Intl.NumberFormat('tr-TR', {style:'percent', maximumFractionDigits:1}).format(ratio);
export const metricLabels = {
  reported:'Beyan edilen sonuç', accepted:'Merkez kabulü', completed:'Kesin görüşme', unavailable:'Ulaşılamadı · merkez kabulü',
  galleries:'Farklı galeri', sale:'Dönüşen ziyaret', conversion:'Ziyaret → paket beyanı oranı', inspection:'Doğrulanmış ekspertiz',
  branchWait:'Şube bekleyen', hqWait:'Merkez bekleyen', returned:'Düzeltme bekleyen', rejected:'Merkez reddi',
  package10:'10’lu paket', package20:'20’li paket', declared:'Beyan tutarı', collected:'Doğrulanmış brüt tahsilat',
  refunded:'Doğrulanmış iade', net:'Net tahsilat', paidUsed:'Ücretli kullanım', giftUsed:'Hediye kullanım',
};
export const formatMetric = (key, value) => value == null ? '—' : key === 'conversion' ? ratioLabel(value)
  : ['declared','collected','refunded','net'].includes(key) ? money(value) : String(value);
const escMd = value => String(value).replace(/[<>\\]/g, '').replace(/\r?\n/g, ' ');
const csvCell = value => '"' + String(value ?? '').replaceAll('"', '""') + '"';
export const fileTypes = {
  brief:['yonetim-ozeti.md', 'text/markdown;charset=utf-8'],
  portfolio:['galeri-portfoyu.csv', 'text/csv;charset=utf-8'],
  performance:['performans.csv', 'text/csv;charset=utf-8'],
  handoff:['koordinator-devir-ve-kanit.json', 'application/json'],
  learning:['geri-bildirim-ve-egitim.md','text/markdown;charset=utf-8'],
};

export function exportFile(record, type) {
  const {snapshot: r, id, status, trail} = record;
  const scope = branches[r.branch] || 'Tüm demo şubeleri';
  if (type === 'handoff') return JSON.stringify({
    id, status, source: r.mode, policy: r.policy, report: r, trail,
    decisionScope: 'Koordinatör triage ve rapor incelemesi yapar. Ziyaret ve ticari kararlar yetkili insanda kalır.',
  }, null, 2);
  if (type === 'portfolio') {
    const headers = ['Kaynak','Rapor','Gözlem kesiti','Şube','Galeri','Aşama','Sorumlu','Kayıp','Onayda','Doğrulanmış iş',
      'Sonraki adım','İş sırası','Termin','Kanıt'];
    const output = (r.portfolio?.rows || []).map(row => [
      'SENTETİK DEMO',id,r.asOf,branches[row.branch],row.id,funnel[row.stage],row.owner,row.lost ? 'Evet' : 'Hayır',
      row.reviews,row.work,row.next.label,roles[row.next.owner],row.next.at == null ? '' : iso(row.next.at),row.evidence.join(' · '),
    ]);
    const rows = output.length ? output : [['SENTETİK DEMO',id,r.asOf,'Bu rapor sürümünde portföy kaydı bulunmuyor.']];
    return '\uFEFF' + [headers,...rows].map(values => values.map(csvCell).join(';')).join('\r\n') + '\r\n';
  }
  if (type === 'performance') {
    const keys = Object.keys(metricLabels);
    const lines = [['Kaynak','Rapor kimliği','Dönem başlangıcı','Dönem sonu','Veri durumu','Şube','Danışman',...keys.map(k => metricLabels[k]),'Hedef','Hedef oranı','Hedef dönemi olgun']];
    const line = (row, label, person = '') => ['SENTETİK DEMO',id,r.start,r.end,r.complete ? 'Kapsam doğrulandı' : 'Koşullu',
      label,person,...keys.map(k => r.source.hasCoverage ? row[k] : null),row.target,r.source.hasCoverage ? row.targetRate : null,row.mature == null ? '' : row.mature ? 'Evet' : 'Hayır'];
    lines.push(line(r.current, scope));
    for (const row of r.rows) lines.push(line(row, branches[row.branch]));
    for (const row of r.persons) lines.push(line(row, branches[row.branch], row.person));
    lines.push(['Birim','Tutarlar kuruş, oranlar 0–1, boş hücre hesaplanamayan değer']);
    return '\uFEFF' + lines.map(values => values.map(csvCell).join(';')).join('\r\n') + '\r\n';
  }
  const head = ['# ' + (type === 'learning' ? 'Geri bildirim ve eğitim' : 'Yönetim özeti') + ' · SENTETİK DEMO',
    '', id + ' · ' + periods[r.period] + ' · ' + scope + ' · ' + r.start + ' – ' + r.end,
    'Politika ' + version + ' · Rapor durumu ' + status + ' · Kesit ' + r.asOf, ''];
  if (type === 'learning') return [...head,
    '## Koordinatör geri bildirimi', '',
    ...trail.map(t => '- ' + t.at + ' · ' + roles[t.role] + ' · ' + escMd(t.note)), '',
    ...r.cases.map(item => '- ' + item.id + ' · ' + (item.lastFeedback ? escMd(item.lastFeedback.note) : 'Geri bildirim bekliyor') +
      ' · ' + roles[item.owner] + ' · termin ' + item.due + ' · dayanak ' + item.evidence.join(', ')), '',
    '## Dosya karar geçmişi', '',
    ...r.history.flatMap(item => item.feedback.map(entry => '- ' + item.id + ' · ' + roles[entry.role] + ' · ' + escMd(entry.note))), '',
    '## Ajan prova sonuçları', '',
    ...r.coaching.flatMap(lesson => [
      '- ' + lesson.id + ' · ' + escMd(lesson.instruction),
      ...lesson.trail.map(entry => '  - ' + iso(entry.at) + ' · ' + roles[entry.role] + ' · ' + escMd(entry.note)),
      ...(lesson.response?.checks || []).map(check => '  - ' + check.title + ' · ' + (check.passed ? 'Geçti' : 'Kaldı')),
    ]), '',
    '## Sonraki simülasyon provası', '',
    '- Şube ve merkez görevlerini ayır, geri bildirim sonrası yeni kanıtı aynı dosyaya bağla.',
    '- Eğitim kuralı değişikliği için kanıtlı öneri oluştur. Yürürlük için yetkili insan kararı gerekir.',
  ].join('\n');
  return [...head,
    r.openPeriod ? 'Dönem devam ediyor.' : 'Dönem kapanmış.',
    r.complete ? 'Demo kaynak kapsamı doğrulandı.' : 'Koşullu rapor. Kesin yönetim sunumu beklemeli.',
    'Son kaynak okuması ' + r.lastSourceAt, '', '## Göstergeler', '',
    ...Object.keys(metricLabels).map(k => '- ' + metricLabels[k] + ' · ' + (r.source.hasCoverage ? formatMetric(k,r.current[k]) : 'Kapsam yok') +
      (r.comparator ? ' · önceki ' + formatMetric(k,r.comparator[k]) : '')),
    '', '## Performans gözlemleri', '', ...r.findings.map(f => '- ' + f.title + ' · ' + f.detail),
    '', '## Karar ve iş devri', '',
    ...r.cases.map(item => '- ' + item.id + ' · ' + item.title + ' · ' + caseStates[item.status] + ' · ' +
      roles[item.owner] + ' · termin ' + item.due + ' · ' + item.recommendation + ' · dayanak ' + item.evidence.join(', ')),
    '', '## Güncel galeri portföyü ve karar akışı', '',
    ...(r.portfolio ? [
      '- Portföy · ' + r.portfolio.all + ' galeri · ' + r.portfolio.inspected + ' ilk ekspertiz · ' + r.portfolio.repeats + ' tekrar iş',
      ...r.portfolio.totals.map(stage => '- ' + funnel[stage.key] + ' · ulaşılan ' + stage.attained + ' · güncel aşama ' + stage.current),
    ] : []),
    ...(r.decisionFlow ? [
      '- Açık ' + r.decisionFlow.active + ' · geciken ' + r.decisionFlow.late + ' · kritik ' + r.decisionFlow.critical,
      ...r.decisionFlow.owners.map(item => '- ' + roles[item.role] + ' · ' + item.active + ' açık / ' + item.late + ' geciken'),
    ] : []),
    ...(r.commercial || []).map(d => '- ' + d.id + ' · ' + commercialLabels[d.status] + ' · ' + d.subject +
      (d.expiresAt ? ' · geçerlilik ' + iso(d.expiresAt) : '')),
    '', '## Kaynak kayıtları', '', r.current.evidence.join(', ') || 'Dönem kaydı yok.',
  ].join('\n');
}
