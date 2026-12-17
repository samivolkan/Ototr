// Deterministic workflow core. No browser, network or UI dependencies.
import {operatingContext} from './operations-context.mjs';
import {ensureLifecycle,advanceLifecycle,evidenceCurrent,canReview,ensureOperations,deliverNotifications,reassignLifecycle} from './task-lifecycle.mjs';
export const FLOW_PLANS = {
  legal:{name:'Hukuk ve sözleşme incelemesi',module:'legal',steps:[
    ['Sözleşme ve kaynak belgeleri incele','hq','FRA-02','human'],
    ['Hukuki değerlendirme ve güncel kanıtı teslim et','hq','FRA-02','human'],
    ['Bağımsız yönetici kararını ve kapanışı kaydet','hq','FRA-04','human'],
  ]},
  franchise: { name: 'Franchise başvurusu', module: 'franchise', steps: [
    ['Başvuruyu sınıflandır ve evrakları incele', 'franchise', 'FRA-01', 'agent'],
    ['Eksik evrakları tamamla ve ön görüşmeyi kaydet', 'franchise', 'FRA-01', 'human'],
    ['Finans yeterliliğini ve tahsilat kanıtını incele', 'finance', 'FIN-02', 'human'],
    ['Sözleşme maddelerini ve imza kanıtını kontrol et', 'hq', 'FRA-02', 'human'],
    ['Koordinatör kararını ve açılış koşullarını kaydet', 'hq', 'FRA-04', 'human'],
    ['Şube açılış teslimini doğrula', 'branch', 'FRA-03', 'human'],
  ] },
  hr: { name: 'İK işe giriş ve yetki', module: 'hr', steps: [
    ['Personel ve evrak kontrolü hazırla', 'hr', 'HR-01', 'agent'],
    ['İşe giriş bilgilerini ve rolü doğrula', 'hr', 'HR-01', 'human'],
    ['Birim ve erişim onayını kaydet', 'hq', 'HR-01', 'human'],
    ['Eğitim ve yeterlilik teslimini kaydet', 'branch', 'HR-02', 'human'],
  ] },
  finance: { name: 'Finans belge ve mutabakat', module: 'finance', steps: [
    ['Finans belgesini ve açık kalemleri incele', 'finance', 'FIN-02', 'agent'],
    ['Mutabakat kanıtını tamamla', 'finance', 'FIN-03', 'human'],
    ['Finans kontrol kararını kaydet', 'hq', 'FIN-04', 'human'],
  ] },
  sales: { name: 'Satış fırsatı ve teklif', module: 'saha-satis', steps: [
    ['Fırsatı ve mükerrer müşteri kaydını incele', 'sales', 'SALE-02', 'agent'],
    ['Müşteri görüşmesini ve teklifi kaydet', 'sales', 'SALE-01', 'human'],
    ['Teklifin finans koşullarını doğrula', 'finance', 'FIN-02', 'human'],
    ['Satış sonucunu ve sonraki teması kaydet', 'sales', 'SALE-01', 'human'],
  ] },
  complaints: { name: 'Müşteri şikâyeti ve çözüm', module: 'complaints', steps: [
    ['Şikâyeti sınıflandır ve çözüm önerisini hazırla', 'complaints', 'COM-01', 'agent'],
    ['Müşteri temasını ve çözüm kanıtını kaydet', 'complaints', 'COM-02', 'human'],
    ['Şube çözümünü ve kalite kontrolünü tamamla', 'branch', 'COM-02', 'human'],
  ] },
  marketing: { name: 'Pazarlama içerik ve yayın hazırlığı', module: 'marketing', steps: [
    ['İçerik ve kanal planı taslağını hazırla', 'marketing', 'SEO-03', 'agent'],
    ['İçerik ve kaynakları doğrula', 'marketing', 'SEO-02', 'human'],
    ['Yayın hazırlığı onayını kaydet', 'hq', 'SEO-03', 'human'],
  ] },
};

