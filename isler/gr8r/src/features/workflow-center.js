import { A, IN } from '../actions/actions.js';
import { D, S, canManageDemo, save } from '../core/store.js';
import { esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { render, go } from '../shell/render.js';
import { toast } from '../ui/toast.js';
import { isHostedDemo } from '../data/member-demo.js';
import { demoIdentity } from '../data/demo-directory.mjs';
import { AGENT_CATALOG, agentById, enrichTask } from './agent-registry.js';
import { FLOW_PLANS, FLOW_LABELS, startFlow, advanceFlow, defaultFlowOwners, flowVisible, flowActions, isFlowTask, reassignFlowPerson, reconcileFlowPeople } from './workflow-engine.mjs';
import './workflow-center.css';

const person = (id) => D().members.find((p) => p.id === id);
const name = (id) => person(id)?.name || 'Sorumlu gerekli';
const active = () => D().members.filter((p) => p.status === 'active' && p.role !== 'Guest');
const label = (t) => t.lifecycle?.stage==='correction'?'correction': t.workflowMeta.blocked ? 'blocked' : t.workflowMeta.error ? 'error' : t.status;
const stamp = (time) => new Intl.DateTimeFormat('tr-TR', { timeZone:'Europe/Istanbul',dateStyle: 'short', timeStyle: 'short' }).format(time);
const button = (action, text, attrs = '', cls = 'btn-secondary') => `<button type="button" class="btn ${cls}" data-a="${action}" ${attrs}>${text}</button>`;
const sourceRoutes = { legal:'franchise', franchise: 'franchise', hr: 'hr', finance: 'finance', sales: 'saha-satis', complaints: 'complaints', marketing: 'marketing' };
const unitName = (id) => D().teams.find((t) => t.id === id)?.name || 'Birim belirtilmedi';
const options = (selected, exclude) => active().filter((p) => p.id !== exclude).map((p) => `<option value="${esc(p.id)}" ${selected === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
const visible = () => D().tasks.filter((t) => flowVisible(D(), t, D().me));
function commit(operation) {
  const before = globalThis.structuredClone(D());
  try {
    const result = operation();
    if (!save()) throw new Error('Kalıcı kayıt tamamlanamadı. İşlem geri alındı.');
    return result;
  } catch (e) { S.data = before; throw e; }
}

export function ensureWorkflowDemo(data) {
  if (!isHostedDemo || !data.demoSnapshot) return;
  for (const [id, unit, unitName] of [
    ['demo-sales', 'sales', 'Satış'], ['demo-marketing', 'marketing', 'Pazarlama'],
  ]) {
    const employee = demoIdentity(id);
    if (!data.teams.some((t) => t.id === unit)) data.teams.push({ id: unit, name: unitName, kind: 'department', icon: 'briefcase', c: '#407c71', desc: unitName });
    if (!data.members.some((p) => p.id === id)) data.members.push({ id, name: employee.name, team: unit, demoTeams: [unit], branchId: 'hq', managerId: 'demo-coord',
      role: 'Member', title: employee.title, status: 'active', email: '', c: '#4e68b6', tz: 'Europe/Istanbul' });
    if (!data.demoSnapshot.departmentTaskProjects && !data.projects.some(p => !p.archived && (!p.private || p.members.includes(id))) && !data.projects.some(p => p.id === 'ornek-' + unit)) {
      const project = { id:'ornek-' + unit, key:unit === 'sales' ? 'SAT' : 'PAZ', name:unitName + ' · Demo', team:unit, lead:id,
        members:[id], desc:'Birim görevlerini oluşturmak ve takip etmek için örnek proje.', sample:true, icon:'folder-kanban', color:'teal', status:'active', access:'private', private:true, milestones:[], last:Date.now() };
      data.projects.push(project); data.projOrder.push(project.id);
    }
  }
  data.demoSnapshot.departmentTaskProjects = 1;
  data.tasks = data.tasks.map(enrichTask);
  reconcileFlowPeople(data);
}

function newForm() {
  const planId = S.ui.flowPlan || 'franchise', plan = FLOW_PLANS[planId];
  const reviewer = active().find((p) => p.role === 'Owner')?.id || '';
  const owners = defaultFlowOwners(D(), planId, reviewer);
  return `<form class="wf-card wf-create" data-submit="flowStart"><h2>Yeni modül iş akışı</h2>
    <p>Her adım kabul, teslim ve bağımsız onaydan geçer. Onaydan sonra sıradaki görev açılır.</p>
    <label>Akış şablonu<select class="input" name="plan" data-in="flowPlan">${Object.entries(FLOW_PLANS).map(([id, p]) => `<option value="${id}" ${id === planId ? 'selected' : ''}>${p.name}</option>`).join('')}</select></label>
    <div class="wf-fields"><label>Kaynak kayıt numarası<input class="input" name="sourceRef" maxlength="120" required placeholder="Örn. FRA-2026-001"></label>
    <label>Görev kaynağı<select class="input" name="origin"><option value="module">ERP modülü</option><option value="human">Çalışan talimatı</option><option value="agent">Ajan bildirimi</option></select></label></div>
    <label>Talimat ve tamamlanma koşulu<textarea class="textarea" name="summary" rows="3" required maxlength="2000" placeholder="Beklenen sonucu ve teslim kanıtını yazın"></textarea></label>
    <ol class="wf-steps">${plan.steps.map(([title, unit, agent, mode], i) => `<li><div><b>${esc(title)}</b><small>${esc(D().teams.find((t) => t.id === unit)?.name || unit)} · ${agent} · ${mode === 'agent' ? 'Ajan + insan sorumlu' : 'Çalışan'}</small></div><label>Adım ${i + 1} sorumlusu<select class="input" name="owner" required><option value="">Çalışan seçin</option>${options(owners[i], reviewer)}</select></label></li>`).join('')}</ol>
    <div class="wf-fields"><label>Bağımsız onaylayıcı<select class="input" name="reviewer" required><option value="">Çalışan seçin</option>${options(reviewer)}</select></label>
    <label>Gözlemciler<select class="input" name="observers" multiple aria-label="Akış gözlemcileri">${options('')}</select><small>Çoklu seçim yapabilirsiniz.</small></label></div>
    <div class="wf-actions">${button('flowCancel', 'Vazgeç')}<button class="btn btn-primary" type="submit">Akışı başlat</button></div>
    <p class="wf-error" role="alert" hidden></p></form>`;
}

export function workflowTaskPanel(task, compact = false) {
  if (!isFlowTask(task) || !flowVisible(D(), task, D().me)) return '';
  const meta = task.workflowMeta, run = meta.run, plan = FLOW_PLANS[run.plan], actions = flowActions(D(), task, D().me);
  const taskList = D().tasks.filter((t) => isFlowTask(t) && t.workflowMeta.run.id === run.id);
  const actionLabels = { accept: 'Görevi kabul et', submit: 'Teslimi onaya gönder', agentResult: 'Demo ajan sonucunu gönder', agentError: 'Ajan hatası kaydet', retry: 'Yeniden dene', approve: 'Onayla ve ilerlet', return: 'Revizyon iste' };
  return `<section class="wf-card wf-detail" data-flow-task="${esc(task.id)}" data-version="${meta.version}">
    <div class="wf-detail-head"><div><small>${esc(plan.name)} · ${meta.step + 1}/${plan.steps.length}</small><h2>${esc(task.title)}</h2></div><span class="wf-state wf-${label(task)}">${FLOW_LABELS[label(task)]}</span></div>
    <dl class="wf-kv"><div><dt>Kaynak kayıt</dt><dd>${esc(run.sourceRef)}</dd></div><div><dt>İnsan sorumlusu</dt><dd>${esc(name(task.assignee))}</dd></div>
    <div><dt>Ajan</dt><dd>${esc(task.agentId)} · ${esc(agentById(task.agentId)?.name || '')}</dd></div><div><dt>Onaylayıcı</dt><dd>${esc(name(task.reviewerId))}</dd></div>
    <div><dt>Kaynak birim → hedef birim</dt><dd>${esc(unitName(task.sourceUnitId))} → ${esc(unitName(task.targetUnitId))}</dd></div>
    <div><dt>Sonraki sorumlu</dt><dd>${task.nextAssigneeId ? esc(name(task.nextAssigneeId)) : 'Son adım'}</dd></div>
    <div><dt>Gözlemciler</dt><dd>${(task.observers || []).map((id) => esc(name(id))).join(', ') || 'Eklenmedi'}</dd></div>
    <div><dt>Kaynak türü</dt><dd>${{ agent: 'Ajan bildirimi', human: 'Çalışan', module: 'ERP modülü', workflow: 'Önceki akış adımı' }[task.sourceType]}</dd></div></dl>
    <p class="wf-text">${esc(task.desc)}</p>
    ${meta.result ? `<div class="wf-result"><b>Teslim sonucu</b><p class="wf-text">${esc(meta.result)}</p></div>` : ''}
    ${meta.returnReason ? `<p class="wf-error">Revizyon: ${esc(meta.returnReason)}</p>` : ''}
    ${meta.error || meta.blocked ? `<p class="wf-error" role="alert">${esc(meta.error || meta.blocked)}</p>` : ''}
    ${actions.some((a) => !['accept', 'retry'].includes(a)) ? `<label>Sonuç / kanıt / gerekçe<textarea class="textarea" data-flow-note rows="3" maxlength="4000" aria-label="Sonuç veya gerekçe" placeholder="Tamamlanan işlemi, kanıtı veya revizyon gerekçesini yazın"></textarea></label>` : ''}
    <div class="wf-actions">${actions.map((a) => button('flowAdvance', actionLabels[a], `data-action="${a}"`, ['agentError', 'return'].includes(a) ? 'btn-secondary' : 'btn-primary')).join('')}
    ${compact ? button('flowSelect', 'Akış merkezinde aç', `data-id="${esc(task.id)}"`) : button('openTask', 'Görev kartını aç', `data-id="${esc(task.id)}"`)}</div>
    ${compact ? '' : `<ol class="wf-timeline">${plan.steps.map(([title], i) => {
      const t = taskList.find((t) => t.workflowMeta.step === i);
      return `<li class="${t?.status === 'done' ? 'complete' : ''}"><b>${i + 1}</b><span>${esc(title)}<small>${t ? esc(name(t.assignee)) + ' · ' + FLOW_LABELS[label(t)] : 'Önceki adımın onayını bekliyor'}</small></span>${t && flowVisible(D(), t, D().me) ? button('flowSelect', 'Aç', `data-id="${esc(t.id)}"`, 'btn-ghost btn-sm') : ''}</li>`;
    }).join('')}</ol>`}
    <details><summary>İşlem geçmişi · ${task.workflowHistory?.length || 0}</summary><ol class="wf-history">${(task.workflowHistory || []).map((h) => `<li><time>${stamp(h.at)}</time><span><b>${esc(name(h.by))}</b> · ${esc(h.verb)}<small>${esc(h.extra)}</small></span></li>`).join('')}</ol></details>
    <p class="wf-error" data-flow-error role="alert" hidden></p></section>`;
}

function hrPanel(tasks) {
  if (!canManageDemo()) return '';
  const issues = tasks.filter((t) => t.status !== 'done' && t.workflowMeta.blocked);
  const owners = [...new Set(tasks.filter((t) => t.status !== 'done').flatMap((t) => [t.assignee, t.reviewerId, ...t.workflowMeta.run.owners]))];
  return `<details class="wf-card"><summary>İK sorumluluk ve vekâlet kontrolü · ${issues.length} engelli görev</summary>
    <p>Pasif veya departmanı değişen çalışanın açık adımlarını ve gelecekteki atamalarını aynı işlemde devredin. Onaylayan ve hazırlayan ayrımı korunur.</p>
    ${owners.length ? `<form class="wf-fields" data-submit="flowReassign"><label>Mevcut sorumlu<select class="input" name="from">${owners.map((id) => `<option value="${esc(id)}">${esc(name(id))} · ${person(id)?.status === 'active' ? 'Aktif' : 'Pasif'}</option>`).join('')}</select></label>
    <label>Yeni sorumlu / vekil<select class="input" name="to" required><option value="">Çalışan seçin</option>${options('')}</select></label><button class="btn btn-secondary" type="submit">Açık sorumlulukları devret</button><p role="alert" class="wf-error" hidden></p></form>` : '<p>Devredilecek açık akış yok.</p>'}</details>`;
}

function liveConnection() {
  const state = S.ui.flowConnection;
  if (!state || state.actor !== D().me) return '<p>Bağlantı durumunu sonuca göre doğrulayın.</p>';
  return `<ul>${state.services.map((service) => `<li>${esc(service.name)} · ${service.ok ? 'Bağlantı doğrulandı' : esc(service.error)}</li>`).join('')}</ul>`;
}

function liveInbox() {
  const state = S.ui.flowLive?.actor === D().me ? S.ui.flowLive : null;
  const statusNames = { pending: 'Kabul bekliyor', accepted: 'Devam ediyor', submitted: 'Teslim onayda', returned: 'Revizyon', closed: 'Kapandı', declined: 'Reddedildi', cancelled: 'İptal edildi' };
  if (!state && !S.ui.flowLiveBusy) queueMicrotask(() => A.flowRefreshLive?.());
  const rows = state?.tasks || [], queue = state?.queue || [];
  return `<section class="wf-card"><div class="wf-detail-head"><h2>Canlı görev kutusu</h2>${button('flowRefreshLive', S.ui.flowLiveBusy ? 'Yükleniyor…' : 'Yenile')}</div>
    <p>Yetkili olduğunuz birimlerin kayıtları sunucudan alınır. Liste son güncellenen ${rows.length} kaydı gösterir.</p>
    <label>Görev yönü<select class="input" data-in="flowLiveDirection" aria-label="Canlı görev yönü">${Object.entries({ all: 'Tüm yönler', incoming: 'Ekibime gelen', outgoing: 'Ekibimden giden' }).map(([id, text]) => `<option value="${id}" ${id === (S.ui.flowLiveDirection || 'all') ? 'selected' : ''}>${text}</option>`).join('')}</select></label>
    ${state?.errors.map((e) => `<p class="wf-error" role="alert">${esc(e)}</p>`).join('') || ''}
    ${!state ? '<p>Görevler yükleniyor…</p>' : rows.length ? `<div class="wf-live-rows">${rows.map((row) => `<button class="wf-row" data-a="flowOpenLiveTask" data-id="${esc(row.id)}"><span><b>${esc(row.title)}</b><small>${esc(row.source_name)} → ${esc(row.target_name)}</small><small>${row.due_on ? 'Son tarih: ' + esc(row.due_on) : 'Son tarih belirtilmedi'}${row.overdue ? ' · Gecikti' : ''}</small></span><span class="wf-state">${esc(statusNames[row.status] || 'Durum doğrulanamadı')}</span></button>`).join('')}</div>` : '<p>Bu kapsamda birim görevi yok.</p>'}
    ${rows.length >= 30 ? button('orgRouting', 'Tüm kayıtları ve sonraki sayfayı aç') : ''}
    <h2 style="margin-top:24px">Ajanlardan koordinatöre gelen kayıtlar</h2>
    ${queue.map((row) => `<button class="wf-row" data-a="flowOpenLiveIntake" data-id="${esc(row.id)}"><span><b>${esc(row.source_ref || row.id)}</b><small>${esc(row.owner_name || 'Koordinatör yönlendirmesi bekliyor')}${row.source_resolved ? ' · Kaynak kayıt sonuçlandı' : ''}</small></span><span class="wf-state">${esc(({ direct: 'Yönlendirme bekliyor', ack: 'Kabul bekliyor', progress: 'Devam ediyor', correction: 'Revizyon', review: 'Onay bekliyor', reroute: 'Yeniden yönlendirme', unassigned: 'Sorumlu gerekli' })[row.stage] || 'İnceleme gerekli')}</span></button>`).join('') || '<p>Yetkiniz kapsamında bekleyen ajan kaydı yok.</p>'}
    <small>Son kontrol: ${state ? stamp(state.at) : 'Henüz doğrulanmadı'}</small></section>`;
}

export function pageAgentCenter() {
  const tasks = visible(), tab = S.ui.flowTab || 'all', q = (S.ui.flowQ || '').toLocaleLowerCase('tr-TR');
  const open = tasks.filter((t) => t.status !== 'done');
  const filter = { all: () => true, outgoing: (t) => t.workflowMeta.execution === 'agent' && t.status !== 'done', incoming: (t) => t.sourceType === 'agent' && t.status !== 'done', review: (t) => t.status === 'review', error: (t) => !!(t.workflowMeta.error || t.workflowMeta.blocked), done: (t) => t.status === 'done' };
  const rows = tasks.filter((t) => (filter[tab] || filter.all)(t) && `${t.title} ${t.key} ${t.workflowMeta.run.sourceRef} ${name(t.assignee)} ${t.agentId}`.toLocaleLowerCase('tr-TR').includes(q)).sort((a, b) => b.updated - a.updated);
  const selected = tasks.find((t) => t.id === S.ui.flowSelected);
  const live = S.ui.flowLive?.actor === D().me ? S.ui.flowLive : null;
  const liveRows = live?.tasks || [];
  const metrics = isHostedDemo ? [['Açık görev', open.length], ['Ajana verilen', open.filter(filter.outgoing).length], ['Ajandan gelen', open.filter(filter.incoming).length], ['Onay bekleyen', tasks.filter(filter.review).length], ['Hata / atama engeli', tasks.filter(filter.error).length], ['Tamamlanan', tasks.filter(filter.done).length]] :
    [['Birim kayıtları', live?.tasksOk ? liveRows.length : '—'], ['Ajan kuyruğu', live?.queueOk ? live.queue.length : '—'], ['Kabul bekleyen', live?.tasksOk ? liveRows.filter((t) => t.status === 'pending').length : '—'], ['Onay bekleyen', live?.tasksOk ? liveRows.filter((t) => t.status === 'submitted').length : '—'], ['Geciken', live?.tasksOk ? liveRows.filter((t) => t.overdue).length : '—'], ['Kapalı kayıt', live?.tasksOk ? liveRows.filter((t) => t.status === 'closed').length : '—']];
  return `<div class="page wide wf-center" translate="no"><header class="ph th-head"><div class="th-top"><h1>Ajan ve iş akışı merkezi</h1><span class="sp"></span>
    ${isHostedDemo && canManageDemo() ? button('flowNew', ic('plus', 15) + ' Yeni iş akışı', '', 'btn-primary') : ''}
    ${button('go', 'Organizasyon', 'data-r="organization"')}${button('go', 'Görevler', 'data-r="tasks"')}</div></header>
    <p class="wf-mode">${isHostedDemo ? 'Demo çalışma alanı · Ajan sonuçları simüle edilir; tüm görev ve onaylar bu tarayıcıda saklanır.' : 'ERP çalışma alanı · Canlı birim, ajan kuyruğu ve teslim kayıtları yetkili sunucu servisinden okunur.'}</p>
    ${!isHostedDemo ? `<section class="wf-card"><h2>Canlı koordinatör bağlantısı</h2><p>Ajanlardan gelen kayıtları ve ekibinize yönlendirilen görevleri mevcut ERP servisi üzerinden takip edin.</p><div class="wf-actions">${button('agentIntake', 'Canlı ajan kuyruğunu aç', '', 'btn-primary')}${button('orgRouting', 'Birimler arası görevleri aç')}${button('flowCheckConnection', S.ui.flowConnectionBusy ? 'Bağlantı kontrol ediliyor…' : 'Bağlantıyı doğrula')}<a class="btn btn-secondary" href="../../ajan-ofisi/">Ajan Ofisi</a></div>${liveConnection()}</section>` : ''}
    <div class="wf-metrics">${metrics.map(([n, v]) => `<div><span>${n}</span><strong>${v}</strong></div>`).join('')}</div>
    ${S.ui.flowCreate && isHostedDemo && canManageDemo() ? newForm() : ''}
    ${isHostedDemo ? `<div class="wf-tools"><label class="grow">Görev, kişi, kaynak veya ajan ara<input class="input" id="wf-search" data-in="flowSearch" value="${esc(S.ui.flowQ || '')}" type="search" aria-label="İş akışı ara"></label><label>Görev kutusu<select class="input" data-in="flowTab" aria-label="Görev kutusu">${Object.entries({ all: 'Tüm işler', outgoing: 'Ajana verilenler', incoming: 'Ajandan gelenler', review: 'Onay bekleyenler', error: 'Hata ve atama engelleri', done: 'Tamamlananlar' }).map(([id, text]) => `<option value="${id}" ${tab === id ? 'selected' : ''}>${text}</option>`).join('')}</select></label></div>
    <div class="wf-layout"><section class="wf-card wf-list" aria-label="İş akışı görevleri">${rows.length ? rows.map((t) => `<button class="wf-row ${selected?.id === t.id ? 'selected' : ''}" data-a="flowSelect" data-id="${esc(t.id)}"><span><small>${esc(t.key)} · ${esc(t.workflowMeta.run.sourceRef)} · ${esc(t.agentId)}</small><b>${esc(t.title)}</b><small>${esc(name(t.assignee))} → ${esc(name(t.reviewerId))}</small></span><span class="wf-state wf-${label(t)}">${FLOW_LABELS[label(t)]}</span></button>`).join('') : '<div class="wf-empty"><h2>Bu kutuda görev yok</h2><p>Yöneticiniz bir modül iş akışı başlattığında size atanan işler burada ve Görevlerim’de görünür.</p></div>'}</section>
    <div>${selected ? workflowTaskPanel(selected) : '<section class="wf-card wf-empty"><h2>Bir görev seçin</h2><p>Kaynağı, ajan sonucunu, insan sorumlusunu, onayları ve sonraki adımı birlikte izleyin.</p></section>'}</div></div>${hrPanel(tasks)}
    ${canManageDemo() ? `<section class="wf-card"><h2>Birim iş yükü</h2><div class="wf-unit-grid">${D().teams.map((unit) => { const ts = open.filter((t) => t.targetUnitId === unit.id); return ts.length ? `<div><b>${esc(unit.name)}</b><span>${ts.length} açık · ${ts.filter((t) => t.status === 'review').length} onay · ${ts.filter((t) => t.due < new Date().toISOString().slice(0, 10)).length} geciken</span></div>` : ''; }).join('') || '<p>Aktif birim akışı yok.</p>'}</div></section>` : ''}` : ''}
    <details class="wf-card"><summary>Ajan Ofisi kataloğu · ${AGENT_CATALOG.length} ajan</summary><div class="wf-catalog">${AGENT_CATALOG.map((a) => `<article><small>${esc(a.id)} · ${esc(a.department)}</small><h3>${esc(a.name)}</h3><p>${esc(a.scope)}</p><span>${a.active ? 'Katalogda aktif' : 'Katalogda planlı'} · ${esc(a.ownerRole)}</span></article>`).join('')}</div><a class="btn btn-secondary" href="../../ajan-ofisi/">Ajan Ofisi’ni aç</a></details>
    ${!isHostedDemo ? liveInbox() : ''}
    <nav class="wf-modules" aria-label="ERP modül bağlantıları">${Object.entries(FLOW_PLANS).map(([id, p]) => `<a href="../../#${sourceRoutes[id]}">${esc(p.name)}</a>`).join('')}</nav></div>`;
}

export function registerWorkflowCenter() {
  if (isHostedDemo) ensureWorkflowDemo(D());
  A.flowNew = () => { S.ui.flowCreate = true; render(); };
  A.flowCancel = () => { S.ui.flowCreate = false; render(); };
  A.flowSelect = (el) => { S.ui.flowSelected = el.dataset.id; S.ui.drawer = null; go('agent-center'); };
  IN.flowPlan = (el) => { S.ui.flowPlan = el.value; render(); };
  IN.flowTab = (el) => { S.ui.flowTab = el.value; render(); };
  IN.flowSearch = (el) => { S.ui.flowQ = el.value; render(); };
  IN.flowLiveDirection = (el) => { S.ui.flowLiveDirection = el.value; void A.flowRefreshLive(); };
  A.flowRefreshLive = async () => {
    if (isHostedDemo || S.ui.flowLiveBusy) return;
    const actor = D().me;
    S.ui.flowLiveBusy = true;
    try {
      const { orgTaskAction, agentIntakeAction } = await import('../erp-bridge.js');
      const result = await Promise.allSettled([orgTaskAction('list', { direction: S.ui.flowLiveDirection || 'all' }), agentIntakeAction('list')]);
      if (D().me !== actor) return;
      S.ui.flowLive = { actor, at: Date.now(), tasksOk: result[0].status === 'fulfilled', queueOk: result[1].status === 'fulfilled', tasks: result[0].status === 'fulfilled' ? result[0].value : [], queue: result[1].status === 'fulfilled' ? result[1].value : [],
        errors: result.filter((r) => r.status === 'rejected').map((r) => r.reason.message) };
    } finally { S.ui.flowLiveBusy = false; if (D().me === actor) render(); }
  };
  A.flowOpenLiveTask = async (el) => {
    if (isHostedDemo || !S.ui.flowLive?.tasks.some((t) => t.id === el.dataset.id)) return;
    try {
      await (await import('./org-routing.js')).openOrgRouting(el.dataset.id);
      document.getElementById('org-routing')?.addEventListener('close', () => { void A.flowRefreshLive(); }, { once: true });
    }
    catch (e) { toast(e.message, { kind: 'err' }); }
  };
  A.flowOpenLiveIntake = (el) => {
    if (!isHostedDemo && S.ui.flowLive?.queue.some((t) => t.id === el.dataset.id)) void A.agentIntake(el.dataset.id);
  };
  A.flowCheckConnection = async () => {
    if (isHostedDemo || S.ui.flowConnectionBusy) return;
    const actor = D().me;
    S.ui.flowConnectionBusy = true;
    try {
      const { agentIntakeAction, orgTaskAction } = await import('../erp-bridge.js');
      const result = await Promise.allSettled([orgTaskAction('directory'), agentIntakeAction('directory')]);
      if (D().me !== actor) return;
      S.ui.flowConnection = { actor, services: result.map((r, i) => ({ name: i ? 'Ajan ve koordinatör servisi' : 'Birim görev servisi',
        ok: r.status === 'fulfilled', error: r.status === 'rejected' ? r.reason.message : '' })) };
    } finally { S.ui.flowConnectionBusy = false; if (D().me === actor) render(); }
  };
  const error = (root, e) => { const alert = root.querySelector('[role="alert"]'); if (alert) { alert.textContent = e.message; alert.hidden = false; } else toast(e.message, { kind: 'err' }); };
  A.flowStart = (form) => {
    if (!isHostedDemo) return;
    try {
      const f = new FormData(form);
      const result = commit(() => startFlow(D(), { plan: f.get('plan'), sourceRef: f.get('sourceRef'), summary: f.get('summary'), origin: f.get('origin'), owners: f.getAll('owner'), reviewer: f.get('reviewer'), observers: f.getAll('observers') }, D().me));
      S.ui.flowSelected = result.task.id; S.ui.flowCreate = false; render();
      toast(result.duplicate ? 'Bu kaynak için mevcut akış açıldı.' : 'İlk görev oluşturuldu ve sorumluya bildirildi.');
    } catch (e) { error(form, e); }
  };
  A.flowAdvance = (el) => {
    if(S.ui.offline||!navigator.onLine){toast("Bağlantı kapalıyken akış ilerletilmez.",{kind:"err"});return;}
    if (!isHostedDemo) return;
    const root = el.closest('[data-flow-task]');
    try {
      const result = commit(() => advanceFlow(D(), root.dataset.flowTask, el.dataset.action, { note: root.querySelector('[data-flow-note]')?.value || '', version: Number(root.dataset.version) }, D().me));
      S.ui.flowSelected = result.next?.id || result.task.id; render();
      toast(result.next ? `Sıradaki görev ${name(result.next.assignee)} üzerine açıldı.` : 'İşlem kaydedildi.');
    } catch (e) { error(root, e); }
  };
  A.flowReassign = (form) => {
    if (!isHostedDemo) return;
    try { const f = new FormData(form); const count = commit(() => reassignFlowPerson(D(), f.get('from'), f.get('to'), D().me)); render(); toast(`${count} açık akışın sorumluluğu devredildi.`); }
    catch (e) { error(form, e); }
  };
}
