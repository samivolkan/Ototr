import {branchPeople, commercialLabels, leadSegments} from './portfolio.mjs?v=1.1.0';
import {
  initialDay, branches, people, outcomes, signals, proofTypes, workflowHours, statusOwners,
} from './policy.mjs?v=1.1.0';

const hour = 3_600_000;
const terminal = new Set(['accepted', 'rejected', 'cancelled']);
const closed = new Set(['closed', 'declined']);
const issueTypes = new Set(['capacity', 'pricing', 'campaign', 'complaint', 'ownership']);
const assert = (condition, message) => { if (!condition) throw Error(message); };
const plain = value => typeof value === 'string' && value.trim().length >= 3 && value.length <= 300;
const ref = value => typeof value === 'string' && /^[A-Z][A-Z0-9-]{2,70}$/.test(value);
export const demoTime = (day = initialDay, time = '08:00') => Date.parse(day + 'T' + time + ':00+03:00');
export const istDay = at => new Date(at + 3 * hour).toISOString().slice(0, 10);

export function createState(at = demoTime()) {
  return {
    at, version: 0, source: {online: true, last: at, gaps: [], held: []},
    leads: {}, commercial: {}, visits: {}, packages: {}, work: {}, cases: {}, reports: {}, coaching: {}, events: {}, audit: [],
  };
}

function note(state, actor, result, subject, message) {
  state.audit.push({at: state.at, actor, result, subject, message});
}

export function addCase(state, kind, subject, evidence, branch = '') {
  const [title, priority, owner, hours, recommendation] = signals[kind];
  const id = kind + ':' + subject;
  const previous = state.cases[id];
  if (previous?.evidence.includes(evidence)) return;
  const item = previous ?? {
    id, kind, subject, title, priority, owner, recommendation, branch,
    status: 'open', rev: 0, opened: state.at, due: state.at + hours * hour, evidence: [], feedback: [],
  };
  if (previous && (closed.has(item.status) || item.status === 'proof')) {
    item.status = 'open';
    item.due = state.at + hours * hour;
    delete item.proof;
  }
  item.evidence.push(evidence);
  item.rev++;
  state.cases[id] = item;
  note(state, 'agent', 'devir', id, title + ' · ' + evidence);
}

function visitFor(state, event) {
  const visit = state.visits[event.visit];
  assert(visit && visit.branch === event.branch, 'Ziyaret bu şubede bulunamadı.');
  assert(visit.rev === event.rev, 'Ziyaret sürümü değişmiş. Güncel kaydı doğrula.');
  return visit;
}

function readLead(state, event) {
  const {id, branch, gallery, person, title, segment, proof} = event;
  assert(ref(gallery) && branchPeople[branch].includes(person) && plain(title) &&
    Object.hasOwn(leadSegments,segment) && ref(proof), 'Aday için şube, sorumlu, sınıf ve kaynak belgesi gerekli.');
  const current = state.leads[gallery];
  const previousBranch = current?.branch || Object.values(state.visits).find(visit => visit.gallery === gallery)?.branch;
  if (previousBranch && previousBranch !== branch) {
    addCase(state,'ownership',gallery,id,previousBranch);
    return 'Şube sahipliği çakıştı. Mevcut galeri korunuyor.';
  }
  assert(!current || event.rev === current.rev, 'Adayın güncel sürümünü kullan.');
  state.leads[gallery] = {id:gallery, branch, person, title:title.trim(), segment, proof, evidence:id,
    at:current?.at ?? event.at, updatedAt:event.at, rev:(current?.rev || 0) + 1};
}

function fieldSlot(state, event) {
  const {gallery, branch, person, due, id} = event;
  const lead = state.leads[gallery];
  const visits = Object.values(state.visits).filter(visit => visit.gallery === gallery && visit.branch === branch);
  assert(lead?.branch === branch || (!lead && visits.length), 'Saha planı bu şubenin kayıtlı galerisine ait olmalı.');
  assert(branchPeople[branch].includes(person) && due > event.at, 'Doğru şubeden bir sorumlu ve ileri saat gerekli.');
  const open = Object.values(state.visits).filter(visit => ['planned','postponed'].includes(visit.status));
  const existing = open.find(visit => visit.gallery === gallery && visit.branch === branch);
  assert(!existing, 'Bu galeri için açık ziyaret planı var.');
  if (open.some(visit => visit.branch === branch && visit.person === person && Math.abs(visit.due - due) < 30 * 60_000)) {
    addCase(state,'capacity',gallery,id,branch);
    return 'Aynı danışmanın 30 dakikalık demo slotu dolu. Operasyona iş açıldı.';
  }
}

