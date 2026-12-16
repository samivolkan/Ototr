import { ic } from '../core/icons.js';
import { esc } from '../core/utils.js';
import { D, S, me, mem, proj, allTasks, isOver, visibleProjects, canSee } from '../core/store.js';
import { A } from '../actions/actions.js';
import { render, go } from '../shell/render.js';
import { openModal, closeModal } from '../overlays/modals.js';
import { toast } from '../ui/toast.js';
import { isHostedDemo, isMemberDemo } from '../data/member-demo.js';
import { loadOrgData } from './org-data.js';
import { employeeFields } from './employee-fields.js';
import { assignProject } from './org-model.js';
import { formatDay, metric } from './ops-metrics.js';
import { demoDispatch } from './org-demo-dispatch.js';
import './employee-card.css';
import { profilePhotoButton } from './profile-photo.js';

// Profile information lives for one modal session. It does not enter the workspace,
// local storage, the employee directory CSV or route parameters.
const sessions = new WeakMap();
let org;
const top = () => S.ui.modals.at(-1);
const active = (c) =>
  c?.type === 'employee' && c.actor === D().me && !S.ui.auth && c.route === S.ui.route && sessions.has(c);
const panel = () => document.querySelector('#employee-card');
const getView = (c) => {
  if (!active(c)) return null;
  const s = sessions.get(c),
    model = org.model(s);
  const p = model?.people.get(c.id);
  const account = mem(c.id);
  if (!p && (!s.workspace || !account || account.status !== 'active')) return null;
  const person = p || { id: c.id, accountId: c.id, name: account.name, inScope: true, units: [], reports: [] };
  const f = isHostedDemo ? employeeFields(c.id, { demo: true }) : person.workProfile || employeeFields(c.id);
  const units = person.units.map((id) => model.nodes.get(id)).filter((u) => u && u.kind !== 'other');
  const jobs = org.jobs(person, s);
  const project = assignProject(person, me(), account, visibleProjects().filter(canSee));
  const visible = new Set(
    visibleProjects()
      .filter(canSee)
      .map((x) => x.id),
  );
  const tasks = person.inScope
    ? allTasks()
        .filter((t) => t.assignee === person.accountId && visible.has(t.project))
        .sort((a, b) => Number(isOver(b) || 0) - Number(isOver(a) || 0) || (a.due || '9999').localeCompare(b.due || '9999'))
    : [];
  const reports = person.reports.map((id) => model.people.get(id)).filter(Boolean);
  return {
    c,
    model,
    p: person,
    member: !!p,
    manager: model?.people.get(person.managerId),
    reports,
    units,
    jobs,
    project,
    f,
    tasks,
    open: tasks.filter((t) => t.status !== 'done'),
    busy: s.loading,
    manage: !!p && org.mayEdit(),
  };
};
function start(id, workspace = false) {
  const c = { type: 'employee', id, actor: D().me, route: S.ui.route, tab: 'summary', filter: 'open', stack: [] };
  const s = { owner: c.actor, workspace, loading: workspace && !isMemberDemo && S.ui.assigneeScope === 'hq' };
  sessions.set(c, s);
  if (!getView(c)) return toast('Bu çalışan için görüntülenebilen bir profil yok.', { kind: 'info' });
  openModal(c);
  const live = () => active(c) && S.ui.modals.includes(c);
  if (s.loading)
    loadOrgData().then((data) => {
      if (!live()) return;
      org.refresh(s, data);
      s.data = data.source === 'hr' ? data : null;
      s.loading = false;
      render();
    });
  if (isHostedDemo && workspace && org.mayEdit()) {
    demoDispatch(
      c.actor,
      me().name,
    )('operations')
      .then((items) => {
        if (!live()) return;
        s.jobs = items.map((t) => metric(t));
        render();
      })
      .catch(() => {
        /* The branch dashboard handles any storage error. */
      });
  }
}
function change(c, patch, focus) {
  Object.assign(c, patch);
  render();
  const target = panel()?.querySelector(focus || '.ep-name');
  target?.focus({ preventScroll: true });
  const body = panel()?.querySelector('.ep-body');
  if (body) body.scrollTop = 0;
}
export function registerEmployeeCards(adapter) {
  org = adapter;
  A.employeeCard = (el) => {
    const id = el.dataset.id;
    if (!id || top()?.type === 'employee') return;
    start(id, S.ui.route !== 'organization' || !!S.ui.drawer);
  };
  A.epAction = async (el) => {
    const c = top();
    const d = getView(c);
    if (!d) return;
    const { k, id } = el.dataset;
    if (k === 'person' && d.model?.people.has(id)) {
      c.stack.push({ id: c.id, tab: c.tab, filter: c.filter });
      if (c.stack.length > 32) c.stack.shift();
      return change(c, { id, tab: 'summary', filter: 'open' });
    }
    if (k === 'back' && c.stack.length) return change(c, c.stack.pop());
    if (k === 'tab') return change(c, { tab: id }, '.ep-tabs [aria-pressed=true]');
    if (k === 'filter') return change(c, { tab: 'tasks', filter: id }, '.ep-controls [aria-pressed=true]');
    if (k === 'copy') {
      const value = d.f[id];
      if (!['email', 'extension', 'phone'].includes(id) || !value) return;
      try {
        await navigator.clipboard.writeText(value);
        toast('Panoya kopyalandı.');
      } catch {
        const node = el.parentNode?.querySelector('.ep-value');
        if (node) {
          const range = document.createRange();
          range.selectNodeContents(node);
          window.getSelection().removeAllRanges();
          window.getSelection().addRange(range);
        }
        toast('Metni kopyalamak için kopyala komutunu kullanın.', { kind: 'info' });
      }
      return;
    }
    if (k === 'unit' && d.units.some((u) => u.id === id)) {
      closeModal();
      S.ui.drawer = null;
      S.ui.drawerFull = false;
      return org.unit(id);
    }
    if (k === 'assign' && d.manage) return org.assign(d.model, d.p.id);
    if (k === 'delivery' && d.jobs.some((j) => j.id === id)) {
      closeModal();
      S.ui.drawer = null;
      S.ui.drawerFull = false;
      if (S.ui.route === 'organization') return A.ops({ dataset: { k: 'peek', id } });
      return go('organization', { panel: 'operations', delivery: id });
    }
  };
  A.epNewTask = () => {
    const c = top(),
      d = getView(c);
    if (!d?.project) return;
    c.tab = 'tasks';
    c.filter = 'open';
    A.newTask({ dataset: { assignee: d.p.accountId, project: d.project.id } });
  };
}
const attr = (k, id = '') => `data-a="epAction" data-k="${k}" data-id="${esc(id)}"`;
const count = (n) => `<span class="ep-count">${n}</span>`;
const section = (title, icon, body, after = '', classes = '') =>
  `<section class="ep-block ${classes}"><div class="ep-h"><h3>${ic(icon, 17)}${title}</h3>${after}</div>${body}</section>`;
