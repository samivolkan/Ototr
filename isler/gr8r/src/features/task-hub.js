import { ic } from '../core/icons.js';
import { esc, uid } from '../core/utils.js';
import { D, S, allTasks, canSee, commentsOf, isOver, me, pColor, proj, save, visibleProjects } from '../core/store.js';
import { A, createTask } from '../actions/actions.js';
import { render } from '../shell/render.js';
import { openPop } from '../overlays/popovers.js';
import { applyView, filterChips, viewOf } from '../shell/view-engine.js';
import { canOperate } from './ops-desk.js';
import { toast } from '../ui/toast.js';
import { efficiencyButton, openEfficiency } from './task-efficiency.js';
import { roleOptions, stateOptions, foldedText, matchRole, matchState } from './task-scope.js';
import { isHostedDemo } from '../data/member-demo.js';
import { agentTaskSummary } from './agent-registry.js';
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
  return v;
}
function dataset(v) {
  const all = applyView(allTasks(), v, true);
  const role = all.filter((t) => matchRole(t, v.hub.role));
  const base = role.filter((t) => !v.hub.project || t.project === v.hub.project);
  return { all, role, base };
}
const allowedCreate = () => !!me() && me().role !== 'Guest';
const monthNames = { ocak: 0, şubat: 1, mart: 2, nisan: 3, mayıs: 4, haziran: 5, temmuz: 6, ağustos: 7, eylül: 8, ekim: 9, kasım: 10, aralık: 11 };
export function parseTaskCommand(text) {
  const lines = String(text || '').split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  const result = [];
  let due = null;
  for (const line of lines) {
    const date = line.match(/^(?:\*\*\s*)?(\d{1,2})\s+([A-Za-zÇçĞğİıÖöŞşÜü]+)(?:\s+\d{4})?/);
    if (date && monthNames[date[2].toLocaleLowerCase('tr-TR')] != null) {
      const y = new Date().getFullYear();
      due = new Date(y, monthNames[date[2].toLocaleLowerCase('tr-TR')], Number(date[1]));
      continue;
    }
    if (/^(?:\*\*\s*)?(?:Codex talimatı|Talimat|Sorumlu|Öncelik)\s*:/i.test(line)) continue;
    const title = line.replace(/^[-•*]\s*/, '').replace(/^\*\*|\*\*$/g, '').trim();
    if (title && due) result.push({ title, due: `${due.getFullYear()}-${String(due.getMonth() + 1).padStart(2, '0')}-${String(due.getDate()).padStart(2, '0')}` });
  }
  return result;
}
function createMenu(v) {
  return `<div class="mh">Yeni kayıt</div>
 <button class="mi" data-a="newTask" data-project="${esc(v.hub.project)}">${ic('plus', 16)}Görev</button>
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
  A.commandCreate = () => {
    if (!allowedCreate()) return;
    const input = document.querySelector('#task-command-input');
    const tasks = parseTaskCommand(input?.value || '');
    if (!tasks.length) return toast('Tarih başlıkları ve altlarında görev adları bulunan bir komut girin.', { kind: 'info' });
    const current = me();
    const assignee = D().members.find(m => /volkan korkmaz/i.test(m.name))?.id || current?.id;
    const project = hubView(S.ui.route).hub.project || projects()[0]?.id;
    tasks.forEach(item => createTask({ ...item, project, assignee, priority: 'high', desc: 'Komut alanından oluşturuldu.' }));
    save();
    if (input) input.value = '';
    render();
    toast(`${tasks.length} görev oluşturuldu. Sorumlu: ${D().members.find(m => m.id === assignee)?.name || 'Mevcut kullanıcı'}, öncelik: yüksek.`, { kind: 'ok' });
  };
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
  return `<div class="ph th-head" translate="no">
 <div class="task-command-bar"><div><strong>Komutla görev oluştur</strong><span>Tarih başlıklarını ve görevleri yazın; görevler ayrı ayrı oluşturulur.</span></div><textarea id="task-command-input" rows="2" placeholder="Örn: 18 Aralık\nFranchise sözleşmesini incele\nPazarlama yol haritasını hazırla"></textarea><button class="btn btn-primary" data-a="commandCreate">${ic('sparkles', 15)}Görevleri oluştur</button></div>
 <div class="th-top">
 <h1>${key === 'tasks' ? 'Görevler' : 'Görevlerim'}</h1>
 ${allowedCreate() ? `<div class="th-create"><button type="button" data-a="newTask" data-project="${esc(project)}">${ic('plus', 18)}Oluştur</button>${menu('create', 'Oluşturma seçenekleri', '')}</div>` : ''}
 <div class="th-query">
 ${menu('role', roleName, `<span>${roleName}</span><b aria-live="polite">${ts.length}</b>`, 'th-role')}
 <div class="th-search">
 <span class="th-state ${status === 'all' ? '' : 'active'}">${menu('status', stateName, stateName)}${status !== 'all' ? `<button data-a="hubPick" data-k="status" data-v="all" data-key="${key}" aria-label="Durum filtresini kaldır">${ic('x', 14)}</button>` : ''}</span>
 <input type="search" id="vq-${key}" data-in="viewQ" data-key="${key}" placeholder="Görev ara" value="${esc(v.q)}" aria-label="Görev, kişi, proje veya kod ara">${ic('search', 16)}
 </div>
 ${menu('project', projectName || 'Proje filtrele', `${ic('folder', 15)}<span class="trunc">${esc(projectName || 'Proje')}</span>`, 'th-project ' + (project ? 'active' : ''))}
 </div>
 ${efficiencyButton(base)}
 <div class="th-links">
 <button data-a="go" data-r="agent-center" title="Ajan ve iş akışları" aria-label="Ajan ve iş akışları">${ic('workflow', 16)}<span>Ajan işleri</span></button>
 ${canOperate() ? `<button data-a="opsOpen" title="Şube takibi" aria-label="Şube takibi">${ic('clipboard-check', 16)}<span>Şube takibi</span></button>` : ''}
 <button data-a="go" data-r="organization" title="Organizasyon" aria-label="Organizasyon">${ic('network', 16)}<span>Organizasyon</span></button>
 </div></div>
 <div class="th-bottom">
 <div class="th-views" aria-label="Görev görünümü" data-keep="hub-views-${key}">${modes.map(([id, name, ico]) => `<button data-a="setViewMode" data-key="${key}" data-v="${id}" aria-pressed="${v.mode === id}">${ic(ico, 14)}${name}</button>`).join('')}</div>
 <div class="th-shortcuts">${quick('late', 'Geciken', late, 'clock-alert')}${quick('comments', 'Görev sohbetleri', chats, 'messages-square')}</div>
 <div class="th-agent-summary" aria-label="Ajan görev özeti"><span>Ajan işleri</span><b>${agent.incoming}</b><span>Onay</span><b>${agent.review}</b><span>Devir</span><b>${agent.handoff}</b></div>
 <div class="th-tools">
 ${tool('filter', 'Filtrele', 'list-filter')}
 ${!['gantt', 'calendar'].includes(v.mode) ? tool('sort', 'Sırala', 'arrow-up-down') : ''}
 ${['table', 'list'].includes(v.mode) ? tool('group', 'Grupla', 'rows-3') : ''}
 ${['table', 'due'].includes(v.mode) ? tool('cols', 'Sütunlar', 'columns-3') : ''}
 </div></div>
 </div>${filterChips(key)}`;
}