function readEvent(state, event) {
  const {id, kind, branch, visit: visitId} = event;
  if (kind === 'lead') return readLead(state,event);
  if (kind === 'issue') {
    assert(issueTypes.has(event.signal) && ref(event.subject) && plain(event.reason), 'İstisna için geçerli konu ve gerekçe gerekir.');
    addCase(state, event.signal, event.subject, id, branch);
    return;
  }
  if (kind === 'plan' || kind === 'fieldPlan') {
    assert(ref(visitId) && ref(event.gallery) && Object.hasOwn(people,event.person) && !state.visits[visitId], 'Plan kimliği, galeri veya sorumlu doğrulanamadı.');
    assert(event.person !== 'M01' || branch === 'nil', 'Şube yöneticisi kendi şubesiyle sınırlı.');
    assert(Number.isSafeInteger(event.due) && event.due >= event.at, 'Geçerli bir plan saati gerekir.');
    if (kind === 'fieldPlan') {
      const collision = fieldSlot(state,event);
      if (collision) return collision;
    }
    state.visits[visitId] = {id: visitId, branch, gallery: event.gallery, person: event.person, due: event.due,
      status: 'planned', rev: 1, stageAt: state.at, evidence: [id]};
    return;
  }
  if (kind === 'inspection') {
    const visit = state.visits[visitId];
    if (!visit || visit.branch !== branch || !ref(event.workOrder) || !ref(event.proof) ||
        !['accepted', 'hq', 'branch', 'returned'].includes(visit.status) || state.work[event.workOrder]) {
      addCase(state, 'inspection', ref(visitId) ? visitId : id, id, branch);
      return 'İş emri eşleşmedi veya tekrar geldi. Ekspertiz sayılmadı.';
    }
    assert(Number.isSafeInteger(event.completedAt) && event.completedAt >= visit.completedAt && event.completedAt <= state.at, 'Ekspertiz tarihi doğrulanamadı.');
    state.work[event.workOrder] = {id: event.workOrder, visit: visitId, branch, at: event.completedAt, evidence: id, proof: event.proof};
    return;
  }
  if (['package', 'payment', 'refund', 'gift', 'use'].includes(kind)) return packageEvent(state, event);
  const visit = visitFor(state, event);
  if (kind === 'followup') {
    assert(['branch','hq','accepted'].includes(visit.status) && ['offer','interest'].includes(visit.outcome) && ref(event.proof) &&
      Number.isSafeInteger(event.due) && event.due > event.at, 'Görüşme planı için açık fırsat, ileri tarih ve dayanak gerekli.');
    visit.followup = {due:event.due,evidence:id,proof:event.proof};
    return;
  }
  if (kind === 'postpone' || kind === 'cancel') {
    assert(['planned', 'postponed'].includes(visit.status) && plain(event.reason), 'Erteleme veya iptal için açık plan ve gerekçe gerekir.');
    if (kind === 'postpone') {
      assert(Number.isSafeInteger(event.due) && event.due > event.at, 'Gelecekte yeni bir ziyaret saati gerekir.');
      visit.due = event.due;
    }
    visit.status = kind === 'postpone' ? 'postponed' : 'cancelled';
  } else {
    assert(kind === 'result' && visit.status !== 'cancelled' && visit.status !== 'rejected', 'Bu ziyarete sonuç işlenemez.');
    assert(Object.hasOwn(outcomes,event.outcome) && ref(event.proof), 'Sonuç ve kaynak belgesi gerekir.');
    assert(Number.isSafeInteger(event.completedAt) && event.completedAt <= state.at &&
      (!visit.completedAt || event.completedAt === visit.completedAt), 'Gerçekleşme zamanı eksik ya da önceki sonuçla çelişiyor.');
    if (visit.outcome !== event.outcome) delete visit.followup;
    visit.outcome = event.outcome;
    visit.completedAt = event.completedAt;
    visit.proof = event.proof;
    visit.status = visit.person === 'M01' ? 'hq' : 'branch';
    delete visit.acceptedRev;
    if (event.outcome === 'lost') addCase(state, 'lost', visitId, id, branch);
    if (event.outcome === 'unavailable' && Object.values(state.visits).some(other => other.id !== visitId &&
      other.branch === branch && other.gallery === visit.gallery && other.outcome === 'unavailable' &&
      Math.abs(visit.completedAt - other.completedAt) <= 7 * 24 * hour)) {
      addCase(state, 'noContact', visitId, id, branch);
    }
  }
  visit.rev++;
  visit.stageAt = state.at;
  visit.evidence.push(id);
}

