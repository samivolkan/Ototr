import { ic } from '../core/icons.js';
import { photoImage } from './profile-photo-cache.js';
import { esc } from '../core/utils.js';
import { D, S, me, canManageDemo, isOver } from '../core/store.js';
import { isHostedDemo } from '../data/member-demo.js';
import { A, IN } from '../actions/actions.js';
import { go, render } from '../shell/render.js';
import { toast } from '../ui/toast.js';
import { orgKey } from './org-model.js';
import { demoProfile } from './org-profiles.js';
import { demoDispatch } from './org-demo-dispatch.js';
import { erpOperations } from './ops-erp.js';
import { orgTaskAction } from '../erp-bridge.js';
import { openOpsCreate } from './ops-create.js';
import { addEvidence, downloadEvidence, evidencePreview } from './ops-files.js';
import { metric, rank, batches, formatTime, formatDay, historyName, toCsv } from './ops-metrics.js';
import './ops-desk.css';

const isDemo = new URLSearchParams(location.search).has('demo');
export const canOperate = () => !isDemo || (isHostedDemo && canManageDemo());
const teamByTarget = new Map(
  ['branch', 'nilufer', 'osmangazi', 'gebze'].map((t, i) => ['20000000-0000-4000-8000-00000000000' + (i + 1), t]),
);
const permitted = (t, a) => t.actions?.includes(a) || t.operations?.includes(a);
const allowed = (t, a) => !!t && permitted(t, a);
const opAttrs = (k, id = '') => `data-a="ops" data-k="${k}" data-id="${esc(id)}"`;
const btn = (k, label, symbol, id = '', cls = '', extra = '') =>
  `<button type="button" class="op-btn ${cls}" ${opAttrs(k, id)} ${extra}>${symbol ? ic(symbol, 16) : ''}${esc(label)}</button>`;
const iconBtn = (k, label, symbol, id = '') =>
  `<button type="button" class="op-ic" ${opAttrs(k, id)} aria-label="${esc(label)}" title="${esc(label)}">${ic(symbol, 17)}</button>`;
const filters = [
  ['all', 'Tüm teslimler', 'layers', () => true],
  ['late', 'Şubede geciken', 'clock-3', (t) => t.late],
  ['review', 'Onay bekleyen', 'clipboard-check', (t) => t.review],
  ['closed', 'Onaylanan', 'circle-check', (t) => t.status === 'closed'],
];
const actionNames = {
  accept: 'Kabul et',
  decline: 'Reddet',
  assign: 'Sorumluyu değiştir',
  reassign: 'Sorumluyu değiştir',
  submit: 'Teslim et',
  return: 'Düzeltme iste',
  close: 'Onayla ve kapat',
  cancel: 'İptal et',
  comment: 'Not ekle',
  note: 'Not ekle',
};
const actionIcons = {
  accept: 'check',
  decline: 'ban',
  submit: 'send',
  return: 'undo-2',
  close: 'circle-check',
  cancel: 'x',
  comment: 'message-circle',
  note: 'message-circle',
  assign: 'user-round-pen',
  reassign: 'user-round-pen',
};
let getState, revealUnit, getModel;
const live = (op) => op && getState()?.ops === op && S.ui.route === 'organization' && D().me === op.actor && canOperate();
const profile = (id, name) =>
  `<span class="op-av" aria-hidden="true">${
    photoImage(id) ||
    (isHostedDemo && demoProfile(id)?.avatar) ||
    esc(
      (name || '?')
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0])
        .join('')
        .toLocaleUpperCase('tr'),
    )
  }</span>`;
