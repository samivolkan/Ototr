import {workflowHours} from './policy.mjs?v=1.1.0';

export const leadSegments = {independent:'Bağımsız galeri', dealer:'Kurumsal bayi', fleet:'Filo alım-satım'};
export const branchPeople = {nil:['D01','M01'],gbz:['D02']};
export const funnel = {
  discovered:'Aday', planned:'Ziyaret planı', contacted:'İlk görüşme', offered:'Teklif',
  declared:'Paket beyanı', inspected:'İlk ekspertiz', repeat:'Tekrar iş',
};
export const commercialLabels = {approved:'Uygun bulundu', denied:'Reddedildi', information:'Ek bilgi istendi'};
const hour = 3_600_000;
const closed = new Set(['closed','declined']);
const scheduled = new Set(['planned','postponed']);
const pending = new Set(['branch','hq','returned']);
const qualified = visit => visit.status === 'accepted' && visit.acceptedRev === visit.rev && visit.outcome !== 'unavailable';
const newest = (a,b) => (b.completedAt ?? b.stageAt) - (a.completedAt ?? a.stageAt);
const openCase = item => !closed.has(item.status);
const priority = item => item.priority === 'Kritik' ? 0 : item.priority === 'Yüksek' ? 1 : 2;

export function accountCases(state, branch, gallery, visits, packages) {
  const subjects = new Set([gallery,...visits.map(visit => visit.id),...packages.map(pkg => pkg.id)]);
  return Object.values(state.cases).filter(item => item.branch === branch && subjects.has(item.subject) && openCase(item))
    .sort((a,b) => priority(a) - priority(b) || a.due - b.due);
}

function nextAction(state, cases, plans, reviews, last, packages, work) {
  const urgent = cases.find(item => item.priority === 'Kritik' || state.at >= item.due);
  if (urgent) return {kind:'case', id:urgent.id, owner:caseOwner(urgent), at:urgent.due, label:urgent.title};
  if (plans.length) {
    const plan = plans[0];
    return {kind:'visit', id:plan.id, owner:'field', at:plan.due, label:plan.due < state.at ? 'Ziyaret sonucunu kaydet' : 'Planlanan ziyaret'};
  }
  if (reviews.length) {
    const visit = reviews[0];
    return {kind:'visit', id:visit.id, owner:visit.status === 'returned' ? 'field' : visit.status,
      at:visit.stageAt + workflowHours * hour, label:visit.status === 'returned' ? 'İade edilen sonucu düzelt' : 'Ziyaret sonucu onayı'};
  }
  if (cases.length) {
    const item = cases[0];
    return {kind:'case', id:item.id, owner:caseOwner(item), at:item.due, label:item.title};
  }
  if (last?.outcome === 'lost') return {kind:'idle', owner:'field', label:'Kayıp nedeni ve uygun yeniden temas zamanı'};
  if (last?.followup) return {kind:'visit', id:last.id, owner:'field', at:last.followup.due, label:'Planlı galeri teması'};
  if (packages.some(pkg => pkg.collected < pkg.amount)) return {kind:'plan',owner:'finance',label:'Paket ödeme durumunu doğrula'};
  if (work.length) return {kind:'plan',owner:'field',label:'Sonraki ekspertiz ihtiyacını görüş'};
  if (last?.outcome === 'sale') return {kind:'plan',owner:'ops',label:'İlk ekspertiz iş emrini doğrula'};
  if (last) return {kind:'plan',owner:'field',at:last.completedAt + 48 * hour,label:'Yeni temas planla'};
  return {kind:'plan',owner:'field',label:'İlk ziyaret planını oluştur'};
}