function packageEvent(state, event) {
  const {id, kind, branch, packageId} = event;
  assert(ref(packageId), 'Paket kimliği eksik.');
  if (kind === 'package') {
    const visit = state.visits[event.visit];
    assert(visit?.branch === branch && visit.outcome === 'sale' && !state.packages[packageId] &&
      !Object.values(state.packages).some(item => item.visit === event.visit), 'Pakete tekil bir satış beyanı bağlanmalı.');
    assert([10, 20].includes(event.size) && Number.isSafeInteger(event.amount) && event.amount > 0, '10/20 hak ve pozitif kuruş tutarı gerekir.');
    state.packages[packageId] = {id: packageId, visit: event.visit, branch, at: state.at, size: event.size,
      amount: event.amount, collected: 0, gift: 0, used: [], entries: [{event: id, kind, at: state.at, amount: event.amount}]};
    addCase(state, 'unpaid', packageId, id, branch);
    return;
  }
  const pkg = state.packages[packageId];
  assert(pkg?.branch === branch, 'Paket bu şubede bulunamadı.');
  assert(ref(event.proof), 'Finans, kampanya veya iş emri kaynağı gerekli.');
  if (kind === 'payment' || kind === 'refund') {
    const signed = kind === 'payment' ? event.amount : -event.amount;
    const next = pkg.collected + signed;
    if (!Number.isSafeInteger(event.amount) || event.amount <= 0 || next < 0 || next > pkg.amount ||
      Object.values(state.packages).some(p => p.entries.some(entry => ['payment','refund'].includes(entry.kind) && entry.proof === event.proof))) {
      addCase(state, 'unpaid', packageId, id, branch);
      return 'Tutar veya finans referansı uyuşmadı. Hareket işlenmedi.';
    }
    pkg.collected = next;
    if (kind === 'refund' || next < pkg.amount) addCase(state, 'unpaid', packageId, id, branch);
    pkg.entries.push({event: id, kind, at: state.at, amount: signed, proof: event.proof});
  } else if (kind === 'gift') {
    const decision = state.commercial[event.managementDecision];
    const caseItem = decision && state.cases[decision.caseId];
    const gallery = state.visits[pkg.visit]?.gallery;
    const authorized = decision ? decision.status === 'approved' && decision.kind === 'campaign' &&
      decision.branch === branch && decision.expiresAt > state.at && decision.limit === event.quantity &&
      [packageId, gallery].includes(decision.subject) && caseItem?.decision === decision.id
      : event.managementDecision === 'GM-KAMP-101' && event.id === 'OLAY-017' &&
        branch === 'nil' && packageId === 'PAK-101' && event.proof === 'KAMP-101-YAZILI' && event.quantity === 1;
    if (!authorized || !Number.isSafeInteger(event.quantity) || event.quantity <= 0 ||
        Object.values(state.packages).some(packageRow => packageRow.entries.some(entry =>
          entry.managementDecision === event.managementDecision || entry.kind === 'gift' && entry.proof === event.proof))) {
      addCase(state, 'campaign', packageId, id, branch);
      return 'Yazılı kampanya kararı ve tekil dayanak gerekir. Hak eklenmedi.';
    }
    pkg.gift += event.quantity;
    pkg.entries.push({event: id, kind, at: state.at, proof: event.proof, managementDecision: event.managementDecision, quantity: event.quantity});
  } else {
    const limit = event.right === 'paid' ? pkg.size : pkg.gift;
    const balance = limit - pkg.used.filter(use => use.right === event.right).length;
    if (!['paid','gift'].includes(event.right) || balance < 1 || pkg.collected !== pkg.amount ||
        Object.values(state.packages).some(p => p.used.some(use => use.proof === event.proof))) {
      addCase(state, 'rights', packageId, id, branch);
      return 'Hak türü, bakiye, tahsilat veya tekil iş emri uyuşmadı. Kullanım işlenmedi.';
    }
    pkg.used.push({right: event.right, proof: event.proof, event: id, at: state.at});
    if (event.right === 'paid' && balance <= 2) addCase(state, 'renewal', packageId, id, branch);
  }
}