const unitBtn = (op, t) => op.branches.find((b) => b.id === t.target_id)?.unit;
const escapeDate = (t) => esc(t.dueLabel);
function demoBranches(op, m) {
  return op.directory.map((b) => {
    const unit = teamByTarget.get(b.id);
    const node = m.nodes.get(unit);
    const people = D()
      .members.filter((p) => p.status === 'active' && p.role !== 'Guest' && m.people.get(p.id)?.units.includes(unit))
      .map((p) => ({ id: p.id, name: p.name }));
    return {
      ...b,
      unit,
      name: node?.name || b.name,
      people,
      leadId: people.find((p) => p.id === node?.managerId)?.id || people[0]?.id,
    };
  });
}
const resetFilter = {
  q: '',
  branch: '',
  scopeIds: null,
  batch: '',
  owner: '',
  filter: 'all',
  tab: 'jobs',
  id: null,
  mobile: false,
};
export function prepareOps(s, m) {
  if (!canOperate()) return;
  if (!s.ops) {
    const op = (s.ops = {
      ...resetFilter,
      actor: D().me,
      ready: false,
      branches: [],
      jobs: [],
      directory: [],
      error: '',
      busy: false,
    });
    if (isHostedDemo) op.call = demoDispatch(op.actor, me().name);
    else op.erp = erpOperations(orgTaskAction);
    const params = new URLSearchParams(location.search);
    if (s.view === 'operations') {
      op.filter = filters.find((f) => f[0] === params.get('filter'))?.[0] || 'all';
      op.branch = [...teamByTarget].find(([, unit]) => unit === params.get('sube'))?.[0] || '';
      op.mobile = !!op.branch || op.filter === 'review';
      if (isHostedDemo && S.ui.params?.delivery) {
        Object.assign(op, { ...resetFilter, id: S.ui.params.delivery, mobile: true });
      }
    }
    if (isHostedDemo || s.view === 'operations') void refresh(op);
  }
  if (isHostedDemo && s.ops.ready) s.ops.branches = demoBranches(s.ops, m);
}
async function refresh(op) {
  if (!live(op) || op.busy) return;
  const n = (op.req = (op.req || 0) + 1);
  op.loading = true;
  op.error = '';
  try {
    if (isHostedDemo) {
      const [jobs, { sources }] = await Promise.all([op.call('operations'), op.call('directory')]);
      if (!live(op) || n !== op.req) return;
      op.jobs = jobs;
      op.directory = sources[0].targets;
      op.sourceId = sources[0].id;
    } else {
      const data = await op.erp.load();
      if (!live(op) || n !== op.req) return;
      Object.assign(op, data);
    }
    op.ready = true;
  } catch (e) {
    if (!live(op) || n !== op.req) return;
    op.error = e.message || 'Şube işleri yüklenemedi.';
    if (!isHostedDemo) {
      op.ready = false;
      op.jobs = [];
      op.branches = [];
    }
  } finally {
    if (live(op) && n === op.req) {
      op.loading = false;
      render();
    }
  }
}
function rows(op) {
  return op.jobs
    .map((job) => {
      const branch = op.branches.find((b) => b.id === job.target_id);
      const person = branch?.people?.find((p) => p.id === job.owner_id);
      return metric({ ...job, target_name: branch?.name || job.target_name, owner_name: person?.name || job.owner_name });
    })
    .sort(rank);
}
function scoped(op) {
  const q = orgKey(op.q);
  return rows(op).filter(
    (t) =>
      (!op.scopeIds || op.scopeIds.includes(t.target_id)) &&
      (!op.branch || op.branch === t.target_id) &&
      (!op.batch || op.batch === (t.batch_id || t.id)) &&
      (!op.owner || op.owner === t.owner_id) &&
      (!q || orgKey([t.title, t.target_name, t.owner_name, t.label].join(' ')).includes(q)),
  );
}
const filtered = (op, scope = scoped(op)) => scope.filter(filters.find((f) => f[0] === op.filter)[3]);
export function unitWork(m, u, op, person) {
  if (!op?.ready || !isHostedDemo) return [];
  if (person) return rows(op).filter((t) => t.owner_id === person.id);
  const descendants = new Set([u.id]);
  for (const id of descendants) for (const child of m.nodes.get(id)?.children || []) descendants.add(child);
  return rows(op).filter((t) => descendants.has(teamByTarget.get(t.target_id)));
}
export function opsBadge(m, u, s) {
  const jobs = unitWork(m, u, s.ops).filter((t) => !t.finished);
  if (!jobs.length) return '';
  const late = jobs.filter((j) => j.late).length,
    review = jobs.filter((j) => j.review).length;
  const label =
    [late ? late + ' geciken' : '', review ? review + ' onayda' : ''].filter(Boolean).join(' · ') ||
    jobs.length + ' şube işi';
  return `<button class="op-badge ${late ? 'red' : ''}" ${opAttrs('unit', u.id)} title="${esc(u.name)} teslimleri">${ic(late ? 'clock-3' : 'clipboard-check', 13)}${label}</button>`;
}
export function opsUnitPanel(m, u, s, p) {
  const jobs = unitWork(m, u, s.ops, p);
  if (!jobs.length) return '';
  return `<section class="op-peek"><div><strong>Şube teslimleri</strong><button ${opAttrs(p ? 'person' : 'unit', p?.id || u.id)}>Tümü (${jobs.length}) ${ic('arrow-up-right', 13)}</button></div>
  ${jobs
    .slice(0, 3)
    .map(
      (t) =>
        `<button ${opAttrs('peek', t.id)}><b>${esc(t.target_name)}</b><span>${esc(t.title)}</span><small class="${t.late ? 'red' : ''}">${esc(t.late ? t.dueLabel : t.label)}</small></button>`,
    )
    .join('')}</section>`;
}
export function opsLink(s) {
  if (!canOperate()) return '';
  const n = s.ops?.ready ? rows(s.ops).filter((t) => t.late).length : 0;
  return `<button class="og-send" data-a="opsOpen" aria-label="Şube takibi" title="Şube takibi">${ic('clipboard-check', 16)}<span>Şube takibi</span>${n ? `<b class="op-n">${n} geciken</b>` : ''}</button>`;
}
function options(entries, id) {
  return entries
    .map((b) => `<option value="${esc(b.id)}" ${b.id === id ? 'selected' : ''}>${esc(b.name)}</option>`)
    .join('');
}
function filterBar(op, scope) {
  return `<div class="op-filters">${filters
    .map(([id, name, icon, fn]) => {
      const count = scope.filter(fn).length;
      return `<button ${opAttrs('filter', id)} aria-pressed="${op.filter === id}" class="op-kpi ${id}"><i>${ic(icon, 20)}</i><span>${name}<b>${count}</b></span></button>`;
    })
    .join('')}</div>`;
}
const status = (t) => `<span class="op-state s-${esc(t.status)}">${esc(t.label)}</span>`;
function checkbar(t) {
  return t.total
    ? `<span class="op-meter"><b style="width:${(100 * t.done) / t.total}%"></b></span><small>${t.done} / ${t.total}</small>`
    : `<small>—</small>`;
}
function jobTable(op, items) {
  const showTitle = new Set(items.map((j) => j.batch_id || j.id)).size > 1;
  return `<div class="op-rows">
   <div class="op-labels"><span>Şube ve sorumlu</span><span>Aşama</span><span>Termin</span><span>Kontrol</span></div>
   ${items
     .map(
       (t) => `<button class="op-row" ${opAttrs('job', t.id)} aria-pressed="${op.id === t.id}">
     <span class="op-identity">${profile(t.owner_id, t.owner_name || t.target_name)}<span><b>${esc(t.target_name)}</b><small>${esc(t.owner_name || 'Atanmadı')}</small>${showTitle ? `<small title="${esc(t.title)}">${esc(t.title)}</small>` : ''}</span></span>
     <span>${status(t)}</span><span class="op-date ${t.late ? 'late' : ''}">${escapeDate(t)}<small>${t.late ? formatDay(t.due_on) : t.review ? t.waiting + ' onayda' : t.status === 'closed' ? 'Kapandı' : ''}</small></span>
     <span class="op-checks">${checkbar(t)}</span>${ic('chevron-right', 16)}
     </button>`,
     )
     .join('')}
  </div>`;
}
function batchTable(op, items) {
  return `<div class="op-batches">${batches(items)
    .map(
      (
        group,
      ) => `<button class="op-batch" ${opAttrs('batch', group.id)}><span><b>${esc(group.title)}</b><small>${formatTime(group.created)} · ${group.jobs.length} şube</small></span>
  <span><b>${group.closed} / ${group.jobs.length} onaylandı</b><small>${group.late} geciken · ${group.review} onayda</small></span>${ic('chevron-right', 17)}</button>`,
    )
    .join('')}</div>`;
}
function workload(op, m, p) {
  const tasks = m.people.get(p.id)?.tasks || [];
  const branch = rows(op).filter((t) => t.owner_id === p.id && t.branch);
  return {
    personal: tasks.length,
    branch: branch.length,
    late: tasks.filter(isOver).length + branch.filter((j) => j.late).length,
    total: tasks.length + branch.length,
  };
}
function peopleTable(op, m, items) {
  const people = op.branches
    .filter((b) => items.some((t) => t.target_id === b.id))
    .flatMap((b) => b.people.map((p) => ({ ...p, unit: b.name, ...workload(op, m, p) })));
  people.sort((a, b) => b.total - a.total);
  const max = Math.max(...people.map((p) => p.total), 1);
  return `<div class="op-load"><p>Açık kişisel görevler ve şubede işlem bekleyen işler birlikte sayılır. Merkeze teslim edilenler çalışan yükünden düşer.</p>
   ${people
     .map(
       (
         p,
       ) => `<button ${opAttrs('profile', p.id)}><span class="op-identity">${profile(p.id, p.name)}<span><b>${esc(p.name)}</b><small>${esc(p.unit)}</small></span></span>
   <span><span class="op-meter"><b style="width:${(100 * p.total) / max}%"></b></span><small>${p.personal} kişisel · ${p.branch} şube işi</small></span>
   <strong>${p.total} açık<small class="${p.late ? 'op-late' : ''}">${p.late ? p.late + ' geciken' : 'Gecikme yok'}</small></strong>${ic('chevron-right', 16)}</button>`,
     )
     .join('')}</div>`;
}
function insight(op, scope) {
  const waiting = scope.filter((j) => j.review).sort((a, b) => String(a.from).localeCompare(String(b.from)))[0];
  const late = scope.filter((j) => j.late).sort((a, b) => String(a.from).localeCompare(String(b.from)))[0];
  const rejected = scope.find((j) => j.status === 'declined' || j.status === 'returned');
  const line = (t, text, action, symbol) =>
    `<button ${opAttrs('job', t.id)}>${ic(symbol, 16)}<span><b>${esc(t.target_name)}</b> · ${esc(text)}</span><strong>${action} ${ic('arrow-right', 14)}</strong></button>`;
  return waiting || late || rejected
    ? `<div class="op-watch"><h3>${ic('radar', 17)} Öncelikli takip</h3>
  ${late ? line(late, (late.owner_name || 'Şube') + ' · ' + late.waiting + ' süredir ' + (late.status === 'pending' ? 'kabul bekliyor' : late.label.toLocaleLowerCase('tr')) + '.', 'Takip et', 'alarm-clock') : ''}
  ${waiting ? line(waiting, waiting.deliveryDays != null && waiting.deliveryDays <= 0 ? 'Zamanında teslim edildi. ' + waiting.waiting + ' süredir merkezde.' : waiting.waiting + ' süredir merkezde.', 'İncele', 'clipboard-check') : ''}
  ${rejected && rejected.id !== late?.id ? line(rejected, rejected.stage?.note || rejected.reason, 'Gözden geçir', 'undo-2') : ''}</div>`
    : '';
}
function desk(op, m, scope, items) {
  const groups = batches(scope);
  const single = groups.length === 1 && op.tab === 'jobs';
  const tabs = [['jobs', 'Teslimler'], ['batches', 'Dağıtımlar'], ...(isHostedDemo ? [['people', 'İş yükü']] : [])];
  return `<div class="op-work" data-keep="op-queue">
 <div class="op-ctrl">
  <label class="op-find">${ic('search', 16)}<input type="search" id="ops-query" data-in="opsSearch" placeholder="Şube, görev veya sorumlu ara" aria-label="Teslim ara" value="${esc(op.q)}"></label>
  <select data-in="opsBranch" aria-label="Şube filtresi"><option value="">Tüm şubeler</option>${options(op.branches, op.branch)}</select>
  ${op.batch || op.owner || op.branch || op.scopeIds || op.q ? btn('clear', 'Temizle', 'x', '', 'op-text') : ''}
 </div>
 ${filterBar(op, scope)}
 <section class="op-box">
 <div class="op-tabs">${tabs.map(([id, label]) => `<button ${opAttrs('tab', id)} aria-pressed="${op.tab === id}">${label}</button>`).join('')}
 ${op.batch ? btn('clear', 'Tüm dağıtımlar', 'x', '', 'op-text') : ''}</div>
 ${
   !items.length
     ? `<div class="op-zero">${ic('list-checks', 26)}<h3>Bu seçimde teslim yok</h3>${btn('clear', 'Tümünü göster', 'rotate-ccw')}</div>`
     : op.tab === 'people'
       ? peopleTable(op, m, items)
       : op.tab === 'batches'
         ? batchTable(op, items)
         : `
   ${
     single
       ? `<div class="op-group"><div><h3>${esc(groups[0].title)}</h3><span>${esc(groups[0].jobs[0].source_name)} · ${scope.length} şube</span></div>
    <div class="op-progress"><b>${groups[0].closed} / ${scope.length} onaylandı</b><span class="op-meter"><b style="width:${(100 * groups[0].closed) / scope.length}%"></b></span></div></div>`
       : ''
   }
   ${jobTable(op, items)}`
 }
 </section>
 ${op.tab === 'jobs' ? insight(op, items) : ''}
 </div>`;
}

