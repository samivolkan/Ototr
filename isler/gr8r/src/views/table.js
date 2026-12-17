/* ---------- TABLE ---------- */
import '../styles/table-enhanced.css';
import {taskStage,STAGE_LABELS} from '../features/operations-context.mjs';
import { diffD, esc, iso, parse } from '../core/utils.js';
import { taskDueTime, timedDeadlinePassed } from '../core/task-time.js';
import { ic } from '../core/icons.js';
import { S, commentsOf, me, pColor, proj, task } from '../core/store.js';
import { empty, lbl, prPill, stIcon } from '../ui/helpers.js';
import { taskAssignee, taskPerson } from '../components/task-person.js';
import { groupTasks, viewOf } from '../shell/view-engine.js';
import { isTaskPinned, pinnedTasksFirst, taskChecklist } from '../features/task-row-data.js';

export const TCOLS = [
  ['title', 'Görev', 306],
  ['updated', 'Etkinlik', 138],
  ['due', 'Son tarih', 132],
  ['creator', 'Oluşturan', 144],
  ['assignee', 'Sorumlu', 144],
  ['status', 'Durum', 134],
  ['project', 'Proje', 148],
  ['priority', 'Öncelik', 112],
  ['start', 'Başlangıç tarihi', 132],
  ['labels', 'Etiketler', 180],
  ['deps', 'Bağımlılıklar', 150],
  ['estimate', 'Tahmin', 92],
  ['created', 'Oluşturulma', 138],
];

const dateFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
const dayFormat = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
const statuses = {backlog:'Değerlendirme',todo:'Kabul bekliyor',progress:'Çalışılıyor',review:'Onay bekliyor',done:'Kapandı'};
const missing = '<span class="faint">—</span>';

function statusBadge(t) {
  const value = t.status;
  if (!Object.hasOwn(statuses, value)) return missing;
  const badge = `<span class="task-status task-status-${value}">${stIcon(value)}${STAGE_LABELS[taskStage(t)]||statuses[value]}</span>`;
  const stage = t.demoSla?.chain?.step;
  if (![0, 1, 2].includes(stage)) return badge;
  const decision = t.demoSla.chain.approvedAt ? 'Onaylandı' : ['Ön kontrol', 'Finans onayı', 'Son karar'][stage];
  return `<span class="task-date">${badge}<small class="faint">${decision} · ${stage + 1}/3</small></span>`;
}

// Count whole calendar months, including month-end deadlines such as 31 January.
function lateLabel(date, now, days) {
  const last = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const months =
    (now.getFullYear() - date.getFullYear()) * 12 + now.getMonth() - date.getMonth() - Number(now.getDate() < Math.min(date.getDate(), last));
  return months > 0 ? `−${months} ay` : `−${days} gün`;
}

function deadline(t, now) {
  if (!t.due) return '<span class="faint">Tarih yok</span>';
  const date = parse(t.due);
  if (!Number.isFinite(date.getTime()) || iso(date) !== t.due) return missing;
  const time = taskDueTime(t);
  const suffix = time ? ', ' + time : '';
  const exact = dateFormat.format(date) + suffix;
  const days = diffD(date, now);
  const done = t.status === 'done';
  const late = !done && (days < 0 || timedDeadlinePassed(t, now));
  const label = done
    ? 'Tamamlandı'
    : days < 0
      ? lateLabel(date, now, -days)
      : (days === 0 ? 'Bugün' : days === 1 ? 'Yarın' : dayFormat.format(date)) + suffix;
  const tone = done ? 'finished' : late ? 'late' : days <= 1 ? 'soon' : 'later';
  const detail = done || days < 0 ? exact : late ? 'Süresi geçti' : days <= 1 ? dateFormat.format(date) : `${days} gün kaldı`;
  const title = late ? `${exact} · ${days < 0 ? -days + ' gün gecikti' : 'Süresi geçti'}` : exact;
  return `<time class="task-date" datetime="${t.due}${time ? 'T' + time : ''}" title="${title}" aria-label="${title}"><span class="task-due ${tone}">${label}</span><span class="faint">${detail}</span></time>`;
}

function rowTools(t, surface) {
  const pinned = isTaskPinned(t.id);
  const pin = pinned ? 'Sabitlemeyi kaldır' : 'Görevi sabitle';
  const { done, total } = taskChecklist(t);
  const props = `data-id="${esc(t.id)}" data-key="${surface}"`;
  const hint = total ? `Kontrol listesi · ${total} öğeden ${done} tamamlandı` : 'Kontrol listesine öğe ekle';
  const checklist =
    !total && me()?.role === 'Guest'
      ? ''
      : `<button type="button" class="task-checklist ${!total ? 'empty-list' : done === total ? 'complete' : ''}" data-a="openTaskChecklist" ${props}
       title="${hint}" aria-label="${hint} · ${esc(t.title)}" aria-haspopup="dialog">
       ${total ? ic('square-check', 13) + `<span>${done}/${total}</span>` : ic('list-plus', 15)}
     </button>`;
  return `${checklist}<button type="button" class="task-pin" data-a="toggleTaskPin" ${props} title="${pin}"
     aria-label="${pin} · ${esc(t.title)}" aria-pressed="${pinned}">${ic('pin', 15)}</button>`;
}