function applySourceRecord(state, event) {
  try {
    const blocked = readEvent(state, event);
    state.events[event.id].status = blocked ? 'blocked' : 'received';
    note(state, 'feed', blocked ? 'askıda' : 'işlendi', event.id, blocked || event.label || event.kind);
  } catch (error) {
    state.events[event.id].status = 'invalid';
    addCase(state, 'invalid', event.id, event.id, event.branch);
    note(state, 'feed', 'karantina', event.id, error.message);
  }
}

function ingest(state, event) {
  assert(event && ref(event.id) && typeof event.kind === 'string', 'Geçerli olay kimliği ve türü gerekir.');
  assert(['outage','recover'].includes(event.kind) || Object.hasOwn(branches, event.branch), 'Geçerli bir demo şubesi gerekir.');
  const {at, label, ...payload} = event;
  const signature = JSON.stringify(Object.entries(payload).sort(([a], [b]) => a.localeCompare(b)));
  const existing = state.events[event.id];
  if (existing) {
    if (existing.signature === signature) return note(state, 'feed', 'tekrar', event.id, 'Aynı kaynak olayı yeniden işlendi sayılmadı.');
    const conflictRef = event.id + '-C' + (existing.conflicts.length + 1);
    if (!existing.conflicts.some(item => item.signature === signature)) {
      existing.conflicts.push({id: conflictRef, signature, event});
      addCase(state, 'conflict', event.id, conflictRef, event.branch);
    }
    return note(state, 'feed', 'karantina', event.id, 'Kaynak kimliği aynı, içerik farklı. İlk kayıt korundu.');
  }
  state.events[event.id] = {event, signature, status: 'received', conflicts: []};
  if (event.kind === 'outage') {
    if (state.source.online) state.source.gaps.push({id: event.id, from: state.at, restored: null, verified: null});
    state.source.online = false;
    addCase(state, 'outage', state.source.gaps.at(-1).id, event.id);
    return;
  }
  if (event.kind === 'recover') {
    assert(!state.source.online, 'Kaynak açık. Kurtarma olayı gerekmiyor.');
    const gap = state.source.gaps.at(-1);
    gap.restored = state.at;
    state.source.online = true;
    state.source.last = state.at;
    addCase(state, 'outage', gap.id, event.id);
    const held = state.source.held.splice(0);
    for (const pending of held) applySourceRecord(state, pending);
    note(state, 'feed', 'kurtarma', event.id, held.length + ' olay yeniden işlendi. Mutabakat bekleniyor.');
    return;
  }
  if (!state.source.online) {
    state.source.held.push(event);
    state.events[event.id].status = 'held';
    note(state, 'feed', 'bekletildi', event.id, 'Kesinti kuyruğunda.');
    return;
  }
  state.source.last = state.at;
  applySourceRecord(state, event);
}

function review(state, command) {
  const visit = state.visits[command.id];
  assert(visit && visit.rev === command.rev, 'Güncel ziyaret sürümü gerekiyor.');
  assert((visit.status === 'branch' && command.role === 'branch' && visit.branch === command.branch) ||
    (visit.status === 'hq' && command.role === 'hq'), 'Bu aşamada resmî ziyaret kararı bu role ait değil.');
  const allowed = command.role === 'branch' ? {forward:'hq', return:'returned'} : {accept:'accepted', reject:'rejected', return:'returned'};
  assert(Object.hasOwn(allowed,command.action) && plain(command.note), 'Geçerli karar ve gerekçe gerekiyor.');
  visit.status = allowed[command.action];
  visit.rev++;
  visit.stageAt = state.at;
  if (visit.status === 'accepted') {
    visit.acceptedRev = visit.rev;
    visit.acceptedAt = state.at;
  }
  const evidence = 'KARAR-' + visit.id + '-' + visit.rev;
  visit.evidence.push(evidence);
  note(state, command.role, command.action, visit.id, command.note + ' · ' + evidence);
}