export const FLOW_LABELS = {correction:'Düzeltme istendi', todo: 'Kabul bekliyor', progress: 'Çalışılıyor', review: 'Onay bekliyor', done: 'Kapandı', error: 'Ajan hatası', blocked: 'Sorumlu gerekli' };
const teams = (person) => person.demoTeams || (person.team ? [person.team] : []);
export const isFlowTask = (task) => {
  const meta = task?.workflowMeta, run = meta?.run, plan = FLOW_PLANS[run?.plan];
  return meta?.managed === true && !!plan && Number.isInteger(meta.step) && meta.step >= 0 && meta.step < plan.steps.length &&
    Number.isInteger(meta.version) && meta.version > 0 && Array.isArray(run.owners) && run.owners.length === plan.steps.length &&
    Array.isArray(run.observers) && typeof run.id === 'string' && typeof run.key === 'string' && typeof run.sourceRef === 'string';
};
const manager = (person) => person?.status === 'active' && ['Owner', 'Admin'].includes(person.role);
const writable = (person) => person?.status === 'active' && person.role !== 'Guest';
const person = (data, id) => data.members.find((p) => p.id === id);
const fail = (message) => { throw new Error(message); };
const bounded = (value, max, label) => {
  const text = String(value || '').trim();
  if (!text || text.length > max) fail(`${label} 1–${max} karakter olmalı.`);
  return text;
};
function context(data, actor) {
  const current = person(data, actor);
  if (!writable(current)) fail('Bu işlem için aktif bir çalışan hesabı gerekli.');
  return current;
}
function canProject(data, task, actor) {
  const p = data.projects.find((p) => p.id === task.project && !p.archived);
  return !!p && (manager(person(data, actor)) || !p.private || p.members.includes(actor) || task.assignee === actor || task.reviewerId === actor || task.observers?.includes(actor));
}
export function flowVisible(data, task, actor) {
  if (person(data, actor)?.status !== 'active') return false;
  if (!isFlowTask(task) || task.archived || !canProject(data, task, actor)) return false;
  return manager(person(data, actor)) || task.assignee === actor || task.reviewerId === actor || task.observers?.includes(actor);
}
export function flowActions(data, task, actor) {
  if (!flowVisible(data, task, actor) || !writable(person(data, actor))) return [];
  if (task.workflowMeta.blocked) return [];
  if (task.status === 'todo' && task.assignee === actor) return ['accept'];
  if (task.status === 'progress' && task.assignee === actor) return task.workflowMeta.execution === 'agent'
    ? task.workflowMeta.error ? ['retry'] : ['agentResult', 'agentError'] : ['submit'];
  if (task.status === 'review' && task.reviewerId === actor && canReview(data,task,actor)) return evidenceCurrent(task)?['approve', 'return']:['return'];
  return [];
}
function emit(data, task, actor, verb, now, note = '') {
  const id = `flow-${task.id}-${task.workflowMeta.version}-${verb}`;
  const entry = { id, by: actor, verb, task: task.id, project: task.project, at: now, extra: note };
  data.activity.unshift(entry);
  task.workflowHistory ||= [];
  task.workflowHistory.push({ ...entry });
  const recipients = new Set([task.assignee, task.reviewerId, ...(task.observers || [])]);
  for (const recipient of recipients) {
    if (!recipient || recipient === actor || person(data, recipient)?.status!=='active') continue;
    const operations=ensureOperations(data),noticeId=`${id}-${recipient}`;
    if(!operations.outbox.some(n=>n.id===noticeId))operations.outbox.push({id:noticeId,eventId:id,taskId:task.id,recipient,channel:'in-app',state:'queued',createdAt:now,sentAt:null,seenAt:null,error:''});
  }
  deliverNotifications(data,{failIds:data.taskOperations.deliveryFailIds||[]},now);
  task.updated = now;
}
function projectFor(data, run, owner, reviewer, observers, now) {
  // Workflow projects are dedicated. Existing project access is never widened.
  const base = `${run.id}-unit-${owner.team || 'hq'}`;
  let project = data.projects.find((p) => !p.archived && (p.id === base || p.id.startsWith(base + '-')) && p.team === owner.team);
  const id = data.projects.some((p) => p.id === base) ? `${base}-${globalThis.crypto.randomUUID().slice(0, 8)}` : base;
  if (!project) {
    project = { id, key: 'AKS', name: `${data.teams.find((t) => t.id === owner.team)?.name || 'Ortak'} iş akışları`,
      desc: 'Birimler arası iş ve teslim takibi', team: owner.team, lead: reviewer.id,
      members: [], private: true, access: 'private', icon: 'workflow', color: 'teal', status: 'active', milestones: [], last: now };
    data.projects.push(project); data.projOrder.push(id);
  }
  project.members = [...new Set([...project.members, owner.id, reviewer.id, ...observers])];
  return project;
}
function makeStep(data, run, index, actor, now) {
  const plan = FLOW_PLANS[run.plan], [title, unit, agentId, execution] = plan.steps[index];
  const owner = person(data, run.owners[index]), reviewer = person(data, run.reviewer);
  if (!writable(owner) || !writable(reviewer) || owner.id === reviewer.id) fail('Sıradaki sorumlu ve bağımsız onaylayıcı aktif olmalı.');
  const id = `${run.id}-step-${index}`;
  if (data.tasks.some((t) => t.id === id)) fail('Bu akış adımı zaten oluşturulmuş.');
  const observers = [...new Set([...run.observers, ...run.owners.slice(0, index)].filter((id) => writable(person(data, id))))];
  const project = projectFor(data, run, owner, reviewer, observers, now);
  const due = new Date(now + 2 * 86400000).toISOString().slice(0, 10);
  const task = { id, key: `AKS-${data.tasks.filter(isFlowTask).length + 1}`, project: project.id, title,
    desc: run.summary, status: 'todo', priority: 'high', assignee: owner.id, creator: actor,
    due, dueTime: '18:00', start: new Date(now).toISOString().slice(0, 10), labels: [], subtasks: [], attachments: [], deps: [],
    helpers: [], participants: [], observers, observerIds: observers, estimate: null, recur: null, fav: false,
    order: data.tasks.length + 1, created: now, updated: now, agentId, sourceType: index ? plan.steps[index - 1][3] === 'agent' ? 'agent' : 'workflow' : run.origin,
    sourceId: index ? `${run.id}-step-${index - 1}` : run.sourceRef, sourceUnitId: index ? plan.steps[index - 1][1] : unit,
    targetUnitId: unit, reviewerId: reviewer.id, workflow: run.plan, workflowStage: 'assigned', nextAssigneeId: run.owners[index + 1] || null,
    workflowMeta: { managed: true, version: 1, execution, run: globalThis.structuredClone(run), step: index, error: '', blocked: '' } };
  data.tasks.push(task);
  ensureLifecycle(data,task,now);
  emit(data, task, actor, 'Görevi atadı', now, `${run.sourceRef} · ${index + 1}/${plan.steps.length} · ${owner.name}`);
  return task;
}
export function startFlow(data, { plan: planId, sourceRef, summary, origin = 'human', owners, reviewer, observers = [] }, actor, now = Date.now()) {
  if (!manager(context(data, actor))) fail('Akış başlatma yetkisi yöneticide.');
  const plan = FLOW_PLANS[planId];
  if (!plan) fail('İş akışı bulunamadı.');
  sourceRef = bounded(sourceRef, 120, 'Kaynak kayıt numarası');
  summary = bounded(summary, 2000, 'Talimat');
  if (!['human', 'agent', 'module'].includes(origin)) fail('Geçersiz görev kaynağı.');
  if (!Array.isArray(owners) || owners.length !== plan.steps.length || owners.some((id) => !writable(person(data, id)))) fail('Her adım için aktif sorumlu gerekli.');
  if (!writable(person(data, reviewer)) || owners.includes(reviewer)) fail('Onaylayıcı adım sorumlularından farklı olmalı.');
  const reviewerPerson=person(data,reviewer),reviewerContext=operatingContext(data,reviewer);
  if(!manager(reviewerPerson)&&!(plan.steps.every(step=>reviewerContext.units.includes(step[1]))&&['branch','department','coordinator'].includes(reviewerContext.role)))fail('Akış için yetkili ve bağımsız yönetici onaylayıcı gerekli.');
  if (!Array.isArray(observers) || observers.some((id) => !writable(person(data, id)))) fail('Gözlemci aktif bir çalışan olmalı.');
  const key = `${planId}:${sourceRef.toLocaleLowerCase('tr-TR')}`;
  const existing = data.tasks.find((t) => isFlowTask(t) && t.workflowMeta.run.key === key);
  if (existing) return { task: existing, duplicate: true };
  const run = { id: `wf-${globalThis.crypto.randomUUID()}`, key, plan: planId, sourceRef, summary, origin, owners: [...owners], reviewer, observers: [...observers], startedAt: now };
  return { task: makeStep(data, run, 0, actor, now), duplicate: false };
}
export function advanceFlow(data, taskId, action, { note = '', version } = {}, actor, now = Date.now()) {
  context(data, actor);
  const task = data.tasks.find((t) => t.id === taskId);
  if (!isFlowTask(task) || !flowVisible(data, task, actor)) fail('Görev bulunamadı veya erişiminiz yok.');
  if (version !== task.workflowMeta.version) fail('Görev güncellendi. Güncel durumu açıp tekrar deneyin.');
  if (!flowActions(data, task, actor).includes(action)) fail('Bu işlem bu kullanıcı veya görev durumu için uygun değil.');
  if (action !== 'accept' && action !== 'retry') note = bounded(note, 4000, 'Sonuç veya gerekçe');
  const meta = task.workflowMeta, run = meta.run;
  const nextIndex = meta.step + 1;
  if (action === 'approve' && FLOW_PLANS[run.plan].steps[nextIndex]) {
    const nextOwner = person(data, run.owners[nextIndex]), reviewer = person(data, run.reviewer);
    if (!writable(nextOwner) || !writable(reviewer) || nextOwner.id === reviewer.id) fail('Sıradaki sorumlu pasif veya onaylayıcıyla aynı. Önce İK atamasını düzeltin.');
    if (data.tasks.some((t) => t.id === `${run.id}-step-${nextIndex}`)) fail('Sıradaki görev zaten oluşturuldu.');
  }
  if(['accept','submit','agentResult','return','approve'].includes(action)){
    ensureLifecycle(data,task,now);
    advanceLifecycle(data,taskId,action==='agentResult'?'submit':action,{version:task.lifecycle.version,note,online:true},actor,now,{emit:false});
  }
  meta.version++;
  if (action === 'accept') { task.status = 'progress'; task.workflowStage = 'progress'; meta.acceptedAt = now; }
  if (action === 'submit' || action === 'agentResult') {
    task.status = 'review'; task.workflowStage = 'review'; meta.result = note; meta.submittedAt = now;
    if (action === 'agentResult') meta.agentResult = { agentId: task.agentId, text: note, at: now, simulated: true };
  }
  if (action === 'agentError') { meta.error = note; task.workflowStage = 'progress'; }
  if (action === 'retry') { meta.error = ''; meta.attempts = (meta.attempts || 1) + 1; }
  if (action === 'return') { task.status = 'progress'; task.workflowStage = 'correction'; meta.returnReason = note; }
  if (action === 'approve') {
    task.status = 'done'; task.workflowStage = 'done'; task.completedAt = now; meta.approvedAt = now; meta.approvedBy = actor;
  }
  const verbs = { accept: 'Görevi kabul etti', submit: 'Teslimi onaya gönderdi', agentResult: 'Ajan sonucunu onaya gönderdi', agentError: 'Ajan hatasını kaydetti', retry: 'Ajan işini yeniden denedi', return: 'Revizyon istedi', approve: 'Teslimi onayladı' };
  emit(data, task, actor, verbs[action], now, note);
  let next = null;
  if (action === 'approve' && FLOW_PLANS[run.plan].steps[nextIndex]) {
    next = makeStep(data, run, nextIndex, actor, now);
    task.nextTaskId = next.id; task.handoffReason = note;
    emit(data, task, actor, 'Sonraki sorumluya devretti', now, `${person(data, next.assignee).name} · ${next.key}`);
  }
  return { task, next };
}