const empty = (msg) => `<p class="ep-empty">${esc(msg)}</p>`;
const fmtDate = (day) =>
  day
    ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
        new Date(day + 'T12:00:00Z'),
      )
    : '';
const label = (p) => p.position || org.position(p);
const row = (icon, name, value, copy = '') =>
  value
    ? `<div class="ep-line"><i>${ic(icon, 16)}</i><div><small>${name}</small><span class="ep-value">${value}</span></div>${copy ? `<button class="ep-square" ${attr('copy', copy)} title="${name} bilgisini kopyala" aria-label="${name} bilgisini kopyala">${ic('copy', 15)}</button>` : ''}</div>`
    : '';
const contact = (d) => {
  const { f } = d;
  const link = (type, value) =>
    !value ? '' : isHostedDemo ? esc(value) : `<a href="${type}:${esc(value)}">${esc(value)}</a>`;
  const lines =
    row('mail', 'Kurumsal e-posta', link('mailto', f.email), 'email') +
    row('phone', 'İş telefonu', link('tel', f.phone), 'phone') +
    row('phone-call', 'Dahili', esc(f.extension), 'extension') +
    row('map-pin', 'Çalışma yeri', esc(f.office || d.p.branch || '')) +
    row('clock-3', 'Çalışma saatleri', esc(f.workHours)) +
    row('calendar-days', 'İşe başlangıç', fmtDate(f.startDate));
  return section(
    'İletişim ve çalışma',
    'contact',
    lines || empty(d.busy ? 'İK bilgileri alınıyor…' : 'Görüntülenebilen kurumsal iletişim bilgisi yok.'),
  );
};
function personLink(q, caption) {
  return `<button class="ep-person" ${attr('person', q.id)}>${org.avatar(q)}<span><b>${esc(q.name)}</b><small>${esc(caption || label(q))}</small></span>${ic('chevron-right', 15)}</button>`;
}
function reporting(d, expanded) {
  const { p, manager, reports, units, model, manage } = d;
  const unitButtons = units
    .map((u) => {
      const trail = [];
      let parent = model.nodes.get(u.parentId);
      while (parent && parent.kind !== 'root' && trail.length < 32) {
        trail.unshift(parent.name);
        parent = model.nodes.get(parent.parentId);
      }
      const tag =
        u.managerId === p.id
          ? 'Birim yöneticisi'
          : u.deputyIds?.includes(p.id)
            ? 'Yönetici yardımcısı'
            : u.kind === 'branch'
              ? 'Şube'
              : 'Birim';
      return `<button class="ep-unit" ${attr('unit', u.id)}><i>${ic(u.kind === 'branch' ? 'map-pin' : 'building-2', 17)}</i><span><b>${esc(u.name)}</b><small>${esc([...trail, tag].join(' / '))}</small></span>${ic('arrow-up-right', 16)}</button>`;
    })
    .join('');
  const people = reports
    .slice(0, expanded ? reports.length : 3)
    .map((q) => personLink(q))
    .join('');
  const body =
    (expanded ? unitButtons : '') +
    (manager ? `<h4>Bağlı olduğu yönetici</h4>${personLink(manager)}` : '') +
    (people ? `<h4>Doğrudan bağlı çalışanlar ${count(reports.length)}</h4>${people}` : '') +
    (!manager && !people && !expanded ? unitButtons : '');
  const edit =
    expanded && manage
      ? `<button class="ep-outline ep-wide" ${attr('assign')}>${ic('arrow-right-left', 16)} Birim ve rol değiştir</button>`
      : '';
  return section(
    expanded ? 'Birimler ve bağlılıklar' : 'Organizasyon',
    'network',
    (body || empty(d.busy ? 'Organizasyon bilgileri alınıyor…' : 'Görüntülenebilen birim veya yönetici kaydı yok.')) + edit,
    expanded ? '' : `<button class="ep-more" ${attr('tab', 'org')}>Ayrıntılar ${ic('chevron-right', 14)}</button>`,
  );
}
const filters = [
  ['open', 'Açık', 'list-todo', (t) => t.status !== 'done'],
  ['late', 'Geciken', 'clock-alert', isOver],
  ['review', 'İncelemede', 'clipboard-check', (t) => t.status === 'review'],
  ['done', 'Tamamlanan', 'circle-check', (t) => t.status === 'done'],
];
function work(d, expanded) {
  if (!d.p.inScope) return section('Görevler', 'list-checks', empty('Bu çalışanın görevleri erişim kapsamınızın dışında.'));
  const selected = expanded ? filters.find(([id]) => d.c.filter === id) || filters[0] : filters[0];
  const filtered = d.tasks.filter(selected[3]);
  const counters = `<div class="ep-controls">${filters.map(([key, title, icon, fn]) => `<button class="ep-kpi ep-${key}" ${attr('filter', key)} aria-pressed="${expanded && key === selected[0]}">${ic(icon, 16)}<b>${d.tasks.filter(fn).length}</b><span>${title}</span></button>`).join('')}</div>`;
  const items = filtered
    .slice(0, expanded ? filtered.length : 3)
    .map((t) => {
      const color = isOver(t)
        ? 'red'
        : t.status === 'done'
          ? 'green'
          : t.status === 'review'
            ? 'amber'
            : t.status === 'progress'
              ? 'blue'
              : '';
      const progress = t.subtasks?.length ? ` · ${t.subtasks.filter((i) => i.done).length}/${t.subtasks.length} adım` : '';
      const date = t.due ? formatDay(t.due) : 'Tarih yok';
      return `<button class="ep-task" data-a="openTask" data-id="${esc(t.id)}"><i class="${color}">${ic(t.status === 'done' ? 'circle-check' : t.status === 'progress' ? 'circle-dot' : 'circle', 15)}</i><span><b>${esc(t.title)}</b><small>${esc(t.key || '')} · ${esc(proj(t.project)?.name || '')}${progress}</small></span><time class="${color}">${esc(date)}</time>${ic('chevron-right', 14)}</button>`;
    })
    .join('');
  return section(
    expanded ? 'Proje görevleri' : 'Görev özeti',
    'list-checks',
    counters + (items || empty('Bu filtrede görünen görev yok.')),
    expanded ? '' : `<button class="ep-more" ${attr('tab', 'tasks')}>Tümü ${ic('chevron-right', 14)}</button>`,
  );
}
function responsibilities(d) {
  const { f } = d;
  const skills = f.specialties.map((t) => `<span>${esc(t)}</span>`).join('');
  const duties = f.responsibilities.map((t) => `<li>${esc(t)}</li>`).join('');
  return skills || duties
    ? section('Uzmanlık ve sorumluluklar', 'briefcase-business', `<div class="ep-skills">${skills}</div><ul>${duties}</ul>`)
    : '';
}
function deliveries(d) {
  if (!d.jobs.length) return '';
  return section(
    'Şube teslimleri',
    'clipboard-list',
    d.jobs
      .map(
        (t) =>
          `<button class="ep-task" ${attr('delivery', t.id)}><i class="${t.late ? 'red' : 'blue'}">${ic(t.late ? 'clock-3' : 'clipboard-check', 16)}</i><span><b>${esc(t.title)}</b><small>${esc(t.target_name || '')} · ${esc(formatDay(t.due_on))}</small></span><time class="${t.late ? 'red' : 'blue'}">${esc(t.late ? t.dueLabel : t.label)}</time>${ic('arrow-up-right', 15)}</button>`,
      )
      .join(''),
    count(d.jobs.length),
  );
}
function sources(d) {
  const names = {
    title: 'Unvan',
    email: 'Kurumsal e-posta',
    extension: 'Dahili',
    phone: 'İş telefonu',
    office: 'Çalışma yeri',
    startDate: 'İşe başlangıç',
    workHours: 'Çalışma saatleri',
    specialties: 'Uzmanlıklar',
    responsibilities: 'Sorumluluklar',
  };
  const entries = new Map();
  const base = d.member ? 'İnsan Kaynakları' : 'Görevler';
  entries.set(base, ['Ad soyad']);
  if (d.member) entries.get(base).push('Birimler', 'Yönetici', 'ERP rolü');
  for (const [key, source] of Object.entries(d.f.sources)) {
    if (!entries.has(source)) entries.set(source, []);
    entries.get(source).push(names[key]);
  }
  if (d.p.inScope) entries.set('Görevler', [...(entries.get('Görevler') || []), 'Erişebildiğiniz proje görevleri']);
  if (d.jobs.length) entries.set('Şube takibi', ['Teslimler', 'Kontrol durumu']);
  return section(
    'Veri kaynakları',
    'database',
    `<p class="ep-note">${isMemberDemo ? 'Bu profildeki veriler örnektir. Birim değişiklikleri yalnızca bu tarayıcıya kaydedilir.' : 'Kartta yalnızca bu oturuma açılan alanlar yer alır.'}</p>` +
      [...entries].map(([source, fields]) => row('layers', esc(source), esc(fields.join(' · ')))).join(''),
  );
}
// A restrained line pattern follows the same blue palette as the task shell.
function cover() {
  return `<svg class="ep-cover" viewBox="0 0 960 124" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: 21 }, (_, i) => `<path d="M 220 ${180 - i * 3} C 498 ${205 - i * 8}, 533 ${-102 + i * 6}, 723 ${41 + i * 5} S 942 ${-13 + i * 9} 1044 ${12 - i * 7}" fill="none" stroke="white" stroke-opacity=".14" stroke-width="1.05"/>`).join('')}</svg>`;
}
export function employeeCardHtml(c) {
  const d = getView(c);
  if (!d)
    return `<div class="ep-missing"><h2 id="mt-employee">Çalışan bilgisi kullanılamıyor</h2><button class="ep-primary" data-a="closeModal">Kapat</button></div>`;
  const { p, f, units, project } = d;
  const tabs = [
    ['summary', 'Genel bakış', 'layout-dashboard'],
    ['tasks', 'Görevler', 'list-checks'],
    ['org', 'Organizasyon', 'network'],
    ['sources', 'Kaynaklar', 'database'],
  ];
  const role = f.title || (d.member ? 'ERP rolü · ' + org.position(p) : 'Görev alanı üyesi');
  const unit = units[0];
  const content =
    c.tab === 'tasks'
      ? work(d, true) + deliveries(d)
      : c.tab === 'org'
        ? reporting(d, true) + responsibilities(d)
        : c.tab === 'sources'
          ? sources(d)
          : `<div class="ep-grid"><div>${contact(d)}${responsibilities(d)}</div><div>${work(d, false)}${deliveries(d)}${reporting(d, false)}</div></div>`;
  return `<div id="employee-card" translate="no" data-person="${esc(p.id)}">
 <div class="ep-banner">${cover()}<div class="ep-toolbar">
 ${c.stack.length ? `<button ${attr('back')} class="ep-back">${ic('arrow-left', 17)} Geri</button>` : `<span>${ic('contact', 17)} Çalışan profili</span>`}
 ${isMemberDemo ? '<small>Örnek veri</small>' : ''}
 <button class="ep-close" data-a="closeModal" aria-label="Çalışan kartını kapat" title="Kapat" autofocus>${ic('x', 19)}</button></div></div>
 <div class="ep-identity"><div class="ep-portrait">${org.avatar(p)}${profilePhotoButton(p.accountId || p.id, { camera: true })}</div><div class="ep-who">
 <h2 class="ep-name" tabindex="-1" id="mt-employee">${esc(p.name)}</h2>
 <span>${esc(role)}</span>${unit ? `<button class="ep-unit-tag" ${attr('unit', unit.id)}>${ic('building-2', 14)}${esc(unit.name)}${units.length > 1 ? ' +' + (units.length - 1) : ''}</button>` : ''}</div>
 <div class="ep-actions">${d.manage ? `<button class="ep-outline" ${attr('assign')} title="Birim ve rol değiştir" aria-label="Birim ve rol değiştir">${ic('arrow-right-left', 17)}<span>Birim ve rol</span></button>` : ''}
 ${project ? `<button class="ep-primary" data-a="epNewTask">${ic('plus', 18)} Görev oluştur</button>` : ''}</div></div>
 <nav class="ep-tabs" aria-label="Çalışan bilgileri">${tabs.map(([id, name, icon]) => `<button ${attr('tab', id)} aria-pressed="${c.tab === id}">${ic(icon, 16)}${name}${id === 'tasks' && p.inScope ? count(d.open.length) : ''}</button>`).join('')}</nav>
 <div class="ep-body" data-keep="employee-${esc(c.id)}-${c.tab}">${content}</div></div>`;
}