function handleCase(state, command) {
  const item = state.cases[command.id];
  assert(item && item.rev === command.rev, 'Koordinatör dosyası değişmiş. Güncel sürümü aç.');
  assert(!closed.has(item.status) && plain(command.note), 'Açık dosya ve gerekçe gerekli.');
  const dueBefore = item.due;
  if (command.type === 'proof') {
    assert(!['pricing','campaign'].includes(item.kind), 'Ticari dosyada Genel Merkez kararı kaydedilmeli.');
    assert(['assigned','escalated'].includes(item.status) && command.role === item.owner &&
      command.evidenceType === proofTypes[item.kind] && ref(command.reference), 'Atanan rol, uygun kanıt türü ve belge kimliği gerekiyor.');
    if (item.kind === 'outage') assert(state.source.gaps.find(gap => gap.id === item.subject)?.restored, 'Kaynak tekrar açılmadan mutabakat sunulamaz.');
    if (item.kind === 'followup') {
      const plan = state.visits[item.subject]?.followup;
      assert(plan && plan.due > state.at && plan.proof === command.reference, 'Güncel ve geleceğe dönük temas planının belge kimliği gerekiyor.');
    }
    if (item.kind.endsWith('Sla')) {
      const current = state.visits[item.subject];
      const waiting = {visitSla:['planned'],branchSla:['branch'],hqSla:['hq'],reworkSla:['returned']}[item.kind];
      assert(!waiting.includes(current?.status), 'Ziyaret hâlâ aynı aşamada bekliyor.');
    }
    item.proof = {role: command.role, type: command.evidenceType, reference: command.reference, at: state.at};
    item.status = 'proof';
  } else {
    assert(command.role === 'coordinator', 'Bu karar Koordinatöre ait.');
    const {action} = command;
    if (action === 'close' || action === 'rework') {
      assert(item.status === 'proof' && item.proof, 'Önce sorumlu doğrulama kanıtı sunmalı.');
      if (action === 'close' && item.decision) {
        const decision = state.commercial[item.decision];
        assert(decision?.status !== 'approved' || decision.expiresAt > state.at, 'Ticari kararın geçerliliği dolmuş. Yeni inceleme iste.');
      }
      item.status = action === 'close' ? 'closed' : 'assigned';
      if (action === 'close' && item.kind === 'outage') state.source.gaps.find(gap => gap.id === item.subject).verified = state.at;
      if (action === 'rework') {
        item.status = item.decision ? 'escalated' : 'assigned';
        delete item.decision;
        assert(Number.isSafeInteger(command.due) && command.due > state.at, 'Yeniden inceleme için gelecek bir tarih belirle.');
        item.due = command.due;
        delete item.proof;
      }
    } else {
      assert(['open','assigned','escalated','deferred'].includes(item.status), 'Önce sunulan kanıtı değerlendir.');
      const actions = {assign:'assigned', defer:'deferred', escalate:'escalated', decline:'declined'};
      assert(Object.hasOwn(actions,action), 'Geçersiz koordinatör kararı.');
      if (action === 'decline') assert(item.priority !== 'Kritik', 'Kritik dosya kanıt olmadan kapatılamaz.');
      else {
        assert(Number.isSafeInteger(command.due) && command.due > state.at, 'Gelecekte bir termin belirle.');
        item.due = command.due;
      }
      item.status = actions[action];
    }
  }
  item.feedback.push({at: state.at, role: command.role, action: command.action || 'proof', note: command.note, proof: item.proof?.reference, dueBefore});
  item.rev++;
  note(state, command.role, item.status, item.id, command.note);
}