export function defaultFlowOwners(data, planId, reviewer) {
  return FLOW_PLANS[planId].steps.map(([, unit]) => data.members.find((p) => writable(p) && p.id !== reviewer && teams(p).includes(unit))?.id || '');
}

// HR changes never silently drop work. Reassignment is explicit and audited.
export function reassignFlowPerson(data, from, to, actor, now = Date.now()) {
  if (!manager(context(data, actor))) fail('Çalışan devri için yönetici yetkisi gerekli.');
  if (from === to || !person(data, from) || !writable(person(data, to))) fail('Farklı ve aktif bir vekil seçin.');
  const affected = data.tasks.filter((t) => isFlowTask(t) && t.status !== 'done' && (
    t.assignee === from || t.reviewerId === from || t.workflowMeta.run.owners.includes(from) || t.workflowMeta.run.reviewer === from));
  for (const t of affected) {
    const run = t.workflowMeta.run;
    const nextOwners = run.owners.map((id) => id === from ? to : id);
    const reviewer = run.reviewer === from ? to : run.reviewer;
    if (nextOwners.includes(reviewer)) fail('Vekil aynı akışta hem sorumlu hem onaylayıcı olamaz.');
  }
  for (const t of affected) {
    const run = t.workflowMeta.run;
    if(t.assignee===from&&t.lifecycle)reassignLifecycle(data,t.id,to,'İK sorumluluk devri',actor,now);
    run.owners = run.owners.map((id) => id === from ? to : id);
    if (run.reviewer === from) run.reviewer = to;
    if (t.assignee === from) t.assignee = to;
    if (t.reviewerId === from) t.reviewerId = to;
    t.nextAssigneeId = run.owners[t.workflowMeta.step + 1] || null;
    const project = data.projects.find((p) => p.id === t.project);
    if (!project.members.includes(to)) project.members.push(to);
    t.workflowMeta.blocked = ''; t.workflowMeta.version++;
    emit(data, t, actor, 'İK sorumluluk devrini kaydetti', now, `${person(data, from).name} → ${person(data, to).name}`);
  }
  return affected.length;
}

export function reconcileFlowPeople(data) {
  const issues = [];
  for (const task of data.tasks.filter((t) => isFlowTask(t) && t.status !== 'done')) {
    const ids = [task.assignee, task.reviewerId, ...task.workflowMeta.run.owners.slice(task.workflowMeta.step)];
    const missing = [...new Set(ids.filter((id) => !writable(person(data, id))))];
    task.workflowMeta.blocked = missing.length ? 'Aktif sorumlu veya onaylayıcı bulunamadı. İK devri gerekli.' : '';
    if (missing.length) issues.push({ taskId: task.id, people: missing });
  }
  return issues;
}