const priorityName = { low: 'Düşük', normal: 'Normal', high: 'Yüksek', urgent: 'Acil' };
const active = (op) => live(op) && getState().view === 'operations';
const enabled = (op) => op.ready && !op.busy && !op.loading;
const mainActions = ['accept', 'submit', 'close', 'return', 'decline', 'cancel'];
const formNotes = {
  accept: 'İlk adımı veya planı yazın.',
  decline: 'Şubenin neden kabul edemediğini açıklayın.',
  submit: 'Sonucu ve varsa belge referansını yazın.',
  return: 'Eksik bilgileri ve beklenen düzeltmeyi yazın.',
  close: 'Onay notu ekleyebilirsiniz.',
  cancel: 'İptal gerekçesini yazın.',
  assign: 'Sorumlu değişikliğinin gerekçesini yazın.',
  reassign: 'Devir gerekçesini yazın.',
  note: 'Ekip için bir not yazın.',
  comment: 'Ekip için bir not yazın.',
};
function actionBtn(op, t, k, cls = '') {
  if (!allowed(t, k)) return '';
  const blocked = k === 'submit' && (t.done < t.total || t.needFile);
  const label = k === 'submit' && t.status === 'returned' ? 'Yeniden teslim et' : actionNames[k];
  return btn(k, label, actionIcons[k], t.id, cls, blocked || !enabled(op) ? 'disabled' : '');
}
function checks(op, t) {
  if (!t.total) return '';
  return `<section class="op-section"><div class="op-line"><h3>Kontrol listesi</h3><span class="op-checks">${checkbar(t)}</span></div>
    ${t.checklist
      .map(
        (item, i) => `<label class="op-check"><input type="checkbox" data-in="opsCheck" data-id="${esc(t.id)}" data-i="${i}"
      ${item.done ? 'checked' : ''} ${enabled(op) && allowed(t, 'check') ? '' : 'disabled'}><span>${esc(item.text)}</span></label>`,
      )
      .join('')}</section>`;
}
function files(op, t) {
  const canAdd = allowed(t, 'attach');
  if (!isHostedDemo || (!canAdd && !t.evidence?.length && !t.require_evidence)) return '';
  return `<section class="op-section"><div class="op-line"><h3>Kanıt dosyaları${t.require_evidence ? ' · Zorunlu' : ''}</h3>
      ${
        canAdd
          ? `<label class="op-btn op-add-file">${ic('paperclip', 15)} Dosya ekle<input type="file" id="op-file"
        accept="image/jpeg,image/png,application/pdf" data-in="opsFile" data-id="${esc(t.id)}" ${enabled(op) ? '' : 'disabled'}></label>`
          : ''
      }
    </div>
    ${(t.evidence || [])
      .map(
        (f) => `<div class="op-file">
      ${ic(f.type?.startsWith('image/') ? 'image' : 'file-text', 18)}
      <span><b>${esc(f.name)}</b><small>${Math.max(1, Math.ceil(f.size / 1024))} KB</small></span>
      ${f.type?.startsWith('image/') ? iconBtn('preview', 'Görseli aç', 'eye', f.id) : ''}
      ${iconBtn('download', 'Dosyayı indir', 'download', f.id)}
    </div>`,
      )
      .join('')}
    <p class="op-hint">${canAdd ? 'PNG, JPEG veya PDF · En fazla 5 MB. ' : ''}Dosyalar yalnızca bu tarayıcıda saklanır.</p></section>`;
}
function history(t) {
  return `<section class="op-section"><div class="op-line"><h3>İşlem geçmişi</h3><small>İstanbul saati</small></div>
    <ol class="op-log">${
      t.events
        .map(
          (e) => `<li>
      <div class="op-line"><b>${esc(historyName[e.action] || e.action)}</b><time>${formatTime(e.occurred_at)}</time></div>
      <small>${esc(e.actor_name || 'Sistem')}${e.owner_name && !e.actor_name?.includes(e.owner_name) ? ' · ' + esc(e.owner_name) : ''}</small>
      ${e.note ? `<p>${esc(e.note)}</p>` : ''}
    </li>`,
        )
        .join('') || '<li>Henüz işlem kaydı yok.</li>'
    }</ol></section>`;
}
function detail(op, t) {
  const unit = unitBtn(op, t);
  const listLink = btn('back', 'Teslimler', 'arrow-left', '', 'op-text op-back');
  const ownerInfo = `${profile(t.owner_id, t.owner_name)}<span><small>Şube sorumlusu</small><b>${esc(t.owner_name || 'Atanmadı')}</b></span>`;
  const blockMsg = [
    t.done < t.total ? 'açık kontrol maddelerini tamamlayın' : '',
    t.needFile ? 'kanıt dosyası ekleyin' : '',
  ].filter(Boolean);
  const primary = mainActions
    .map((k) =>
      actionBtn(op, t, k, ['accept', 'submit', 'close'].includes(k) ? 'op-primary' : k === 'cancel' ? 'op-danger' : ''),
    )
    .join('');
  const unitName = unit
    ? `<button class="op-unit" ${opAttrs('chartUnit', unit)}>${esc(t.target_name)} ${ic('arrow-up-right', 14)}</button>`
    : esc(t.target_name);
  return `<aside class="op-panel" tabindex="-1" data-keep="op-detail-${esc(t.id)}" aria-label="Teslim ayrıntıları" aria-busy="${op.busy}">
    <div class="op-panel-heading">
      ${listLink}
      <div class="op-line"><h2>${unitName}</h2>${status(t)}</div>
      <h3>${esc(t.title)}</h3>
      <div class="op-meta">${ic('calendar-days', 14)}<span class="${t.late ? 'op-late' : ''}">Termin ${formatDay(t.due_on)}${t.late ? ' · ' + escapeDate(t) : ''}</span>
        <span>${esc(priorityName[t.priority] || 'Normal')} öncelik</span>${t.restricted ? '<span>Kısıtlı erişim</span>' : ''}</div>
    </div>
    <div class="op-section">
      <div class="op-line">
        ${unit && t.owner_id ? `<button class="op-identity op-person" ${opAttrs('profile', t.owner_id)}>${ownerInfo}</button>` : `<div class="op-identity">${ownerInfo}</div>`}
        ${actionBtn(op, t, isHostedDemo ? 'assign' : 'reassign', 'op-text op-owner')}
      </div>
      <div class="op-summary ${t.late ? 'op-warning' : ''} ${t.review ? 'op-review' : ''}">
        <b>${t.finished ? esc(t.reason) : 'Sıradaki işlem · ' + esc(t.owner || 'Şube')}</b>
        <p>${t.finished ? formatTime(t.from) : esc(t.reason) + ' ' + esc(t.waiting) + ' geçti.'}</p>
      </div>
      ${t.status === 'submitted' && t.last?.note ? `<blockquote><b>Teslim notu</b><p>${esc(t.last.note)}</p></blockquote>` : ''}
      ${['declined', 'returned', 'cancelled'].includes(t.status) && t.stage?.note ? `<blockquote><b>Gerekçe</b><p>${esc(t.stage.note)}</p></blockquote>` : ''}
      ${primary ? `<div class="op-actions">${primary}</div>` : ''}
      ${allowed(t, 'submit') && blockMsg.length ? `<p class="op-hint">Teslim için ${blockMsg.join(' ve ')}.</p>` : ''}
    </div>
    ${op.problem ? `<div class="op-failure" role="alert">${esc(op.problem)}</div>` : ''}
    ${t.description ? `<details class="op-section op-desc" ${!t.total && !t.review ? 'open' : ''}><summary>Görev açıklaması</summary><p>${esc(t.description)}</p></details>` : ''}
    ${checks(op, t)}${files(op, t)}
    <div class="op-actions op-section">
      ${actionBtn(op, t, isHostedDemo ? 'comment' : 'note')}
      ${isHostedDemo ? btn('repeat', 'Yeniden ata', 'copy-plus', t.id, 'op-text', enabled(op) ? '' : 'disabled') : ''}
    </div>
    ${history(t)}
  </aside>`;
}