function handleCommercial(state, command) {
  const item = state.cases[command.id];
  assert(item && item.rev === command.rev && item.status === 'escalated' && ['pricing','campaign'].includes(item.kind) &&
    item.owner === 'hq' && command.role === 'hq', 'Güncel ve Genel Merkeze taşınmış ticari dosya gerekir.');
  assert(Object.hasOwn(commercialLabels,command.action) && plain(command.note), 'Geçerli karar ve yönetim gerekçesi gerekir.');
  const approved = command.action === 'approved';
  if (approved) {
    assert(plain(command.terms) && Number.isSafeInteger(command.expiresAt) && command.expiresAt > state.at,
      'Onayda koşul ve geçerlilik zamanı gerekir.');
    assert(Number.isSafeInteger(command.limit) && command.limit > 0 &&
      (item.kind !== 'pricing' || command.limit <= 100), 'Pozitif geçerli limit gerekli (iskonto yüzde, hediye adet).');
  }
  const reference = 'GM-DEMO-' + String(Object.keys(state.commercial).length + 1).padStart(3,'0');
  const decision = {id:reference, caseId:item.id, branch:item.branch, subject:item.subject, kind:item.kind,
    status:command.action, note:command.note.trim(), role:command.role, at:state.at, caseRev:item.rev,
    terms:approved ? command.terms.trim() : null, limit:approved ? command.limit : null,
    expiresAt:approved ? command.expiresAt : null};
  state.commercial[reference] = decision;
  item.decision = reference;
  item.feedback.push({at:state.at, role:command.role, action:command.action, note:command.note, proof:reference, dueBefore:item.due});
  item.evidence.push(reference);
  item.rev++;
  if (command.action === 'information') {
    item.status = 'open';
    delete item.proof;
  } else {
    item.status = 'proof';
    item.proof = {role:command.role, type:'management_decision', reference, at:state.at};
  }
  note(state,command.role,command.action,item.id,command.note + ' · ' + reference);
}

export function upgradeState(state) {
  return {...state, leads:state.leads || {}, commercial:state.commercial || {}};
}

function findOverdue(state) {
  for (const visit of Object.values(state.visits)) {
    if (['offer','interest'].includes(visit.outcome) && ['branch','hq','accepted'].includes(visit.status) &&
        state.at - visit.completedAt >= 48 * hour && (!visit.followup || visit.followup.due <= state.at)) {
      addCase(state,'followup',visit.id,visit.followup?.evidence || visit.proof,visit.branch);
    }
    if (terminal.has(visit.status) || !statusOwners[visit.status]) continue;
    const type = {planned:'visitSla', postponed:'visitSla', branch:'branchSla', hq:'hqSla', returned:'reworkSla'}[visit.status];
    const start = type === 'visitSla' ? visit.due : visit.stageAt;
    if (state.at - start >= workflowHours * hour) addCase(state, type, visit.id, visit.evidence.at(-1), visit.branch);
  }
  for (const item of Object.values(state.cases)) {
    if (item.status === 'deferred' && state.at >= item.due) {
      item.status = 'open';
      item.rev++;
      note(state, 'agent', 'yeniden açıldı', item.id, 'Erteleme süresi doldu. Koordinatör kararı gerekiyor.');
    }
  }
}

export function isOverdue(state, item) {
  return !closed.has(item.status) && state.at >= item.due;
}

export function dispatch(previous, command) {
  const next = structuredClone(upgradeState(previous));
  try {
    switch (command.type) {
      case 'source':
        assert(command.role === 'feed', 'Olaylar demo kaynağından gelmeli.');
        assert(Number.isSafeInteger(command.event?.at) && command.event.at <= next.at, 'Olay henüz kaynakta hazır değil.');
        ingest(next, command.event);
        break;
      case 'clock':
        assert(command.role === 'feed' && Number.isSafeInteger(command.at) && command.at >= next.at, 'Demo saati ileri gitmeli.');
        next.at = command.at;
        break;
      case 'review': review(next, command); break;
      case 'case':
      case 'proof': handleCase(next, command); break;
      case 'commercial': handleCommercial(next, command); break;
      default: throw Error('Bilinmeyen demo işlemi.');
    }
    findOverdue(next);
    next.version++;
    return {state: next, ok: true};
  } catch (error) {
    return {state: previous, ok: false, error: error.message};
  }
}
