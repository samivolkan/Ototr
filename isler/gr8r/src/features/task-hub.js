import { ic } from '../core/icons.js';
import { esc, uid } from '../core/utils.js';
import { D, S, allTasks, canSee, commentsOf, isOver, me, pColor, proj, save, visibleProjects } from '../core/store.js';
import { A } from '../actions/actions.js';
import { render } from '../shell/render.js';
import { openPop } from '../overlays/popovers.js';
import { applyView, filterChips, viewOf } from '../shell/view-engine.js';
import { canOperate } from './ops-desk.js';
import { efficiencyButton, openEfficiency } from './task-efficiency.js';
import { roleOptions, stateOptions, foldedText, matchRole, matchState } from './task-scope.js';
import { isHostedDemo } from '../data/member-demo.js';
import { agentTaskSummary } from './agent-registry.js';
import { currentOperations,operationTasks } from './operations-state.js';
import './task-hub.css';

const keys = ['tasks', 'mytasks'];
const projects = () => visibleProjects().filter(canSee);
const defaultRole = (key) => (key === 'mytasks' ? 'assignee' : 'all');
const titles = { role: 'Görevdeki rolüm', status: 'Durum ve görünüm', project: 'Projeye göre filtrele', create: 'Oluştur' };
const modes = [
  ['table', 'Tablo', 'table-2'],
  ['list', 'Liste', 'list'],
  ['due', 'Son tarih', 'calendar-days'],
  ['board', 'Planlayıcı', 'square-kanban'],
  ['calendar', 'Takvim', 'calendar'],
  ['gantt', 'Gantt', 'chart-gantt'],
];
const fresh = (key) => ({ actor: D().me, role: defaultRole(key), status: 'all', project: '' });
const possible = (opts, id) => opts.some((x) => x[0] === id);
let linked = false;
export function hubView(key) {
  const v = viewOf(key);
  if (!v.hub || v.hub.actor !== D().me) {
    if (v.hub) {
      v.q = '';
      v.filters = [];
    }
    v.hub = fresh(key);
    if (!v.mode) v.group = 'none';
  }
  if (!possible(modes, v.mode)) v.mode = key === 'mytasks' ? 'due' : 'table';
  if (!linked && isHostedDemo && location.hash === '#' + key) {
    const params = new URLSearchParams(location.search);
    if (params.get('gorunum') === 'tablo') v.mode = 'table';
    if (params.get('durum') === 'acik') v.hub.status = 'open';
    linked = true;
  }
  if (v.hub.project && !projects().some((p) => p.id === v.hub.project)) v.hub.project = '';
  if (key==='tasks' && S.ui.operatingFilter) {
    v.hub={...fresh(key),status:{assigned:'todo',review:'review',late:'late',open:'open'}[S.ui.operatingFilter]||'all'};
    v.filters=[];v.q='';delete S.ui.operatingFilter;
  }
  return v;
}
function dataset(v) {
  const source=operationTasks();
  const all = applyView(source, v, true);
  const role = all.filter((t) => matchRole(t, v.hub.role));
  const base = role.filter((t) => !v.hub.project || t.project === v.hub.project);
  return { all, role, base };
}
const allowedCreate = () => !!me() && me().role !== 'Guest';
function createMenu(v) {
  return `<div class="mh">Yeni kayıt</div>
 <button class="mi" data-a="newTask" data-project="${esc(v.hub.project)}">${ic('plus', 16)}Görev</button>
 <button class="mi" data-a="openTaskCommand">${ic('sparkles', 16)}Komutla görev oluştur</button>
 <button class="mi" data-a="hubTemplate">${ic('list-checks', 16)}Şube kontrol listesi</button>
 ${canOperate() ? `<button class="mi" data-a="hubDispatch">${ic('send', 16)}Şubelere toplu görev</button>` : ''}
 <div class="msep"></div><button class="mi" data-a="newProject">${ic('folder-plus', 16)}Proje</button>`;
}
export function hubMenuHtml(p) {
  if (!keys.includes(p.key) || !Object.hasOwn(titles, p.field)) return '';
  const v = hubView(p.key),
    field = p.field;
  if (field === 'create') return allowedCreate() ? createMenu(v) : '';
  const { all, role, base } = dataset(v);
  let opts;
  if (field === 'role') {
    const pool = all.filter((t) => (!v.hub.project || t.project === v.hub.project) && matchState(t, v.hub.status));
    opts = roleOptions.map(([id, name, icon]) => [id, name, ic(icon, 16), pool.filter((t) => matchRole(t, id)).length]);
  } else if (field === 'status') {
    opts = stateOptions.map(([id, name, icon]) => [id, name, ic(icon, 16), base.filter((t) => matchState(t, id)).length]);
  } else {
    const pool = role.filter((t) => matchState(t, v.hub.status));
    const counts = new Map();
    for (const t of pool) counts.set(t.project, (counts.get(t.project) || 0) + 1);
    opts = [
      ['', 'Tüm projeler', ic('folders', 16), pool.length],
      ...projects().map((q) => [q.id, q.name, `<i class="pdot" style="--c:${pColor(q)}"></i>`, counts.get(q.id) || 0]),
    ];
    opts = opts.filter((x) => !p.q || foldedText(x[1]).includes(foldedText(p.q)));
  }
  return `<div class="mh">${titles[field]}</div>
 ${field === 'project' ? `<div class="pin"><input data-pop-q id="pop-q" data-in="popQ" value="${esc(p.q)}" placeholder="Proje ara" aria-label="Proje ara"></div>` : ''}
 ${opts.map(([id, name, icon, n]) => `<button type="button" role="menuitemradio" aria-checked="${id === v.hub[field]}" data-a="hubPick" data-k="${field}" data-key="${p.key}" data-v="${esc(id)}" class="mi">${icon}<span class="trunc" translate="no">${esc(name)}</span><span class="r">${n}</span>${id === v.hub[field] ? ic('check', 15) : ''}</button>`).join('') || '<p class="mh">Proje bulunamadı</p>'}`;
}
function patch(key, changes) {
  if (!keys.includes(key) || S.ui.route !== key) return;
  const v = hubView(key);
  Object.assign(v.hub, changes);
  S.ui.sel.clear();
  S.ui.pop = null;
  save();
  render();
}
export function registerTaskHub() {
  A.hubDispatch = () => {
    S.ui.pop = null;
    render();
    if (canOperate()) A.branchDispatch();
  };
  A.hubMenu = (el) => openPop(el, { type: 'hub', field: el.dataset.k, key: el.dataset.key || S.ui.route });
  A.hubPick = (el) => {
    const { k, v, key } = el.dataset;
    if (
      (k === 'role' && possible(roleOptions, v)) ||
      (k === 'status' && possible(stateOptions, v)) ||
      (k === 'project' && (!v || projects().some((p) => p.id === v)))
    )
      patch(key, { [k]: v });
  };
  A.hubEfficiency = () => {
    const key = S.ui.route;
    if (!keys.includes(key)) return;
    const v = hubView(key),
      actor = D().me;
    openEfficiency(dataset(v).base, (choice) => {
      if (actor !== D().me || S.ui.route !== key) return;
      if (['gantt', 'calendar'].includes(v.mode)) v.mode = 'table';
      patch(key, choice);
    });
  };
  A.hubComments = (el) => {
    if (!allTasks().some((t) => t.id === el.dataset.id)) return;
    S.ui.drawerTab = 'comments';
    A.openTask(el);
    document.querySelector('.drawer [data-k="drawerTab"][data-v="comments"]')?.scrollIntoView({ block: 'start' });
  };
  A.hubTemplate = () => {
    if (!allowedCreate() || !keys.includes(S.ui.route)) return;
    const before = S.ui.form;
    const id = hubView(S.ui.route).hub.project;
    A.newTask({ dataset: { project: id } });
    if (!S.ui.form || S.ui.form === before || S.ui.modals.at(-1)?.type !== 'task') return;
    Object.assign(S.ui.form, {
      title: 'Şube açılış kontrolü',
      desc: 'Kontrol sırasında tespit edilen eksikleri ve sorumlu kişileri belirtin.',
      subtasks: [
        'Açılış ekibini doğrula',
        'Randevu listesini kontrol et',
        'Cihazların durumunu kaydet',
        'Bekleme alanını kontrol et',
        'Eksikleri bildir',
        'Sonucu yöneticine ilet',
      ].map((title) => ({ id: uid('s'), title, done: false })),
    });
    render();
    document.getElementById('f-title')?.select();
  };
}
export function hubHeader(key, v, ts) {
  const { role, status, project } = v.hub;
  const { base } = dataset(v);
  const roleName = roleOptions.find((r) => r[0] === role)?.[1];
  const stateName = stateOptions.find((r) => r[0] === status)?.[1];
  const projectName = proj(project)?.name;
  const late = base.filter(isOver).length;
  const chats = base.filter((t) => commentsOf(t.id).length).length;
  const agent = agentTaskSummary(base);
  const menu = (field, label, inside, cls = '') =>
    `<button type="button" class="th-menu ${cls}" data-a="hubMenu" data-pop="hub" data-k="${field}" data-id="${esc(v.hub[field] || '')}" data-key="${key}" aria-label="${esc(label)}" title="${esc(label)}" aria-haspopup="menu" aria-expanded="${S.ui.pop?.type === 'hub' && S.ui.pop?.field === field}">${inside}${ic('chevron-down', 14)}</button>`;
  const quick = (id, name, num, icon) =>
    `<button type="button" class="th-quick th-${id}" aria-label="${name} · ${num}" data-a="hubPick" data-key="${key}" data-k="status" data-v="${status === id ? 'all' : id}" aria-pressed="${status === id}">${ic(icon, 15)}${name}<b>${num}</b></button>`;
  const tool = (id, name, icon) =>
    `<button type="button" class="th-tool" data-a="pop" data-pop="${id}" data-key="${key}" title="${name}" aria-label="${name}">${ic(icon, 15)}<span>${name}</span>${id === 'filter' && v.filters.length ? `<b>${v.filters.length}</b>` : ''}</button>`;
  const context=currentOperations();
  return `<div class="ph th-head th-compact" translate="no"><div class="th-top">
  <h1>${key==='tasks'?'Görevler':'İşlerim'}</h1>
  ${allowedCreate()?`<div class="th-create"><button data-a="newTask" data-project="${esc(project)}">${ic('plus',18)}Yeni görev</button>${menu('create','Oluşturma seçenekleri','')}</div>`:''}
  <span class="th-result-count">${ts.length} iş</span>${efficiencyButton(base)}<span class="sp"></span>
  <div class="th-links"><button data-a="go" data-r="agent-center" title="Ajan ve iş akışları">${ic('workflow',16)}<span>Ajan işleri</span></button>${canOperate()?`<button data-a="opsOpen" title="Şube takibi">${ic('clipboard-check',16)}<span>Şube takibi</span></button>`:''}<button data-a="go" data-r="organization" title="Organizasyon">${ic('network',16)}<span>Organizasyon</span></button></div></div>
  <div class="th-filterbar" role="toolbar" aria-label="Görev filtreleri">
  <div class="th-search"><input type="search" id="vq-${key}" data-in="viewQ" data-key="${key}" placeholder="Görev, kişi, kaynak veya kod ara" value="${esc(v.q)}" aria-label="Görev, kişi, proje veya kod ara">${ic('search',16)}</div>
  ${menu('role',roleName,`<span>${roleName}</span>`,'th-role')}
  ${menu('status',stateName,`<span>${stateName}</span>`)}
  ${menu('project',projectName||'Projeye göre filtrele',`<span>${esc(projectName||'Tüm projeler')}</span>`,'th-project')}
  <select class="select th-scope-select" data-in="operatingScope" aria-label="Ortak görev kapsamı">${[['mine','Kendi işlerim'],['unit','Birim ve bana yönlendirilenler'],['authorized','Yetkili tüm işler']].map(([id,label])=>`<option value="${id}" ${context.scope===id?'selected':''}>${label}</option>`).join('')}</select>
  <select class="select th-period-select" data-in="operatingPeriod" aria-label="Ortak oluşturulma dönemi">${[['all','Tüm dönemler'],['today','Bugün'],['week','Bu hafta'],['month','Bu ay']].map(([id,label])=>`<option value="${id}" ${context.period===id?'selected':''}>${label}</option>`).join('')}</select>
  <select class="select th-view-select" data-in="operatingView" data-key="${key}" aria-label="Görev görünümü">${modes.map(([id,label])=>`<option value="${id}" ${v.mode===id?'selected':''}>${label}</option>`).join('')}</select>
  ${tool('filter','Diğer filtreler','list-filter')}
  <details class="th-options"><summary class="th-tool" aria-label="Görünüm seçenekleri">${ic('sliders-horizontal',16)}</summary><div>${!['gantt','calendar'].includes(v.mode)?tool('sort','Sırala','arrow-up-down'):''}${['table','list'].includes(v.mode)?tool('group','Grupla','rows-3'):''}${['table','due'].includes(v.mode)?tool('cols','Sütunlar','columns-3'):''}${quick('late','Geciken',late,'clock-alert')}${quick('comments','Görev sohbetleri',chats,'messages-square')}</div></details>
  </div><div class="th-scope-caption">Aynı kapsam ve oluşturulma dönemi ana sayfa ve organizasyon sayaçlarında kullanılır. Saat dilimi: Europe/Istanbul · ${agent.incoming} ajandan gelen · ${agent.review} onay</div>
  ${filterChips(key)}</div>`;
}