export function opsDesk(s, m) {
  if (!canOperate()) return '<p class="og-empty">Bu hesap şube takibine erişemiyor.</p>';
  const op = s.ops;
  const scope = op?.ready ? scoped(op) : [];
  const items = op?.ready ? filtered(op, scope) : [];
  const selected = items.find((t) => t.id === op?.id) || items[0];
  if (op) op.id = selected?.id || null;
  const showPanel = !!selected && op.tab === 'jobs';
  const message =
    op?.error ||
    (op?.partial ? 'Bazı kayıtlara ulaşılamadı. Sayılar ve CSV yalnızca yüklenebilen teslimleri kapsıyor.' : '');
  return `<section class="op-desk ${showPanel && op.mobile ? 'op-mobile-detail' : ''}" translate="no" aria-label="Şube takibi">
    <header class="op-top">
      <div class="op-title"><h1>Şube takibi</h1>${isHostedDemo ? '<span>Örnek alan</span>' : ''}</div>
      <div class="op-actions">
        ${btn('create', 'Şubelere görev ata', 'plus', '', 'op-primary', op?.busy || op?.loading || !op?.ready ? 'disabled' : '')}
        ${btn('refresh', op?.loading ? 'Yükleniyor…' : 'Yenile', 'refresh-cw', '', 'op-refresh', op?.busy || op?.loading ? 'disabled' : '')}
        ${btn('csv', 'CSV indir', 'download', '', 'op-csv', items.length && !op?.loading ? '' : 'disabled')}
      </div>
      <button class="op-link" ${opAttrs('chart')}>${ic('arrow-left', 14)}Şirket yapısı</button>
    </header>
    ${message ? `<div class="op-message" role="${op.error ? 'alert' : 'status'}">${ic('info', 16)}${esc(message)}</div>` : ''}
    ${
      op?.ready
        ? `<div class="op-layout ${showPanel ? '' : 'op-solo'}">
      ${desk(op, m, scope, items)}
      ${showPanel ? detail(op, selected) : ''}
    </div>`
        : `<div class="op-zero" role="status">${ic('building-2', 26)}${op?.loading ? 'Şube işleri yükleniyor…' : 'Şube işleri görüntülenemiyor.'}</div>`
    }
  </section>`;
}

