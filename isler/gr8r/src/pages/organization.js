import { operationTasks, currentOperations } from '../features/operations-state.js';
import { overdue, taskTotals } from '../features/operations-context.mjs';
import { registerEmployeeCards } from '../features/employee-card.js';
import {
  registerOps,
  unitWork,
  prepareOps,
  opsDesk,
  opsBadge,
  opsUnitPanel,
  opsLink,
  canOperate,
} from '../features/ops-desk.js';
import { applyOrgAssignments, openAssignment } from '../features/org-assignment.js';
import { peopleDirectory } from '../features/org-people.js';
import { mountOrgDrag } from '../features/org-drag.js';
import { orderModel, moveButtons, reorder, undoPlacement, placeDialog } from '../features/org-place.js';
import './company.css';
import { demoProfile } from '../features/org-profiles.js';
import { orgLayout, mountOrgCanvas } from '../features/org-canvas.js';
import { openOrgEdit, applyOrgEdits } from '../features/org-edits.js';
import { A, IN } from '../actions/actions.js';
import { D, S, canManageDemo, me, mem, visibleProjects, canSee, isOver } from '../core/store.js';
import { esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { photoImage } from '../features/profile-photo-cache.js';
import { render, go } from '../shell/render.js';
import { demoOwner, isMemberDemo, isHostedDemo, hostedDemoSnapshot, personTeams } from '../data/member-demo.js';
import { loadOrgData } from '../features/org-data.js';
import { orgKey, orgModel, assignProject } from '../features/org-model.js';
import './organization.css';

const roles = {
  Admin: 'Yönetici',
  Guest: 'İzleyici',
  Owner: 'Hesap sahibi',
  Member: 'Üye',
  CEO: 'CEO',
  HR: 'İnsan kaynakları',
  GENERAL_MANAGER: 'Genel müdür',
  BRANCH_MANAGER: 'Şube müdürü',
  FRANCHISE_SALES: 'Franchise satış',
  FINANCE: 'Finans',
  CRM_AGENT: 'CRM',
  OPERATIONS: 'Operasyon',
  INSPECTION_TECHNICIAN: 'Ekspertiz uzmanı',
  RECEPTION_STAFF: 'Karşılama',
  AUDITOR:'Denetçi',MARKETING:'Pazarlama',SUPPORT_AGENT:'Destek çalışanı',ACADEMY_MANAGER:'Akademi yöneticisi',
};
const rights = {
  view: 'Görüntüleme',
  dispatch: 'Görev yönlendirme',
  manage: 'Yönetim',
};
const role = (p) => roles[p.role] || p.role || 'Çalışan';
const kind = (u) =>
  ({
    headquarters: 'Genel merkez',
    branch: 'Şube',
    department: 'Departman',
    team: 'Ekip',
    root: 'Organizasyon',
    other: 'Gruplanmamış',
  })[u.kind] || 'Birim';
const icon = (u) =>
  ({
    hq: 'building-2',
    branch: 'map-pin',
    franchise: 'store',
    finance: 'wallet',
    hr: 'users',
    reviews: 'messages-square',
    complaints: 'headset',
  })[u.id] ||
  {
    branch: 'map-pin',
    root: 'network',
    headquarters: 'building-2',
    team: 'users',
  }[u.kind] ||
  'briefcase';
const color = (u) =>
  ({
    branch: 'teal',
    franchise: 'violet',
    finance: 'green',
    hr: 'blue',
    reviews: 'orange',
    complaints: 'rose',
  })[u.id] || (u.kind === 'branch' ? 'teal' : 'blue');
const tile = (u) => `<span class="og-icon" style="--tone:var(--${color(u)})">${ic(icon(u), 18)}</span>`;
const personLabel = (m, p) => p.units.map((id) => m.nodes.get(id).name).join(' · ');
const projectFor = (p) => assignProject(p, me(), mem(p?.accountId), visibleProjects().filter(canSee));
const metrics = [
  ['tasks', 'Açık'],
  ['late', 'Geciken'],
  ['review', 'İncelemede'],
];
const isDemo = new URLSearchParams(location.search).has('demo');
const mayEdit = () => isHostedDemo && canManageDemo();
const sampleUnits = [
  ['hq', null, 'OTOTR Genel Merkez', 'yonetici', 'Şubelerin ve merkez departmanlarının çalışmalarını koordine eder.'],
  ['finance', 'hq', 'Finans', 'finance', 'Şube tahsilatlarını, mutabakatları ve dönem sonu raporlarını takip eder.'],
  [
    'franchise',
    'hq',
    'Franchise',
    'franchise',
    'Şube açılışlarını, saha operasyonlarını ve şubelere iletilen görevleri yönetir.',
  ],
  [
    'branch',
    'franchise',
    'Örnek Şube',
    'worker',
    'Ekspertiz hizmetlerini yürütür ve merkezden gelen görevlerin teslimini takip eder.',
  ],
  ['nilufer', 'franchise', 'Nilüfer Şubesi', 'nilufer', 'Nilüfer şubesinin ekspertiz, kalite ve teslim kontrolleri.'],
  ['gebze', 'franchise', 'Gebze Şubesi', 'gebze', 'Gebze şubesinin ekspertiz, kalite ve teslim kontrolleri.'],
  [
    'osmangazi',
    'franchise',
    'Osmangazi Şubesi',
    'osmangazi',
    'Osmangazi şubesinin ekspertiz kayıtlarını ve şube teslimlerini yönetir.',
  ],
  ['hr', 'hq', 'İnsan Kaynakları', 'hr', 'İşe alım, eğitim ve çalışanların gelişim süreçlerini yönetir.'],
  ['sales', 'hq', 'Satış', 'sales', 'Satış fırsatlarını, müşteri temaslarını ve teklif süreçlerini yönetir.'],
  ['marketing', 'hq', 'Pazarlama', 'marketing', 'Pazarlama planını, içerik hazırlığını ve kanal takibini yönetir.'],
  [
    'reviews',
    'hq',
    'Müşteri Deneyimi',
    'reviews',
    'Müşteri yorumlarını değerlendirir ve şikâyetlerin doğru ekibe ulaşmasını sağlar.',
  ],
  [
    'complaints',
    'reviews',
    'Müşteri Şikâyetleri',
    'complaints',
    'Müşterilerin bildirdiği sorunları inceleyip çözüm sürecini şubelerle takip eder.',
  ],
];
const sampleManagers = {
  'demo-coord': 'demo-yonetici',
  'demo-nilufer': 'demo-franchise',
  'demo-gebze': 'demo-franchise',
  'demo-osmangazi': 'demo-franchise',
  'demo-tech-nilufer': 'demo-nilufer',
  'demo-tech-gebze': 'demo-gebze',
  'demo-tech-osmangazi': 'demo-osmangazi',
  'demo-tech-branch': 'demo-worker',
  'demo-worker': 'demo-franchise',
  'demo-viewer': 'demo-worker',
  'demo-complaints': 'demo-reviews',
};
const position = (p) => (isHostedDemo && demoProfile(p.id)?.title) || role(p);

function demoSnapshot() {
  const units = (D().teams || []).map((t) => {
    const config = isHostedDemo && sampleUnits.find(([id]) => id === t.id);
    return {
      id: t.id,
      name: config?.[2] || t.name,
      kind: t.kind || 'team',
      parentId: config?.[1] || null,
      managerId: config ? 'demo-' + config[3] : null,
      description: config?.[4] || '',
    };
  });
  if (isHostedDemo) {
    const index = (id) => sampleUnits.findIndex(([key]) => key === id);
    units.sort((a, b) => index(a.id) - index(b.id));
  }
  const example = isHostedDemo ? new Map(hostedDemoSnapshot.people.map((p) => [p.id, p])) : new Map();
  const people = D()
    .members.filter((p) => p.status === 'active' && (!isMemberDemo || isHostedDemo || p.id !== demoOwner))
    .map((p) => ({
      id: p.id,
      accountId: p.id,
      name: p.name,
      role: p.role,
      managerId: isHostedDemo ? sampleManagers[p.id] || example.get(p.id)?.managerId : null,
      units: personTeams(p).map((id) => ({ id })),
    }));
  // Never keep a stale leader on the card after a team membership change.
  for (const u of units) {
    if (!people.some((p) => p.id === u.managerId && p.units.some((link) => link.id === u.id))) u.managerId = null;
  }
  const snapshot = applyOrgEdits({
    source: 'demo',
    units,
    people,
    branches: [],
  });
  // Keep default reporting lines aligned with explicit department moves.
  const managers = new Map(snapshot.units.map((u) => [u.id, u.managerId]));
  for (const unit of snapshot.units) {
    const lead = snapshot.people.find((p) => p.id === unit.managerId && p.units[0]?.id === unit.id);
    if (lead && unit.parentId) {
      const next = managers.get(unit.parentId);
      if (next && next !== lead.id) lead.managerId = next;
    }
  }
  return applyOrgAssignments(snapshot);
}
// Keep directory records only while this route and identity are active.
// A slower request cannot replace a newer account's directory.
let current = null;
let directOpened = false;
export function clearOrganization() {
  current?.cleanup?.();
  current = null;
}
function start() {
  current?.cleanup?.();
  const s = (current = {
    owner: D().me,
    view: 'chart',
    q: '',
    folded: new Set(),
    staffQ: '',
    panel: false,
    selected: null,
    person: null,
    tab: 'staff',
    data: null,
    lastRead:0,
    loading:false,
  });
  const panel = S.ui.params?.panel || new URLSearchParams(location.search).get('panel');
  if (panel === 'people') s.view = 'people';
  if (panel === 'operations' && canOperate()) s.view = 'operations';
  if (!isDemo)void refreshOrganization({force:true});
  return s;
}

export async function refreshOrganization({force=false}={}){
  if(isDemo)return false;
  const s=current;
  if(!s||s.owner!==D().me||S.ui.contextReloading)return false;
  if(S.ui.route!=='organization'){s.lastRead=0;return false;}
  if(s.loading||(!force&&(document.hidden||Date.now()-s.lastRead<10000)))return false;
  s.loading=true;
  try{
    const data=await loadOrgData();
    if(current!==s||s.owner!==D().me||S.ui.route!=='organization'||S.ui.contextReloading)return false;
    const clearRestricted=data.source!=='hr'&&(s.data?.source==='hr'||s.view==='people');
    const changed=JSON.stringify(data)!==JSON.stringify(s.data);s.data=data;s.lastRead=Date.now();
    if(clearRestricted)Object.assign(s,clean,{panel:false,selected:null,view:'chart'});
    if(changed)render();return true;
  }finally{s.loading=false;}
}

function getModel(s) {
  S.ui.organizationScope=currentOperations();
  const ids = new Set(
    visibleProjects()
      .filter(canSee)
      .map((p) => p.id),
  );
  const m = orgModel(
    isDemo ? demoSnapshot() : s.data,
    operationTasks().filter((t) => ids.has(t.project)),
    overdue,
    new Set(
      D()
        .members.filter((m) => m.status === 'active')
        .map((m) => m.id),
    ),
  );
  for (const person of m.people.values()) person.position = position(person);
  return orderModel(m, s);
}
function avatar(p) {
  const uploaded = photoImage(p.accountId || p.id);
  if (uploaded) return `<span class="og-avatar" aria-hidden="true">${uploaded}</span>`;
  const pic = isHostedDemo && demoProfile(p.id)?.avatar;
  if (pic) return `<span class="og-avatar" aria-hidden="true">${pic}</span>`;
  const parts = p.name.split(/\s+/).filter((n) => n !== 'Demo');
  const initials = parts
    .slice(0, 2)
    .map((word) => word.slice(0, 1))
    .join('')
    .toLocaleUpperCase('tr');
  const index = [...p.name].reduce((n, c) => n + c.codePointAt(0), 0) % 6;
  return `<span class="og-avatar" aria-hidden="true" style="--tone:var(--${['teal', 'violet', 'blue', 'green', 'rose', 'orange'][index]})">${esc(initials || '•')}</span>`;
}
const outside = (u) => u.staff.size > 0 && u.outside === u.staff.size;
const openLabel = (u) => (outside(u) ? 'Kapsam dışı' : u.tasks.length + (u.outside ? ' görünür iş' : ' açık'));
function orgButton(action, title, symbol, id = '', extra = '') {
  return `<button class="og-action ${extra}" aria-label="${esc(title)}" title="${esc(title)}" data-a="${action}" data-id="${esc(id)}">${ic(symbol, 18)}</button>`;
}
function unitCard(m, item, geom, mine) {
  const { x, y, node: u } = item;
  const id = esc(u.id),
    manager = m.people.get(u.managerId),
    root = u === m.root;
  const selected = current.selected === u.id,
    folded = current.folded.has(u.id);
  const count = u.children.length;
  const badge = opsBadge(m, u, current);
  const deputies = (u.deputyIds || []).map((id) => m.people.get(id)).filter(Boolean);
  const tag = mine === u.id ? '<span class="og-flag">Birimim</span>' : '';
  const isEditable = mayEdit() && !['other', 'root'].includes(u.kind);
  const stats = m.restricted
    ? esc(rights[u.permission] || 'Birim')
    : `<span title="Alt birimler dahil">${ic('users', 14)}${u.staff.size} çalışan</span><span title="Çalışanlara atanmış açık proje görevleri">${ic('list-checks', 14)}${badge && !outside(u) && !u.outside ? u.tasks.length + ' proje işi' : openLabel(u)}</span>${u.late.length ? `<span class="og-late">${u.late.length} geciken</span>` : ''}`;
  return `<article class="og-card ${root ? 'og-main' : ''} ${selected ? 'og-sel' : ''} ${geom.trail.has(u.id) ? 'og-path' : ''} ${current.more === u.id ? 'og-pop' : ''}" data-id="${id}" style="left:${x}px;top:${y}px">
    ${tag}
    ${!root ? orgButton('orgMove', u.name + ' kartını taşı', 'grip-vertical', u.id, 'og-handle') : ''}
    ${deputies.length ? `<button class="og-deputy" data-a="employeeCard" data-id="${esc(deputies[0].id)}" title="Yönetici yardımcısı · ${esc(deputies.map((p) => p.name).join(', '))}">${avatar(deputies[0])}${deputies.length > 1 ? '+' + (deputies.length - 1) : ''}</button>` : ''}
    <div class="og-face">
    <button class="og-name" data-a="orgSelect" data-id="${id}" aria-label="${esc(u.name)} ayrıntıları" aria-pressed="${selected}">${ic(root ? 'building-2' : u.kind === 'branch' ? 'map-pin' : 'grip-vertical', 16)}<b title="${esc(u.name)}">${esc(u.name)}</b></button>
    <button class="og-lead" data-a="${manager ? 'employeeCard' : 'orgSelect'}" data-id="${esc(manager?.id || u.id)}" data-key="lead-${id}" title="${esc(manager ? manager.name + ' · Çalışan profilini aç' : u.name + ' ayrıntıları')}">
      ${manager ? avatar(manager) : tile(u)}
      <span class="og-copy"><b>${esc(manager?.name || (m.restricted ? kind(u) : 'Yönetici belirtilmedi'))}</b>
        <small>${esc(manager ? position(manager) : m.restricted ? 'Görev birimi' : kind(u))}</small></span>
    </button>
    <button class="og-meta" data-a="orgSelect" data-id="${id}" aria-label="${esc(u.name)} birim ayrıntıları">${stats}</button></div>
    ${orgButton('orgMore', u.name + ' işlemleri', 'ellipsis', u.id, 'og-dots')}
    ${
      count
        ? `<button class="og-children" data-a="orgFold" data-id="${id}" aria-expanded="${!folded}">${count} alt birim ${ic(folded ? 'chevron-down' : 'chevron-up', 15)}</button>`
        : `<span class="og-children og-end">Alt birim yok</span>`
    }
    ${badge}
    ${isEditable ? orgButton('orgAdd', u.name + ' altına departman ekle', 'plus', u.id, 'og-insert') : ''}
    ${
      current.more === u.id
        ? `<div class="og-context">
    <button data-a="orgSelect" data-id="${id}">${ic('users', 16)} Birim ayrıntıları</button>
    ${!root ? `<button data-a="orgMove" data-id="${id}">${ic('move', 16)} Kartı taşı</button>` : ''}
    ${isEditable ? `<button data-a="orgAssign" data-k="add" data-id="${id}">${ic('user-round-plus', 16)} Personeli yönet</button>` : ''}
    ${!m.restricted ? `<button data-a="orgJobs"  data-id="${id}">${ic('list-checks', 16)} Görevleri aç</button>` : ''}
    ${
      isEditable
        ? `<button data-a="orgEdit" data-id="${id}">${ic('pencil', 16)} Birimi düzenle</button>
    <button data-a="orgAdd" data-id="${id}">${ic('plus', 16)} Alt birim ekle</button>`
        : ''
    }</div>`
        : ''
    }
    </article>`;
}
function currentCard(m, s) {
  const selected = m.nodes.get(s.selected);
  const lead = m.people.get(selected.managerId);
  return `<button class="og-current" data-a="orgCurrent" aria-label="${esc(selected.name)} ayrıntıları">${lead ? avatar(lead) : tile(selected)} <span>${esc(selected.name)}</span>${ic('chevrons-up', 16)}</button>`;
}
function chart(m, mine) {
  const s = current;
  const trial = mayEdit() && new URLSearchParams(location.search).get('altBirim') === 'dene';
  const tip = trial ? 'Alt birim için ortaya, sıralamak için kenara bırakın' : 'Sıralamak için kartı sürükleyin';
  const geom = orgLayout(m, s, matchMedia('(max-width: 680px)').matches, matchMedia('(max-height: 960px)').matches);
  queueMicrotask(() => {
    const board = document.querySelector('.org-page .og-board');
    if (current !== s || !board) return;
    s.cleanup?.();
    const unmount = mountOrgCanvas(board, geom, s);
    const release = mountOrgDrag(board, geom, s, {
      canReparent: mayEdit(),
      trial,
      people: mayEdit() ? m.people : null,
      onTransfer: (personId, unitId) => assignPerson({ personId, unitId, mode: 'move' }),
      onReorder: (id, to, side) => reorder(s, m, id, to, side, moved),
      onReparent: (id, parentId) => placeDialog(s, m, id, parentId, moved),
    });
    if (s.moveFrom && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      for (const el of board.querySelectorAll('.og-card')) {
        const before = s.moveFrom.get(el.dataset.id);
        if (!before) continue;
        const now = el.getBoundingClientRect(),
          x = (before.left - now.left) / s.scale,
          y = (before.top - now.top) / s.scale;
        if (Math.hypot(x, y) > 2)
          el.animate([{ transform: `translate(${x}px,${y}px)` }, { transform: 'translate(0,0)' }], {
            duration: 240,
            easing: 'cubic-bezier(.22,.65,.32,1)',
          });
      }
    }
    s.moveFrom = null;
    s.cleanup = () => {
      release();
      unmount();
    };
  });
  return `<div class="og-board ${geom.mobile ? 'og-vertical' : ''}" tabindex="0" aria-label="Organizasyon ağacı. Sürükleyerek veya yön tuşlarıyla gezinin.">
    <div class="og-stage" style="width:${geom.width}px;height:${geom.height}px;--cw:${geom.cardWidth}px;--ch:${geom.cardHeight}px;">
    <svg class="og-lines" width="${geom.width}" height="${geom.height}" aria-hidden="true">${geom.lines}</svg>
    ${[...geom.positions.values()].map((item) => unitCard(m, item, geom, mine)).join('')}
    </div></div>
    <div class="og-dock">
    ${moveButtons(s) || (!s.panel ? '<div class="og-drag-tip">' + ic('grip-vertical', 16) + tip + '</div>' : '')}
    <div class="og-zoom">
      ${mine || isHostedDemo ? `<button class="og-me" data-a="orgMe" aria-label="${mine ? 'Beni bul' : 'Merkezi bul'}" title="${mine ? 'Beni bul' : 'Merkezi bul'}">${ic('locate-fixed', 16)}<span>${mine ? 'Beni bul' : 'Merkezi bul'}</span></button>` : ''}
      ${orgButton('orgZoom', 'Uzaklaştır', 'minus', 'out')}
      <button data-a="orgZoom" data-id="reset" aria-label="Ölçeği sıfırla" class="og-pct">100%</button>
      ${orgButton('orgZoom', 'Yakınlaştır', 'plus', 'in')}
      ${orgButton('orgHome', 'Tüm birimleri sığdır', 'scan')}
    </div>
    ${currentCard(m, s)}
    </div>`;
}
function row(m, u) {
  return `<button class="og-row og-unit" style="--indent:${Math.min(u.depth, 5)}" data-a="orgSelect" data-id="${esc(u.id)}" aria-pressed="${current.selected === u.id}">
    ${tile(u)}<span class="og-copy"><b>${esc(u.name)}</b><small>${esc(u.path?.join(' / ') || kind(u))}</small></span>
    ${m.restricted ? `<small>${rights[u.permission] || ''}</small>` : `<span>${u.staff.size} kişi</span><span>${openLabel(u)}</span>`}${ic('chevron-right', 14)}</button>`;
}
function personRow(m, p, caption = '', inPanel = false) {
  const draggable = inPanel && mayEdit() && current.view === 'chart';
  return `<button class="og-row og-person" data-a="orgPerson" data-id="${esc(p.id)}" ${draggable ? 'data-og-staff title="Çalışanı birim kartına sürükleyin veya profilini açın"' : ''}>${draggable ? '<span class="og-staff-grip">' + ic('grip-vertical', 15) + '</span>' : ''}${avatar(p)}
    <span class="og-copy"><b>${esc(p.name)}</b><small>${esc(caption || personLabel(m, p))}</small></span>
    ${p.tasks.length ? `<span class="og-num" title="Açık görev">${p.tasks.length}</span>` : ''}${ic('chevron-right', 14)}</button>`;
}
function list(m, q) {
  const units = m.order.filter((u) => !q || orgKey(u.name).includes(q));
  const people = q
    ? [...m.people.values()].filter((p) =>
        orgKey([p.name, position(p), role(p), personLabel(m, p)].join(' ')).includes(q),
      )
    : [];
  return `<div class="og-list">
    ${q ? `<div class="og-tools"><span role="status">${people.length + units.length} sonuç</span><button data-a="orgReset">${ic('x', 14)}Aramayı temizle</button></div>` : ''}
    ${units.length ? units.map((u) => row(m, u)).join('') : ''}
    ${people.length ? `<h3>Çalışanlar</h3>${people.map((p) => personRow(m, p)).join('')}` : ''}
    ${!people.length && !units.length ? '<p class="og-empty">Eşleşme bulunamadı. Birim veya çalışan adıyla tekrar deneyin.</p>' : ''}</div>`;
}
function reporting(m) {
  const managers = [...m.people.values()].filter((p) => p.reports.length);
  return `<div class="og-list og-reporting">
    <div class="og-tools"><span>${ic('users', 16)} ${managers.length} yönetici</span>
    <span>${isDemo ? 'Örnek bağlılıklar' : 'İK kayıtları'}</span></div>
    ${
      managers
        .map((manager) => {
          const team = manager.reports.map((id) => m.people.get(id));
          const visible = team.filter((p) => p.inScope);
          const tasks = visible.flatMap((p) => p.tasks);
          return `<section class="og-report">
        ${personRow(m, manager, manager.reports.length + ' doğrudan bağlı çalışan')}
        <div class="og-report-meta">${visible.length ? `${visible.length} çalışanda ${tasks.length} açık · ${tasks.filter(isOver).length} geciken` : 'Görevler kapsam dışında'}</div>
        <div class="og-reports">${team.map((p) => personRow(m, p)).join('')}</div>
        </section>`;
        })
        .join('') || '<p class="og-empty">Görüntülenebilen yönetici bağlantısı yok.</p>'
    }
    <div class="og-note">${ic('info', 14)}Özet yalnızca doğrudan bağlı çalışanları kapsar. Yöneticiye ait işler kendi kartında gösterilir.</div>
    </div>`;
}
function taskList(tasks, empty) {
  return `<div class="og-tasks">${
    tasks
      .map(
        (t) => `<button class="og-row" data-a="openTask" data-id="${esc(t.id)}">
    ${ic('circle', 14)}<span class="og-copy"><b>${esc(t.title)}</b><small class="${isOver(t) ? 'og-late' : ''}">${esc(t.key)}${t.due ? ' · ' + esc(t.due.split('-').reverse().join('.')) : ''}</small></span>${ic('chevron-right', 14)}</button>`,
      )
      .join('') || `<p class="og-empty">${empty}</p>`
  }</div>`;
}
function staff(m, u, manager) {
  const q = orgKey(current.staffQ);
  const persons = [...u.staff]
    .map((id) => m.people.get(id))
    .filter((p) => orgKey([p.name, position(p), personLabel(m, p)].join(' ')).includes(q));
  const selected = persons.filter((p) => p.id === manager?.id);
  const deputies = persons.filter((p) => u.deputyIds?.includes(p.id));
  const direct = persons.filter((p) => p !== manager && !deputies.includes(p) && p.units.includes(u.id));
  const sub = persons.filter((p) => p !== manager && !p.units.includes(u.id));
  const group = (title, people, fn) =>
    people.length
      ? `<h3>${title} <span>${people.length}</span></h3>${people.map((p) => personRow(m, p, fn(p), true)).join('')}`
      : '';
  return `<label class="og-search og-local">${ic('search', 16)}<input id="og-local" type="search" data-in="orgStaffSearch" placeholder="Ad veya pozisyon ara" aria-label="Ad veya pozisyon ara" value="${esc(current.staffQ)}"></label>
  ${mayEdit() && current.view === 'chart' && persons.length ? '<div class="og-staff-tip">' + ic('move', 14) + 'Bir çalışanı hedef birimin kartına sürükleyin.</div>' : ''}
  ${group('Birim yöneticisi', selected, position)}
  ${group('Yönetici yardımcıları', deputies, position)}
  ${group('Çalışanlar', direct, position)}
  ${group('Alt birimlerde', sub, (p) => personLabel(m, p))}
  ${!persons.length ? `<p class="og-empty">${q ? 'Eşleşme bulunamadı.' : 'Bu birimde kayıtlı çalışan yok.'}</p>` : ''}`;
}

function details(m, u) {
  const close = orgButton('orgTop', 'Ayrıntıları kapat', 'x', '', 'og-x');
  const manager = m.people.get(u.managerId);
  const header = `<div class="og-panel-head">
    <h2>${esc(u.name)}</h2>${mayEdit() && !['other', 'root'].includes(u.kind) ? orgButton('orgEdit', 'Birimi düzenle', 'pencil', u.id) : ''}${close}</div>
    ${u.description ? `<p class="og-description">${esc(u.description)}</p>` : ''}`;
  if (m.restricted)
    return (
      header +
      `<p class="og-empty">Personel ve görev sayılarını görmek için İK organizasyon erişimi gerekir.</p>
    <button class="btn btn-secondary" data-a="orgRouting">${ic('arrow-right-left', 15)}Birimler arası işler</button>`
    );
  const showStaff = current.tab === 'staff' || outside(u);
  return (
    header +
    `${
      mayEdit() && !['root', 'other'].includes(u.kind)
        ? `<div class="og-person-actions">
    <button data-a="orgAssign" data-id="${esc(u.id)}" data-k="add">${ic('user-round-plus', 15)} Personeli yönet</button>
    <button data-a="orgAssign" data-id="${esc(u.id)}" data-k="lead">${ic('contact', 15)} Yönetici seç</button>
    </div>`
        : ''
    }
    ${opsUnitPanel(m, u, current)}
    <div class="og-tabs">
    <button data-a="orgTab" data-id="staff" aria-pressed="${showStaff}">Çalışanlar <span>${u.staff.size}</span></button>
    ${!outside(u) ? `<button data-a="orgTab" data-id="tasks" aria-pressed="${!showStaff}">Görevler <span>${u.tasks.length}</span></button>` : ''}
    </div>
    ${u.outside ? `<p class="og-msg">${u.outside} çalışanın görevleri bu çalışma alanının dışında.</p>` : ''}
    ${
      showStaff
        ? staff(m, u, manager)
        : `
      <div class="og-stats">${metrics.map(([id, label]) => `<button aria-pressed="${current.tab === id}" data-a="orgTab" data-id="${id}"><b>${u[id].length}</b>${label}</button>`).join('')}</div>
      <h3>${metrics.find(([id]) => id === current.tab)[1]} <span>${u[current.tab].length}</span></h3>
      ${taskList(u[current.tab], 'Bu filtrede görünen görev yok.')}
      <p class="og-note">${ic('lock-keyhole', 14)} Yalnızca erişebildiğiniz projelerdeki açık görevler gösterilir.</p>`
    }
    ${u.children.length ? `<h3>Alt birimler <span>${u.children.length}</span></h3>${u.children.map((id) => row(m, m.nodes.get(id))).join('')}` : ''}
    ${mayEdit() && !['other', 'root'].includes(u.kind) ? `<button class="og-add-sub" data-a="orgAdd" data-id="${esc(u.id)}">${ic('plus', 14)} Alt birim ekle</button>` : ''}`
  );
}
function topbar(m, s) {
  const managers = [...m.people.values()].filter((p) => p.reports.length).length;
  const tabs = [
    ['chart', 'Şema', 'network'],
    ...(!m.restricted ? [['people', 'Çalışanlar', 'contact', m.people.size]] : []),
    ['list', 'Birim listesi', 'list', m.order.length],
    ...(managers ? [['managers', 'Yöneticiler', 'users', managers]] : []),
  ];
  const canAdd = mayEdit(),central=!isDemo;
  const selected = m.nodes.get(s.selected);
  const expandLabel = s.expanded ? 'Normal görünüme dön' : 'Geniş görünüm';
  const searchLabel = m.restricted ? 'Birim ara' : 'Birim, çalışan veya pozisyon ara';
  return `<header class="ph th-head og-head">
    <div class="th-top">
      <h1>Organizasyon</h1>
      <div class="og-actions ${canAdd ? 'th-create' : 'th-links'}">
        ${central?`<button data-a="invite" class="og-add">${ic('user-round-plus',16)} Çalışan ekle</button>`:!canAdd ? '' : s.view === 'people' ? `<button data-a="invite" class="og-add">${ic('user-round-plus', 16)} Ekle</button>` : `<button class="og-add" data-a="orgAdd" data-id="${esc(m.root.id)}" title="Departman ekle">${ic('plus', 16)} Ekle</button>`}
        <button class="th-menu" data-a="orgMenu" aria-expanded="${!!s.menu}" aria-label="Organizasyon işlemleri" title="Organizasyon işlemleri">${canAdd ? ic('chevron-down', 15) : ic('ellipsis', 17)}</button>
        ${
          s.menu
            ? `<div class="og-context og-views">
          ${canAdd && selected && !['other', 'root'].includes(selected.kind) ? `<button data-a="orgAdd" data-id="${esc(selected.id)}" title="${esc(selected.name)}">${ic('network', 16)} Alt birim ekle</button>` : ''}
          ${canAdd && s.view !== 'people' ? `<button data-a="invite">${ic('user-round-plus', 16)} Çalışan ekle</button>` : ''}
          ${central?`<button data-a="hrAccounts" data-organization="true">${ic('contact',16)} İK personel ve yöneticiler</button><button data-a="hrAccounts">${ic('shield-check',16)} ERP hesap yönetimi</button>`:''}
          ${!isDemo ? `<button data-a="orgReload">${ic('refresh-cw', 16)} Yenile</button>` : ''}
          ${!isDemo || canAdd ? `<button data-a="branchDispatch">${ic('send', 16)} Şube görevleri</button>` : ''}
          <button data-a="go" data-r="tasks">${ic('list-checks', 16)} Görevlere dön</button>
        </div>`
            : ''
        }
      </div>
      <div class="th-query og-query">
        ${
          s.find
            ? `<div class="th-search">${ic('search', 16)}
          <input type="search" id="org-search" data-in="orgSearch" aria-label="${searchLabel}" placeholder="${searchLabel}" value="${esc(s.q)}" autocomplete="off">
          <button data-a="orgFind" aria-label="Aramayı kapat">${ic('x', 16)}</button></div>
          <div class="og-find">${list(m, orgKey(s.q))}</div>`
            : `<button class="th-search" data-a="orgFind" aria-label="${searchLabel}" title="${searchLabel}">${ic('search', 16)}<span>${searchLabel}</span></button>`
        }
      </div>
      <div class="th-links og-links">
        ${opsLink(s)}
        <button data-a="go" data-r="tasks" aria-label="Görevlere dön" title="Görevlere dön">${ic('list-checks', 16)}<span>Görevler</span></button>
      </div>
    </div>
    <div class="th-bottom">
      <div class="th-views og-right" role="group" aria-label="Organizasyon görünümleri">
        <button data-a="go" data-r="members" aria-pressed="false">${ic('shield-check', 15)}Yetkiler</button>
        <button data-a="go" data-r="agent-center" aria-pressed="false">${ic('workflow', 15)}Ajanlar ve akışlar</button>
        ${tabs.map(([id, name, icon, count]) => `<button class="${id === 'people' ? 'og-people' : ''}" data-a="orgView" data-id="${id}" aria-pressed="${s.view === id}">${ic(icon, 15)}${name}${count != null ? `<span class="og-count">${count}</span>` : ''}</button>`).join('')}
      </div>
      <div class="th-tools">
        <button data-a="orgExpand" aria-pressed="${!!s.expanded}" aria-label="${expandLabel}" title="${expandLabel}">${s.expanded ? ic('minimize', 16) : ic('maximize', 16)}<span>${expandLabel}</span></button>
      </div>
    </div>
  </header>`;
}

export function pageOrganization() {
  const s = current?.owner === D().me ? current : start();
  if(!isDemo)queueMicrotask(()=>void refreshOrganization());
  if (!isDemo && !s.data) return '<div class="og-empty" role="status">Birimler yükleniyor…</div>';
  s.cleanup?.();
  s.cleanup = null;
  const m = getModel(s),
    mine = m.byAccount.get(D().me)?.units[0];
  const common=taskTotals(operationTasks(),D().me),scope=currentOperations();
  queueMicrotask(()=>{
    const content=document.querySelector('#main-content');
    if(S.ui.route!=='organization'||!content||content.querySelector('[data-org-operation-scope]'))return;
    const caption=document.createElement('div');caption.className='th-scope-caption';caption.dataset.orgOperationScope='';caption.dataset.open=common.open;
    caption.textContent=`Ortak kapsam: ${scope.scope==='authorized'?'Yetkili işler':scope.scope==='unit'?'Birim işleri':'İlişkili işlerim'} · Oluşturulma dönemi: ${{all:'Tümü',today:'Bugün',week:'Bu hafta',month:'Bu ay'}[scope.period]} · ${common.open} açık · ${common.closed} kapalı · Atanmamış işler koordinasyon kuyruğunda`;
    content.prepend(caption);
  });
  if (!s.initialized) {
    s.initialized = true;
    const target = S.ui.params?.selectedUnit || (isHostedDemo && new URLSearchParams(location.search).get('birim'));
    if (S.ui.params?.selectedUnit) s.view = 'chart';
    const code = isHostedDemo && !target && !S.ui.params?.panel && new URLSearchParams(location.search).get('kisi');
    if (code && !directOpened && m.people.has(code)) {
      directOpened = true;
      queueMicrotask(() => {
        if (s === current && S.ui.route === 'organization') A.employeeCard({ dataset: { id: code } });
      });
    }
    if (target && m.visible.some((u) => u.id === target)) {
      s.panel = true;
      s.selected = target;
    }
  }
  prepareOps(s, m);
  if (s.view === 'operations' && canOperate()) return opsDesk(s, m);
  if (m.restricted && s.view === 'people') s.view = 'chart';
  const initial = mine || (isHostedDemo && m.nodes.has('branch') ? 'branch' : m.root.id);
  const selected = m.nodes.get(s.selected || initial) || m.root;
  s.selected = selected.id;
  const detail = s.panel
    ? `<aside class="og-panel"  id="org-details" tabindex="-1" aria-label="Organizasyon ayrıntıları" data-keep="org-${esc(selected.id)}-${esc(s.person)}-${s.tab}">${details(m, selected)}</aside>`
    : '';
  return `<section class="org-page page flush ${s.expanded ? 'og-expanded' : ''} og-view-${s.view} ${s.panel ? 'og-panel-open' : ''}" translate="no" aria-label="Organizasyon şeması">
  ${topbar(m, s)}
  ${s.data?.message ? `<p class="og-msg og-alert" role="status">${esc(s.data.message)}</p>` : ''}
  <div class="og-work">
  ${
    m.visible.length
      ? s.view === 'chart'
        ? chart(m, mine)
        : s.view === 'people'
          ? peopleDirectory(m, s, {
              mayEdit: mayEdit(),
              mayAssign: (p) => !!projectFor(p),
              avatar,
              onPerson: (id) => A.employeeCard({ dataset: { id } }),
              onUnit: (id) => reveal(id, null, 'staff', 'chart'),
              onMove: (id) => assignPerson({ personId: id, mode: 'move' }),
              onTask: (id) => A.orgCreate({ dataset: { id } }),
            })
          : `<div class="og-directory"  data-keep="og-${s.view}">${s.view === 'managers' ? reporting(m) : list(m, '')}</div>`
      : `<p class="og-empty og-empty-all">${s.data?.message ? '' : 'Görüntülenecek birim yok.'}${!isDemo ? '<button class="btn btn-secondary" data-a="orgReload">Tekrar dene</button>' : ''}</p>`
  }
  ${detail}

  </div></section>`;
}
function update(patch, focus) {
  if (!current) return;
  Object.assign(current, patch);
  render();
  if (focus) document.querySelector(focus)?.focus({ preventScroll: true });
}
const clean = { menu: false, more: null, find: false, q: '' };
function reveal(id, person = null, tab = 'staff', view = current.view) {
  const m = getModel(current);
  let node = m.nodes.get(id);
  while (node && node !== m.root) {
    node = m.nodes.get(node.parentId);
    if (node) current.folded.delete(node.id);
  }
  update(
    {
      ...clean,
      selected: id,
      person,
      tab,
      staffQ: '',
      panel: true,
      locate: true,
      fitAll: false,
      viewport: null,
      view,
    },
    '#org-details',
  );
}
function editUnit(options) {
  if (!mayEdit()) return;
  const owner = current;
  if (current.more || current.menu) update(clean);
  openOrgEdit(getModel(current), options, (id) => {
    if (current === owner && current.owner === D().me) reveal(id, null, 'staff', 'chart');
  });
}
function moved(id) {
  current.moveFrom = new Map(
    [...document.querySelectorAll('.og-board .og-card')].map((el) => [el.dataset.id, el.getBoundingClientRect()]),
  );
  update({
    ...clean,
    selected: id,
    person: null,
    panel: false,
    view: 'chart',
    locate: false,
  });
}
function assignPerson(options) {
  const s = current;
  if (!mayEdit()) return;
  if (s.more) update(clean);
  openAssignment(getModel(s), options, (personId, unitId) => {
    if (current !== s || s.owner !== D().me) return;
    reveal(unitId, null, 'staff', 'chart');
  });
}
export function registerOrganization() {
  if(!isDemo)setInterval(()=>{if(!document.hidden)void refreshOrganization();},10000);
  registerOps(() => current, update, reveal, getModel);
  registerEmployeeCards({
    avatar,
    position,
    mayEdit,
    refresh(s, data) {
      // The project drawer can remain over the chart when permissions change.
      if (!isDemo && S.ui.route === 'organization' && current?.owner === s.owner) {
        current.data = data;
        if (data.source !== 'hr')
          Object.assign(current, clean, {
            panel: false,
            selected: null,
            view: 'chart',
          });
      }
    },
    model(s) {
      if (!isDemo && s.workspace) return s.data && S.ui.assigneeScope === 'hq' ? getModel(s) : null;
      if (current && current.owner === D().me && (isDemo || current.data)) return getModel(current);
      if (isDemo || s.data) return getModel(s);
      return null;
    },
    jobs(p, s) {
      if (!mayEdit()) return [];
      if (current?.owner === s.owner && current.ops?.ready) return unitWork(null, null, current.ops, p);
      return (s.jobs || []).filter((t) => t.owner_id === p.id);
    },
    unit(id) {
      if (current) return reveal(id, null, 'staff', 'chart');
      go('organization', { selectedUnit: id });
    },
    assign(m, id) {
      if (mayEdit()) openAssignment(m, { personId: id, mode: 'move' }, () => render());
    },
  });
  A.orgMove = (el) => {
    const id = el.dataset.id;
    if (current.more) update(clean);
    placeDialog(current, getModel(current), id, null, moved);
  };
  A.orgUndo = () => undoPlacement(current, true, moved);
  A.orgRedo = () => undoPlacement(current, false, moved);
  A.orgAssign = (el) =>
    assignPerson({
      personId: el.dataset.person,
      unitId: el.dataset.id,
      mode: el.dataset.k,
    });
  document.addEventListener('keydown', (e) => {
    if (
      !current ||
      current.view !== 'chart' ||
      S.ui.route !== 'organization' ||
      S.ui.mnav ||
      S.ui.pop ||
      S.ui.drawer ||
      S.ui.modals.length ||
      S.ui.palette ||
      document.querySelector('dialog[open]') ||
      e.target.closest('input,textarea,select,[contenteditable]')
    )
      return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undoPlacement(current, !e.shiftKey, moved);
    }
  });
  A.orgAdd = (el) => editUnit({ parentId: el.dataset.id });
  A.orgEdit = (el) => editUnit({ id: el.dataset.id });
  A.orgSelect = (el) => reveal(el.dataset.id);
  A.orgCurrent = () => reveal(current.selected);
  A.orgJobs = (el) => reveal(el.dataset.id, null, 'tasks');
  A.orgTop = () =>
    update({ ...clean, panel: false, person: null, locate: false, viewport: null }, '.og-name[aria-pressed=true]');
  A.orgExpand = () => update({ ...clean, expanded: !current.expanded }, '[data-a=orgExpand]');
  A.orgMenu = () => update({ ...clean, menu: !current.menu });
  A.orgMore = (el) =>
    update({
      ...clean,
      more: current.more === el.dataset.id ? null : el.dataset.id,
    });
  A.orgFind = () => update({ ...clean, find: !current.find }, current.find ? '[data-a=orgFind]' : '#org-search');
  A.orgView = (el) =>
    update({
      ...clean,
      view: el.dataset.id,
      person: null,
      panel: false,
      viewport: null,
      locate: false,
    });
  A.orgHome = () =>
    update({
      ...clean,
      panel: false,
      selected: null,
      person: null,
      view: 'chart',
      viewport: null,
      locate: false,
      fitAll: true,
      folded: new Set(),
    });
  A.orgFold = (el) => {
    const id = el.dataset.id;
    if (current.folded.has(id)) current.folded.delete(id);
    else current.folded.add(id);
    update({
      ...clean,
      selected: id,
      person: null,
      panel: false,
      locate: true,
      viewport: null,
    });
  };
  A.orgZoom = (el) => {
    const mode = el.dataset.id,
      step = mode === 'in' ? 1 : -1;
    const zoom =
      mode === 'reset' ? 1 : Math.min(2, Math.max(0.2, Math.round((current.scale + 0.1 * step) * 100) / 100));
    update({ ...clean, viewport: { zoom, dx: 0, dy: 0 } });
  };
  A.orgTab = (el) => {
    if (['staff', 'tasks', 'review', 'late'].includes(el.dataset.id)) update({ tab: el.dataset.id });
  };
  A.orgReload = () => {
    clearOrganization();
    render();
  };
  A.orgReset = () => update({ q: '' }, '#org-search');
  IN.orgSearch = (el) => update({ q: el.value });
  IN.orgStaffSearch = (el) => update({ staffQ: el.value });
  A.orgPerson = (el) => A.employeeCard(el);
  A.orgMe = () => {
    const m = getModel(current),
      p = m.byAccount.get(D().me);
    if (p) A.employeeCard({ dataset: { id: p.id } });
    else if (isHostedDemo) reveal(m.root.id, null, 'staff', 'chart');
  };
  A.orgCreate = (el) => {
    const p = getModel(current).people.get(el.dataset.id);
    const project = projectFor(p);
    if (project) A.newTask({ dataset: { assignee: p.accountId, project: project.id } });
  };
  document.addEventListener('click', (e) => {
    if (current?.menu && e.target.closest('.og-views button')) {
      update(clean);
      return;
    }
    if (current && e.target.matches('.og-face')) return reveal(e.target.closest('.og-card').dataset.id);
    if (!current || !e.target.closest('.org-page') || e.target.closest('button,input,.og-panel,.og-context,.og-find'))
      return;
    if (current.menu || current.more || current.find) update(clean);
    else if (current.panel) A.orgTop();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (
        e.key !== 'Escape' ||
        S.ui.route !== 'organization' ||
        S.ui.mnav ||
        e.target.closest('.modal') ||
        !current ||
        S.ui.pop ||
        S.ui.modals.length ||
        S.ui.drawer ||
        S.ui.palette ||
        document.querySelector('dialog[open]')
      )
        return;
      if (current.menu || current.more || current.find) update(clean);
      else if (current.panel) A.orgTop();
      else if (current.expanded && current.view !== 'operations') A.orgExpand();
    },
    { capture: true },
  );
  for (const media of ['(max-width: 680px)', '(max-height: 960px)'])
    matchMedia(media).addEventListener('change', () => {
      if (current && S.ui.route === 'organization') update({ viewport: null });
    });
}