function projectButton(t, surface) {
  const project = proj(t.project);
  const name = esc(project?.name || 'Proje yok');
  const title = me()?.role === 'Guest' ? name : 'Projeyi değiştir · ' + name;
  return `<button type="button" class="task-cell task-project" data-a="pop" data-pop="project" data-key="${surface}" data-id="${esc(t.id)}"
    title="${title}" aria-label="${title}" ${me()?.role === 'Guest' ? 'disabled' : ''}>
    <span class="pdot" style="--c:${pColor(project)}"></span><span class="trunc">${name}</span>${me()?.role === 'Guest' ? '' : ic('chevron-down', 13)}
  </button>`;
}

function activityCell(t, now, surface) {
  const n = commentsOf(t.id).length;
  return `<span class="th-activity">${n ? `<button data-a="hubComments" data-id="${esc(t.id)}" data-key="${surface}" title="Yorumları aç" aria-label="${n} yorum">${n}</button>` : ''}${activity(t.updated ?? t.created, now)}</span>`;
}

function activity(value, now) {
  if (value == null) return missing;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return missing;
  const exact = dateFormat.format(date);
  const time = timeFormat.format(date);
  const days = diffD(now, date);
  const relative = days === 0 ? 'Bugün' : days === 1 ? 'Dün' : days > 1 ? `${days} gün önce` : exact;
  return `<time class="task-date" datetime="${date.toISOString()}" title="${exact} · ${time}"><span>${relative}</span><span class="faint">${days >= 0 ? exact + ' · ' : ''}${time}</span></time>`;
}

export function tcell(t, c, now = new Date()) {
  const ed = S.ui.editCell && S.ui.editCell.id === t.id && S.ui.editCell.f === c;
  const id = esc(t.id);
  const pick = (content, pop = c, extra = '') =>
    `<td class="cellbtn"><button type="button" class="task-cell" data-a="pop" data-pop="${pop}" data-id="${id}" ${extra}>${content}</button></td>`;
  switch (c) {
    case 'title':
      return ed
        ? `<td class="sticky editing"><input id="edit-cell" data-blur="commitCell" data-key-enter="commitCell" data-id="${id}" data-f="title" value="${esc(t.title)}" aria-label="Görev başlığı"></td>`
        : `<td class="sticky"><div class="task-name-cell"><button type="button" class="task-cell task-title" data-a="openTask" data-id="${id}" data-dbl="editCell" data-f="title" title="${esc(t.title)}">${stIcon(t.status, 14)}<span class="task-name"><span class="trunc">${esc(t.title)}</span><span class="mono faint">${esc(t.key)}</span></span></button>${rowTools(t, 'table')}</div></td>`;
    case 'updated':
      return `<td class="num">${activityCell(t, now, 'table')}</td>`;
    case 'creator':
      return `<td>${taskPerson(t.creator, 'table:creator:' + t.id)}</td>`;
    case 'status':
      return t.demoSla && new URLSearchParams(location.search).has('demo')
        ? `<td class="cellbtn"><button type="button" class="task-cell" data-a="demoWorkflows" title="Modül iş akışları">${statusBadge(t)}</button></td>`
        : pick(statusBadge(t));
    case 'priority':
      return pick(prPill(t.priority));
    case 'assignee':
      return `<td>${taskAssignee(t, 'table')}</td>`;
    case 'due':
      return pick(deadline(t, now), 'date', 'data-field="due"');
    case 'start':
      return pick(t.start ? dateFormat.format(parse(t.start)) : missing, 'date', 'data-field="start"');
    case 'labels':
      return pick(t.labels.map(lbl).join('') || missing);
    case 'deps':
      return pick(
        t.deps.map(d => (task(d) ? `<span class="depchip" title="${esc(task(d).title)}">${esc(task(d).key)}</span>` : '')).join('') || missing,
      );
    case 'estimate':
      return ed
        ? `<td class="editing"><input id="edit-cell" data-blur="commitCell" data-key-enter="commitCell" data-id="${id}" data-f="estimate" value="${esc(t.estimate || '')}" placeholder="Örn. 2d" aria-label="Tahmin"></td>`
        : `<td class="cellbtn num"><button type="button" class="task-cell" data-id="${id}" data-f="estimate" data-a="editCell" title="Tahmini düzenle">${t.estimate ? esc(t.estimate) : missing}</button></td>`;
    case 'created':
      return `<td class="num muted">${activity(t.created, now)}</td>`;
    case 'project':
      return `<td>${projectButton(t, 'table')}</td>`;
  }
}