function select(op, patch, focus) {
  Object.assign(op, { problem: '', mobile: false }, patch);
  render();
  if (focus) document.querySelector(focus)?.focus({ preventScroll: true });
}

async function save(op, t, action, payload = {}) {
  if (
    !active(op) ||
    !enabled(op) ||
    !allowed(t, action) ||
    op.id !== t.id ||
    !op.jobs.some((job) => job.id === t.id && job.version === t.version)
  )
    throw Error('Görev güncellendi. Listeyi yenileyip tekrar deneyin.');
  op.busy = true;
  op.problem = '';
  try {
    const updated = isHostedDemo
      ? action === 'attach'
        ? await addEvidence(op.actor, t, payload, op.call)
        : await op.call(action, { ...payload, id: t.id, version: t.version })
      : await op.erp.act(t, action, payload);
    if (!live(op)) return;
    op.jobs = op.jobs.map((job) => (job.id === t.id ? updated : job));
    if (op.owner && op.owner !== updated.owner_id) op.owner = '';
    if (!filtered(op).some((x) => x.id === t.id)) {
      op.filter = 'all';
      op.q = '';
    }
    toast(historyName[action] || 'Görev güncellendi.');
  } finally {
    op.busy = false;
    if (active(op)) render();
  }
}
function problem(op, t, error) {
  if (active(op) && op.id === t.id) {
    op.problem = error.message || 'İşlem tamamlanamadı.';
    render();
    document.querySelector('.op-panel [role="alert"]')?.scrollIntoView({ block: 'nearest' });
  }
}
function modal(title) {
  const dialog = document.createElement('dialog');
  dialog.id = 'op-decision';
  dialog.translate = false;
  dialog.setAttribute('aria-labelledby', 'op-decision-title');
  dialog.innerHTML = `<header><h2 id="op-decision-title">${esc(title)}</h2>
    <button class="op-ic" type="button" aria-label="Kapat">${ic('x', 18)}</button></header>`;
  dialog.querySelector('button').onclick = () => dialog.close();
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  for (const event of ['keydown', 'click']) dialog.addEventListener(event, (e) => e.stopPropagation());
  document.body.append(dialog);
  return dialog;
}
function decision(op, t, k) {
  const needsOwner = ['assign', 'reassign'].includes(k);
  const showOwners = needsOwner || (!isHostedDemo && k === 'accept');
  const people = isHostedDemo ? op.branches.find((b) => b.id === t.target_id)?.people || [] : t.eligible_owners || [];
  const alternatives = people.filter((p) => p.id !== t.owner_id);
  const required = !['accept', 'close'].includes(k);
  const label = actionNames[k];
  const dialog = modal(label);
  const form = document.createElement('form');
  form.innerHTML = `<p><b>${esc(t.target_name)}</b> · ${esc(t.title)}</p>
    ${
      showOwners
        ? `<label>${needsOwner ? 'Yeni sorumlu' : 'Sorumlu'}
      <select name="owner_id" ${needsOwner ? 'required' : ''}>
        <option value="">${needsOwner ? 'Kişi seçin' : 'Kendim üstleniyorum'}</option>${options(alternatives, '')}
      </select>
      ${needsOwner && !alternatives.length ? '<small>Uygun başka sorumlu bulunamadı.</small>' : ''}</label>`
        : ''
    }
    <label>${k === 'submit' ? 'Teslim notu' : k === 'comment' || k === 'note' ? 'Not' : 'Açıklama'}${required ? ' *' : ' (isteğe bağlı)'}
      <textarea name="note" maxlength="5000" rows="4" placeholder="${formNotes[k]}" ${required ? 'required' : ''}></textarea></label>
    <p role="alert" hidden></p>
    <footer><button type="button" class="op-btn">Vazgeç</button>
      <button class="op-btn op-primary" type="submit" ${needsOwner && !alternatives.length ? 'disabled' : ''}>${ic(actionIcons[k], 16)}${label}</button></footer>`;
  dialog.append(form);
  form.querySelector('[type=button]').onclick = () => dialog.close();
  const message = form.querySelector('[role=alert]');
  const field = form.elements.note;
  dialog.oncancel = (e) => {
    if (op.busy) e.preventDefault();
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (op.busy) return;
    const data = { note: field.value.trim() };
    const owner = alternatives.find((p) => p.id === form.elements.owner_id?.value);
    if (owner) {
      data.owner_id = owner.id;
      if (isHostedDemo) data.owner_name = owner.name;
    }
    if ((required && !data.note) || (needsOwner && !owner)) {
      message.textContent = 'Gerekli alanları doldurun.';
      message.hidden = false;
      return;
    }
    dialog.inert = true;
    try {
      await save(op, t, k, data);
      dialog.close();
    } catch (error) {
      dialog.inert = false;
      message.hidden = false;
      message.textContent = error.message || 'İşlem kaydedilemedi.';
    }
  };
  dialog.showModal();
  (form.elements.owner_id || field).focus();
}
async function showFile(op, t, k, id) {
  if (!isHostedDemo || !t?.evidence?.some((f) => f.id === id)) return;
  try {
    if (k === 'download') return await downloadEvidence(op.actor, t, id);
    const blob = await evidencePreview(op.actor, t, id);
    if (!active(op) || op.id !== t.id) return;
    const file = t.evidence.find((f) => f.id === id);
    const dialog = modal(file.name);
    const image = document.createElement('img');
    image.alt = file.name;
    image.src = URL.createObjectURL(blob);
    dialog.append(image);
    dialog.addEventListener('close', () => URL.revokeObjectURL(image.src), { once: true });
    dialog.showModal();
  } catch (error) {
    problem(op, t, error);
  }
}
function csv(op) {
  const list = filtered(op);
  if (!list.length) return;
  const link = document.createElement('a');
  const href = URL.createObjectURL(new Blob([toCsv(list)], { type: 'text/csv;charset=utf-8' }));
  link.href = href;
  link.download = 'sube-teslimleri.csv';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
async function create(op, template) {
  if (!isHostedDemo) {
    await A.branchDispatch();
    const dialog = document.getElementById('org-routing');
    if (dialog)
      dialog.addEventListener(
        'close',
        () => {
          if (active(op)) void refresh(op);
        },
        { once: true },
      );
    return;
  }
  openOpsCreate({
    branches: op.branches,
    sourceId: op.sourceId,
    preselect: template?.target_id || op.branch,
    template,
    call: (...args) => {
      if (!active(op)) throw Error('Oturum değişti. Görev formunu yeniden açın.');
      return op.call(...args);
    },
    onCreated: (jobs) => {
      if (!active(op)) return;
      const ids = new Set(jobs.map((t) => t.id));
      op.jobs = [...jobs, ...op.jobs.filter((t) => !ids.has(t.id))];
      select(op, { ...resetFilter, batch: jobs[0].batch_id, id: jobs[0].id });
      toast(jobs.length + ' şubeye görev atandı.');
    },
  });
}
export function registerOps(getCurrent, update, reveal, modelFn) {
  getState = getCurrent;
  revealUnit = reveal;
  getModel = modelFn;
  const navigate = (view) =>
    update({ view, panel: false, person: null, menu: false, find: false, more: null, q: '', viewport: null });
  A.opsOpen = () => {
    if (!canOperate()) return;
    if (S.ui.route !== 'organization' || !getCurrent()) return go('organization', { panel: 'operations' });
    navigate('operations');
    const op = getCurrent()?.ops;
    if (live(op) && !op.ready && !op.loading) void refresh(op);
  };
  A.ops = (el) => {
    const { k, id } = el.dataset;
    const s = getCurrent(),
      op = s?.ops;
    if (!live(op) || op.busy) return;
    if (k === 'chart') return navigate('chart');
    if (k === 'refresh') {
      op.problem = '';
      void refresh(op);
      return render();
    }
    if (!op.ready) return;
    const t = rows(op).find((t) => t.id === op.id);
    switch (k) {
      case 'unit':
      case 'person':
      case 'peek': {
        const m = getModel(s);
        const u = m.nodes.get(id);
        const person = m.people.get(id);
        const jobs =
          k === 'peek' ? op.jobs.filter((t) => t.id === id) : unitWork(m, u || m.root, op, k === 'person' ? person : null);
        const ids = [...new Set(jobs.map((job) => job.target_id))];
        const patch = { ...resetFilter };
        if (k === 'person') patch.owner = id;
        if (k === 'peek') {
          patch.id = id;
          patch.mobile = true;
        }
        if (k === 'unit' && ids.length === 1) patch.branch = ids[0];
        if (k === 'unit' && ids.length > 1 && ids.length < op.branches.length) patch.scopeIds = ids;
        Object.assign(op, patch);
        return navigate('operations');
      }
      case 'profile': {
        const p = getModel(s).people.get(id);
        if (p) A.employeeCard({ dataset: { id } });
        return;
      }
      case 'chartUnit':
        return revealUnit(id, null, 'staff', 'chart');
      case 'back':
        return select(op, { mobile: false }, '.op-row[aria-pressed=true]');
      case 'filter':
        return select(op, { filter: id, tab: 'jobs', id: null });
      case 'tab':
        return select(op, { tab: id });
      case 'branch':
        return select(op, { branch: id, scopeIds: null, id: null });
      case 'clear':
        return select(op, { ...resetFilter });
      case 'batch':
        return select(op, { tab: 'jobs', batch: id, id: null });
      case 'job':
        return select(op, { id, tab: 'jobs', mobile: true }, '.op-panel');
      case 'csv':
        return csv(op);
      case 'create':
        return create(op);
      case 'repeat':
        return create(op, t);
      case 'download':
      case 'preview':
        return showFile(op, t, k, id);
      default:
        if (t && id === t.id && Object.hasOwn(actionNames, k) && allowed(t, k) && enabled(op)) decision(op, t, k);
    }
  };
  IN.opsSearch = (el) => {
    const op = getCurrent()?.ops;
    if (active(op)) select(op, { q: el.value, id: null });
  };
  IN.opsBranch = (el) => {
    const op = getCurrent()?.ops;
    if (active(op)) select(op, { branch: el.value, scopeIds: null, id: null });
  };
  IN.opsCheck = (el) => {
    const op = getCurrent()?.ops;
    if (!isHostedDemo || !active(op)) return;
    const t = op.jobs.find((job) => job.id === el.dataset.id);
    if (t && allowed(t, 'check'))
      void save(op, t, 'check', { index: Number(el.dataset.i), done: el.checked }).catch((error) => problem(op, t, error));
  };
  IN.opsFile = (el) => {
    const op = getCurrent()?.ops;
    if (!isHostedDemo || !active(op)) return;
    const t = op.jobs.find((job) => job.id === el.dataset.id),
      file = el.files?.[0];
    if (file && allowed(t, 'attach')) void save(op, t, 'attach', file).catch((error) => problem(op, t, error));
  };
}
