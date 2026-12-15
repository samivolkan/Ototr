import {taskDueTime} from '../core/task-time.js';
import {foldedText,matchesScope,taskText} from '../features/task-scope.js';
/* ---------- filter engine ---------- */
import { DAY, TODAY, diffD, esc, parse } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { LABELS, PR, PRIOS, STATUSES } from '../core/constants.js';
import { D, S, canSee, isOver, mem, pColor, proj, visibleProjects } from '../core/store.js';
import { av, prIcon, stIcon } from '../ui/helpers.js';

export const FIELDS = {
  status: { name: 'Durum', icon: 'circle-dot', opts: () => STATUSES.map(s => ({ id: s.id, name: s.name, html: stIcon(s.id) })) },
  assignee: {
    name: 'Sorumlu',
    icon: 'user',
    opts: () => [
      { id: 'none', name: 'Atanmamış', html: av(null, 'sm', false) },
      ...D().members.map(m => ({ id: m.id, name: m.name + (m.id === D().me ? ' (siz)' : ''), html: av(m.id, 'sm', false) })),
    ],
  },
  creator: {
    name: 'Oluşturan',
    icon: 'user',
    opts: () => D().members.map(m => ({ id: m.id, name: m.name, html: av(m.id, 'sm', false) })),
  },
  priority: { name: 'Öncelik', icon: 'signal-high', opts: () => PRIOS.map(p => ({ id: p.id, name: p.name, html: prIcon(p.id) })) },
  due: {
    name: 'Son tarih',
    icon: 'calendar',
    opts: () => [
      { id: 'overdue', name: 'Geciken' },
      { id: 'today', name: 'Bugün' },
      { id: 'week', name: 'Sonraki 7 gün' },
      { id: 'later', name: 'Daha sonra' },
      { id: 'nodate', name: 'Tarih yok' },
    ],
  },
  project: {
    name: 'Proje',
    icon: 'folder',
    opts: () =>
      visibleProjects()
        .filter(canSee)
        .map(p => ({ id: p.id, name: p.name, html: `<span class="pdot" style="--c:${pColor(p)}"></span>` })),
  },
  labels: { name: 'Etiketler', icon: 'tag', opts: () => LABELS.map(l => ({ id: l.id, name: l.name, html: `<span class="pdot" style="--c:${l.c}"></span>` })) },
  created: {
    name: 'Oluşturulma tarihi',
    icon: 'calendar-plus',
    opts: () => [
      { id: '1', name: 'Son 24 saat' },
      { id: '7', name: 'Son 7 gün' },
      { id: '30', name: 'Son 30 gün' },
    ],
  },
  updated: {
    name: 'Etkinlik',
    icon: 'history',
    opts: () => [
      { id: '1', name: 'Son 24 saat' },
      { id: '7', name: 'Son 7 gün' },
      { id: '30', name: 'Son 30 gün' },
    ],
  },
};
export const defaultHiddenColumns = () => ['start', 'created', 'deps', 'labels', 'estimate', 'priority'];
export function viewOf(key) {
  if (!S.views[key])
    S.views[key] = {
      filters: [],
      sort: { f: 'manual', dir: 1 },
      group: key === 'tasks' || key === 'mytasks' ? 'status' : 'status',
      q: '',
      hidden: defaultHiddenColumns(),
      colW: {},
      showDone: true,
    };
  return S.views[key];
}
export function matchF(t, f) {
  if (!f.v || !f.v.length) return true;
  let hit;
  if (f.f === 'labels') hit = f.v.some(v => t.labels.includes(v));
  else if (f.f === 'assignee') hit = f.v.includes(t.assignee || 'none');
  else if (f.f === 'due') {
    hit = f.v.some(v => {
      if (v === 'nodate') return !t.due;
      if (!t.due) return false;
      const n = diffD(parse(t.due), TODAY);
      return v === 'overdue' ? isOver(t) : v === 'today' ? n === 0 : v === 'week' ? n >= 0 && n <= 7 : n > 7;
    });
  } else if (f.f === 'created' || f.f === 'updated') {
    const ts = f.f === 'created' ? t.created : (t.updated ?? t.created);
    hit = f.v.some(v => Date.now() - ts <= +v * DAY);
  } else hit = f.v.includes(t[f.f]);
  return f.op === 'not' ? !hit : hit;
}
export function applyView(ts, v, skipScope = false) {
  let out = ts.filter(t => v.filters.every(f => matchF(t, f)));
  if (v.hub) out=out.filter(t => !proj(t.project)?.archived);
  if (v.hub && !skipScope) out = out.filter(t=>matchesScope(t,v.hub));
  if (v.hub && v.q) {
    const terms=foldedText(v.q).split(/\s+/);
    out=out.filter(t=>{const text=taskText(t);return terms.every(term=>text.includes(term));});
  } else if (v.q) {
    const q = v.q.toLowerCase();
    out = out.filter(t => t.title.toLowerCase().includes(q) || t.key.toLowerCase().includes(q));
  }
  return sortTasks(out, v.sort);
}
export function sortTasks(ts, s) {
  const d = s.dir || 1;
  const a = [...ts];
  const key =
    {
      manual: t => t.order,
      title: t => t.title.toLowerCase(),
      due: t => (t.due || '9999') + (taskDueTime(t) || '24:00'),
      start: t => t.start || '9999',
      priority: t => -PR[t.priority || 'none'].w,
      status: t => STATUSES.findIndex(x => x.id === t.status),
      creator: t => mem(t.creator)?.name || '',
      assignee: t => mem(t.assignee)?.name || '',
      created: t => -(t.created ?? 0),
      updated: t => -(t.updated ?? t.created ?? 0),
      estimate: t => t.estimate || 'zzz',
      project: t => proj(t.project)?.name,
    }[s.f] || (t => t.order);
  return a.sort((x, y) => {
    const p = key(x),
      q = key(y);
    if (s.f === 'creator' || s.f === 'assignee') {
      if (!p || !q) return Number(!p) - Number(!q);
      return p.localeCompare(q, 'tr-TR') * d;
    }
    return (p > q ? 1 : p < q ? -1 : 0) * d;
  });
}
export function groupTasks(ts, g) {
  if (g === 'none') return [{ key: 'all', name: 'Tüm görevler', html: '', tasks: ts }];
  let groups;
  if (g === 'status') groups = STATUSES.map(s => ({ key: s.id, name: s.name, html: stIcon(s.id), set: { status: s.id } }));
  else if (g === 'priority') groups = PRIOS.map(p => ({ key: p.id, name: p.name, html: prIcon(p.id), set: { priority: p.id } }));
  else if (g === 'assignee')
    groups = [
      ...D().members.map(m => ({ key: m.id, name: m.name, html: av(m.id, 'sm', false), set: { assignee: m.id } })),
      { key: 'none', name: 'Unassigned', html: av(null, 'sm', false), set: { assignee: null } },
    ];
  else if (g === 'project')
    groups = visibleProjects()
      .filter(canSee)
      .map(p => ({ key: p.id, name: p.name, html: `<span class="pdot" style="--c:${pColor(p)}"></span>`, set: { project: p.id } }));
  else if (g === 'due')
    groups = [
      { key: 'overdue', name: 'Geciken' },
      { key: 'today', name: 'Bugün' },
      { key: 'week', name: 'Sonraki 7 gün' },
      { key: 'later', name: 'Daha sonra' },
      { key: 'nodate', name: 'Tarih yok' },
      { key: 'past', name: 'Geçmiş tarihli tamamlananlar' },
    ].map(x => ({ ...x, html: ic('calendar', 14) }));
  groups.forEach(G => {
    G.tasks = ts.filter(t => {
      if (g === 'assignee') return (t.assignee || 'none') === G.key;
      if (g === 'due') {
        const days=t.due?diffD(parse(t.due),TODAY):null;
        return G.key === (days===null?'nodate':isOver(t)?'overdue':days<0?'past':days===0?'today':days<=7?'week':'later');
      }
      return t[g] === G.key;
    });
  });
  return g === 'status' || g === 'priority' ? groups : groups.filter(G => G.tasks.length);
}
export function filterChips(key) {
  const v = viewOf(key);
  if (!v.filters.length) return '';
  const chips = v.filters
    .map((f, i) => {
      const F = FIELDS[f.f];
      const opts = F.opts();
      const names = f.v.map(id => opts.find(o => o.id === id)?.name || id);
      const val = names.length ? (names.length > 2 ? `${names.length} seçildi` : names.join(', ')) : 'herhangi biri';
      return `${i ? '<span>and</span>' : ''}<span class="chip"><button data-a="pop" data-pop="fvals" data-key="${key}" data-i="${i}" style="display:inline-flex;gap:5px;align-items:center">${ic(F.icon, 12)}<b>${F.name}</b> ${f.op === 'not' ? 'is not' : 'is'} <span>${esc(val)}</span></button><button class="ibtn" data-a="rmFilter" data-key="${key}" data-i="${i}" aria-label="Remove filter">${ic('x', 12)}</button></span>`;
    })
    .join('');
  return `<div class="chipsbar">${ic('list-filter', 13)}${chips}<button class="btn btn-sm btn-ghost" data-a="pop" data-pop="filter" data-key="${key}">${ic('plus', 12)}Ekle</button><span class="sp"></span><button class="btn btn-sm btn-ghost" data-a="clearFilters" data-key="${key}">Tümünü temizle</button></div>`;
}
export function viewToolbar(key, opt = {}) {
  const v = viewOf(key);
  const sortName = {
    manual: 'Manuel',
    title: 'Başlık',
    due: 'Son tarih',
    priority: 'Öncelik',
    status: 'Durum',
    created: 'Oluşturulma',
    updated: 'Etkinlik',
    creator: 'Oluşturan',
    assignee: 'Sorumlu',
    start: 'Başlangıç tarihi',
    estimate: 'Tahmin',
    project: 'Proje',
  }[v.sort.f];
  return `<div class="toolbar" role="toolbar">
    <div class="inwrap">${ic('search', 13)}<input class="input search-sm" id="vq-${key}" data-in="viewQ" data-key="${key}" placeholder="Görevlerde ara" value="${esc(v.q)}" aria-label="Görevlerde ara"></div>
    <button class="btn btn-ghost ${v.filters.length ? 'on' : ''}" data-a="pop" data-pop="filter" data-key="${key}">${ic('list-filter', 14)}Filtre${v.filters.length ? ` <span class="badge accent" style="height:16px;padding:0 5px">${v.filters.length}</span>` : ''}</button>
    <button class="btn btn-ghost" data-a="pop" data-pop="sort" data-key="${key}">${ic('arrow-up-down', 14)}<span class="hide-m">Sırala:</span> ${sortName}</button>
    ${opt.group !== false ? `<button class="btn btn-ghost" data-a="pop" data-pop="group" data-key="${key}">${ic('rows-3', 14)}<span class="hide-m">Grupla:</span> ${{ status: 'Durum', priority: 'Öncelik', assignee: 'Sorumlu', project: 'Proje', due: 'Son tarih', none: 'Yok' }[v.group]}</button>` : ''}
    ${opt.cols ? `<button class="btn btn-ghost" data-a="pop" data-pop="cols" data-key="${key}">${ic('columns-3', 14)}Sütunlar</button>` : ''}
    ${opt.extra || ''}
    <span class="sp"></span>
    ${opt.right || ''}
  </div>${filterChips(key)}`;
}