export function buildPortfolio(state, branch = '') {
  const byAccount = new Map();
  const account = (id, ownerBranch) => {
    const key = ownerBranch + ':' + id;
    if (!byAccount.has(key)) byAccount.set(key,{key, id, branch:ownerBranch, visits:[], lead:null});
    return byAccount.get(key);
  };
  for (const lead of Object.values(state.leads || {})) {
    if (!branch || lead.branch === branch) account(lead.id,lead.branch).lead = lead;
  }
  for (const visit of Object.values(state.visits)) {
    if (!branch || visit.branch === branch) account(visit.gallery,visit.branch).visits.push(visit);
  }
  const rows = Array.from(byAccount.values(), row => {
    const visits = row.visits.toSorted(newest);
    const plans = visits.filter(visit => scheduled.has(visit.status)).sort((a,b) => a.due - b.due);
    const reviews = visits.filter(visit => pending.has(visit.status));
    const accepted = visits.filter(qualified);
    const declarations = accepted.filter(visit => visit.outcome === 'sale');
    const offers = accepted.filter(visit => ['sale','offer'].includes(visit.outcome));
    const ids = new Set(visits.map(visit => visit.id));
    const final = new Set(accepted.map(visit => visit.id));
    const packages = Object.values(state.packages).filter(pkg => pkg.branch === row.branch && ids.has(pkg.visit));
    const work = Object.values(state.work).filter(order => order.branch === row.branch && final.has(order.visit))
      .sort((a,b) => a.at - b.at);
    const repeat = new Set(work.map(order => order.visit)).size >= 2;
    const reached = [true, visits.some(visit => visit.status !== 'cancelled'), !!accepted.length,
      !!offers.length, !!declarations.length, !!work.length, repeat];
    // An existing gallery can arrive directly through an inspection and skip a package offer.
    // Keep independent milestone counts while displaying the farthest documented stage.
    const stage = Object.keys(funnel)[reached.findLastIndex(Boolean)];
    const cases = accountCases(state,row.branch,row.id,visits,packages);
    const last = accepted[0];
    const lost = last?.outcome === 'lost' && !plans.length && !reviews.length;
    const action = nextAction(state,cases,plans,reviews,last,packages,work);
    const lastVisit = visits[0] || null;
    const origin = visits.reduce((min,visit) => Math.min(min,visit.due,visit.completedAt ?? Infinity),row.lead?.at ?? Infinity);
    return {
      ...row, visits, title:row.lead?.title || row.id, segment:row.lead?.segment || '', reached, stage, lost, repeat,
      owner:row.lead?.person || lastVisit?.person || '', action, cases, work, packages, plans, reviews,
      accepted, daysOpen:Number.isFinite(origin) ? Math.max(0, Math.floor((state.at - origin) / (24 * hour))) : 0,
      origin:Number.isFinite(origin) ? origin : null,
      evidence:[...new Set([row.lead?.evidence, row.lead?.proof, ...visits.flatMap(v => v.evidence),
        ...work.flatMap(w => [w.proof,w.evidence]), ...cases.flatMap(c => c.evidence)].filter(Boolean))],
    };
  }).sort((a,b) => {
    const urgency = row => row.cases.some(item => item.priority === 'Kritik') ? 0 :
      row.action.at && row.action.at <= state.at ? 1 : row.lost ? 3 : 2;
    return urgency(a) - urgency(b) || (a.action.at ?? Infinity) - (b.action.at ?? Infinity) || a.title.localeCompare(b.title,'tr');
  });
  const totals = Object.keys(funnel).map((key,index) => ({key, attained:rows.filter(row => row.reached[index]).length,
    current:rows.filter(row => row.stage === key).length}));
  const inspected = totals.find(item => item.key === 'inspected').attained;
  const repeats = totals.find(item => item.key === 'repeat').attained;
  return {rows, totals, all:rows.length, inspected, repeats, lost:rows.filter(row => row.lost).length,
    firstRate:rows.length ? inspected / rows.length : null, repeatRate:inspected ? repeats / inspected : null};
}

export function caseOwner(item) {
  if (item.status === 'open' || item.status === 'proof') return 'coordinator';
  if (item.status === 'deferred') return 'scheduled';
  return item.owner;
}

const median = values => {
  if (!values.length) return null;
  const sorted = values.toSorted((a,b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle-1] + sorted[middle]) / 2;
};
export function decisionHealth(state, branch = '', windowStart = 0, windowEnd = state.at + 1) {
  const window = time => Number.isFinite(time) && time >= windowStart && time < windowEnd;
  const cases = Object.values(state.cases).filter(item => !branch || !item.branch || item.branch === branch);
  const active = cases.filter(openCase);
  const groups = new Map();
  for (const item of active) {
    const role = caseOwner(item);
    const row = groups.get(role) || {role,active:0,late:0,risk:0,critical:0};
    row.active++;
    if (item.priority === 'Kritik') row.critical++;
    if (state.at >= item.due) row.late++;
    else if (item.due - state.at <= 4 * hour) row.risk++;
    groups.set(role,row);
  }
  const received = cases.filter(item => window(item.opened));
  const first = received.flatMap(item => {
    const decision = item.feedback.find(entry => entry.role === 'coordinator');
    return decision && window(decision.at) ? [(decision.at - item.opened) / hour] : [];
  });
  const closures = cases.flatMap(item => item.feedback.filter(entry => entry.action === 'close' && window(entry.at)));
  const known = closures.filter(entry => Number.isFinite(entry.dueBefore));
  return {owners:[...groups.values()].sort((a,b) => b.late - a.late || b.critical - a.critical || b.active - a.active),
    active:active.length, late:active.filter(item => state.at >= item.due).length, critical:active.filter(item => item.priority === 'Kritik').length,
    opened:received.length, closed:closures.length, knownClosures:known.length,
    inSla:known.filter(entry => entry.at <= entry.dueBefore).length, medianHours:median(first)};
}