function columnHeader([field, label], key, sort) {
  const canSort = field !== 'labels' && field !== 'deps';
  const active = sort.f === field;
  const descendingFirst = field === 'updated' || field === 'created';
  const ascending = sort.dir > 0 !== descendingFirst;
  const direction = ascending ? 'ascending' : 'descending';
  let control = canSort
    ? `<button type="button" class="thi" data-a="sortBy" data-key="${key}" data-f="${field}">${label}${active ? ic(ascending ? 'arrow-up' : 'arrow-down', 11) : ''}</button>`
    : label;
  if (field === 'project' && ['tasks', 'mytasks'].includes(key)) {
    const selected = !!viewOf(key).hub?.project;
    const title = selected ? 'Proje filtresini değiştir' : 'Projeye göre filtrele';
    const open = S.ui.pop?.type === 'hub' && S.ui.pop.field === field && S.ui.pop.key === key;
    control = `<span class="row">${control}<button type="button" class="task-project-filter${selected ? ' selected' : ''}"
      data-a="hubMenu" data-k="project" data-key="${key}" data-sec="column" data-pop="hub" data-field="project"
      aria-label="${title}" title="${title}" aria-expanded="${open}">${ic('filter', 14)}</button></span>`;
  }
  return `<th class="${field === 'title' ? 'sticky' : ''}" scope="col"${active ? ` aria-sort="${direction}"` : ''}>${control}<span class="rsz" data-rsz="${field}" data-key="${key}" aria-hidden="true"></span></th>`;
}

function mobileCard(t, now, visible) {
  return `<article class="panel task-mobile-card" data-id="${esc(t.id)}">
    <div class="row"><button type="button" class="row task-mobile-open" data-a="openTask" data-id="${esc(t.id)}" data-key="mobile">
      <strong class="grow">${esc(t.title)}</strong><span class="mono faint">${esc(t.key)}</span>
    </button>${rowTools(t, 'mobile')}</div>
    <span class="row">${visible('status') ? statusBadge(t) : ''}${visible('due') ? `<button type="button" class="task-mobile-date" data-a="pop" data-pop="date" data-field="due" data-id="${esc(t.id)}" data-key="mobile">${deadline(t, now)}</button>` : ''}</span>
    ${visible('assignee') ? `<span class="row"><span class="faint">Sorumlu</span>${taskAssignee(t, 'mobile')}</span>` : ''}
    ${visible('creator') ? `<span class="row"><span class="faint">Oluşturan</span>${taskPerson(t.creator, 'mobile:creator:' + t.id)}</span>` : ''}
    <span class="row">${visible('project') ? projectButton(t, 'mobile') : ''}${visible('priority') ? prPill(t.priority) : ''}${visible('estimate') && t.estimate ? esc(t.estimate) : ''}</span>
    ${visible('updated') ? `<span class="row"><span class="faint">Etkinlik</span>${activityCell(t, now, 'mobile')}</span>` : ''}
  </article>`;
}

export function tableHtml(ts, key, p, group) {
  const v = viewOf(key);
  if (p && !v._projHidden) {
    v._projHidden = true;
    if (!v.hidden.includes('project')) v.hidden.push('project');
  }
  const visible = field => field === 'title' || !v.hidden.includes(field);
  const cols = TCOLS.filter(([field]) => visible(field));
  const w = c => Math.max(c[0] === 'title' ? 202 : 64, v.colW[c[0]] || c[2]);
  const rows = pinnedTasksFirst(ts);
  const grouping = group ?? v.group;
  const groups = groupTasks(rows, grouping);
  const now = new Date();
  const totalW = cols.reduce((a, c) => a + w(c), 0);
  if (!ts.length)
    return empty(
      'search-x',
      'Görev bulunamadı',
      'Seçilen filtrelerle eşleşen görev yok.',
      `<button class="btn btn-secondary btn-sm" data-a="clearFilters" data-key="${key}">Filtreleri temizle</button>`,
    );
  return `<div class="tbl-wrap hide-m" data-keep="tbl:${key}"><table class="tbl task-table" style="width:${totalW}px" aria-label="Görev tablosu">
    <colgroup>${cols.map(c => `<col data-col="${c[0]}" style="width:${w(c)}px">`).join('')}</colgroup>
    <thead><tr>${cols.map(c => columnHeader(c, key, v.sort)).join('')}</tr></thead>
    <tbody>${groups
      .map(
        g => `${grouping !== 'none' ? `<tr class="grow-row"><td class="sticky" colspan="${cols.length}"><span class="row" style="gap:6px">${g.html || ''}${esc(g.name)}<span class="faint" style="font-weight:500">${g.tasks.length}</span></span></td></tr>` : ''}
      ${g.tasks.map(t => `<tr data-ctx="task" data-id="${esc(t.id)}">${cols.map(c => tcell(t, c[0], now)).join('')}</tr>`).join('')}`,
      )
      .join('')}
      <tr><td class="sticky cellbtn" colspan="${cols.length}"><button type="button" class="task-cell faint" data-a="newTask" ${p ? `data-project="${p.id}"` : ''}>${ic('plus', 14)}Yeni görev</button></td></tr>
    </tbody></table></div>
    <div class="only-m task-mobile-table">${groups
      .filter(g => g.tasks.length)
      .map(
        g =>
          `${grouping !== 'none' ? `<h3 class="task-mobile-group">${g.html || ''}${esc(g.name)}<span class="faint">${g.tasks.length}</span></h3>` : ''}
       ${g.tasks.map(t => mobileCard(t, now, visible)).join('')}`,
      )
      .join('')}</div>`;
}
