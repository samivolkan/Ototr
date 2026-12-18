import { taskDueTime } from '../core/task-time.js';
import { hrAccountLink } from '../../../../gm-ik2/task-connection.mjs';
import { isFlowTask } from '../features/workflow-engine.mjs';
import { enrichTask } from '../features/agent-registry.js';
import { visibleNotifications } from '../core/store.js';
import { readTaskHandoff, advanceTaskHandoff, taskProofAction, hasTaskWorkspaceSession } from '../erp-bridge.js';
import { readTaskDelivery, advanceTaskDelivery, readAssignmentReceipt, acceptAssignment } from '../erp-bridge.js';
/* =====================================================================
   ACTIONS · INPUT HANDLERS · DRAG & DROP · KEYBOARD · INIT
   ===================================================================== */
import { $, $$, TODAY, addD, dOff, esc, fmtDate, iso, parse, sanitizeHtml, uid } from '../core/utils.js';
import { PR, PSTAT, ST } from '../core/constants.js';
import { seed } from '../data/seed.js';
import { isHostedDemo } from '../data/member-demo.js';
import { D, DEFAULT_PREFS, S, allTasks, canSee, canCreateInProject, canReadTask, canWriteTask, commentsOf, logAct, me, mem, proj, save, task, tasksOf, visibleProjects } from '../core/store.js';
import { fileType, fsize } from '../ui/helpers.js';
import { effectiveDark } from '../core/theme.js';
import { mutate, toast } from '../ui/toast.js';
import { autosize, focusKey, fxSet, go, render } from '../shell/render.js';
import { defaultHiddenColumns, viewOf } from '../shell/view-engine.js';
import { columnPreview, projectFromKey } from '../features/column-scope.js';
export { colTasks, projectFromKey } from '../features/column-scope.js';
import { TEMPLATES, closeModal, openModal } from '../overlays/modals.js';
import { closePop, openPop, tgt } from '../overlays/popovers.js';
import { strengthMeter } from '../pages/settings.js';
import { commitTaskWrite } from '../features/task-write.js';
import { taskAssignmentError } from '../core/task-permissions.mjs';
import { prepareTaskEdit } from '../features/task-write-proof.mjs';

import { removePrivateDraft } from '../features/local-vault.js';
import { uploadLocalFiles } from '../features/local-uploads.js';
import { ensureLifecycle, markNotificationSeen } from '../features/task-lifecycle.mjs';

export const A = {},
  IN = {},
  KEY = {},
  DBL = {},
  BLUR = {};
function centralAccountAction(intent='list',id){
  if(new URLSearchParams(location.search).has('demo'))return false;
  A.hrAccounts?.({dataset:{intent,id}});return true;
}

/* ---------- task mutations ---------- */
export function nextKey(p) {
  const prefix = p.key + '-';
  const numbers = D().tasks.filter(t => t.project === p.id && t.key?.startsWith(prefix)).map(t => Number(t.key.slice(prefix.length))).filter(Number.isSafeInteger);
  const next = Math.max(p.seq || 200, ...numbers) + 1;
  // A new task must not require project-administration rights. Workspace
  // versioning handles concurrent writers; existing task keys seed the counter.
  return prefix + next;
}
export function createTask(f) {
  if (f.id && task(f.id)) return task(f.id);
  const p = proj(f.project) || visibleProjects().find(canSee);
  const maxO = Math.max(0, ...D().tasks.map(t => t.order));
  const t = Object.assign(
    {
      project: p.id,
      creator: D().me,
      title: 'Untitled',
      status: 'todo',
      assignee: null,
      helpers: [],
      participants: [],
      observers: [],
      priority: 'none',
      due: null,
      start: null,
      labels: [],
      subtasks: [],
      attachments: [],
      deps: [],
      desc: '',
      estimate: null,
      created: Date.now(),
      updated: Date.now(),
      order: maxO + 1,
      fav: false,
      recur: null,
    },
    f,
    { project: p.id },
  );
  t.id = f.id || uid('t');
  t.key = f.key || nextKey(p);
  Object.assign(t, enrichTask(t));
  if(!new URLSearchParams(location.search).has('demo')&&!['todo','backlog'].includes(t.status))throw new Error('Yeni ERP görevi kabul aşamasında başlamalı.');
  if(new URLSearchParams(location.search).get("demo")==="task"){if(t.status!=="todo"&&t.status!=="backlog")throw new Error("Yeni görev kabul bekleyerek başlar.");ensureLifecycle(D(),t);}
  D().tasks.push(t);
  fxSet({ added: t.id });
  logAct('created', t);
  return t;
}
export const RECUR_DAYS = { Daily: 1, Weekly: 7, 'Every 2 weeks': 14, Monthly: 30 };
export function workflowBlocksStatus(t, status) {
  if(new URLSearchParams(location.search).has('demo')&&t?.lifecycle&&status&&status!==t.status){toast("Durumu görev detayındaki sıradaki işlemden ilerletin.",{kind:"info",action:"Görevi aç",onAction:()=>A.openTask({dataset:{id:t.id}})});return true;}
  if (isFlowTask(t) && status && t.status !== status) {
    toast('Bu görev için kabul, teslim ve onayı Ajan ve iş akışları merkezinden ilerletin.', { kind: 'info', action: 'Akışı aç', onAction: () => A.flowSelect({ dataset: { id: t.id } }) });
    return true;
  }
  if (!t?.demoSla || !status || t.status === status) return false;
  toast('Bu görevin durumunu Modül iş akışları ekranından değiştirin.', {
    kind: 'info',
    ...(A.demoWorkflows && { action: 'İş akışları', onAction: A.demoWorkflows }),
  });
  return true;
}
export function applyPatch(t, patch) {
  if(!new URLSearchParams(location.search).has('demo')&&patch.status==='done'&&t.status!=='done')throw new Error('Görevi teslim ve bağımsız inceleme sonrasında görev kartından kapatın.');
  if (!canWriteTask(t)) { toast('Bu görevi değiştirme yetkiniz yok.', { kind: 'err' }); return []; }
  if (isFlowTask(t) && ['assignee', 'project'].some((k) => Object.hasOwn(patch, k) && patch[k] !== t[k])) {
    toast('Akış sorumlusunu İK sorumluluk devri üzerinden değiştirin.', { kind: 'info' });
    return [];
  }
  if (workflowBlocksStatus(t, patch.status)) return [];
  const msgs = [];
  for (const k of Object.keys(patch)) {
    const old = t[k],
      nv = patch[k];
    if (JSON.stringify(old) === JSON.stringify(nv)) continue;
    t[k] = nv;
    if (k === 'status') {
      if (nv === 'done') {
        t.completedAt = Date.now();
        t.prevStatus = old;
        logAct('completed', t);
        fxSet({ done: t.id });
      } else logAct('moved', t, `from ${ST[old].name} to ${ST[nv].name}`);
      if (nv === 'done' && t.recur && t.due) {
        const nd = iso(addD(parse(t.due), RECUR_DAYS[t.recur] || 7));
        const n = createTask({
          ...JSON.parse(JSON.stringify(t)),
          id: undefined,
          key: undefined,
          status: 'todo',
          due: nd,
          start: nd,
          subtasks: t.subtasks.map(s => ({ ...s, done: false })),
          completedAt: null,
          attachments: [],
        });
        delete n.prevStatus;
        msgs.push(`Next “${t.title}” scheduled for ${fmtDate(nd)}`);
      }
    } else if (k === 'assignee') logAct('assigned', t, nv ? `to ${mem(nv)?.name}` : '(unassigned)');
    else if (k === 'priority') logAct('changed priority of', t, `to ${PR[nv].name}`);
    else if (k === 'due') logAct('changed due date of', t, nv ? `to ${fmtDate(nv)}` : '(cleared)');
    else if (k === 'dueTime' && t.due) logAct(nv ? 'Bitiş saatini değiştirdi' : 'Bitiş saatini kaldırdı', t, nv || '');
    else if (k === 'start') logAct('changed start date of', t, nv ? `to ${fmtDate(nv)}` : '(cleared)');
    else if (k === 'project') {
      const p = proj(nv);
      t.key = nextKey(p);
      logAct('moved', t, `to ${p.name}`);
    } else if (k === 'labels') logAct('updated labels on', t);
    else if (k === 'participants' || k === 'observers') logAct('updated', t, k === 'participants' ? 'katılımcıları' : 'gözlemcileri');
    else if (k === 'title') logAct('renamed', t, `to “${nv}”`);
    else if (k === 'recur') logAct('set repeat on', t, nv ? nv.toLowerCase() : 'off');
    else if (k === 'estimate') logAct('estimated', t, nv || 'none');
    else if (k === 'deps') logAct('updated dependencies of', t);
    t.updated = Date.now();
  }
  return msgs;
}
export function updateTask(id, patch) {
  if (id === '__form') {
    Object.assign(S.ui.form, patch);
    render();
    return;
  }
  const t = task(id);
  if (!t) return false;
  if (!canWriteTask(t)) { toast('Bu görevi değiştirme yetkiniz yok.', { kind: 'err' }); return false; }
  if (workflowBlocksStatus(t, patch.status)) {
    render();
    return false;
  }
  let msgs = [];
  if (
    mutate(() => {
      msgs = applyPatch(t, patch);
    })
  ) {
    msgs.forEach(m => toast(m, { kind: 'info' }));
    return true;
  }
  return false;
}
export function confirmDlg(o) {
  S.ui.confirmText = '';
  openModal({ type: 'confirm', ...o });
}
export function snapshot() {
  return JSON.stringify(S.data);
}
export function restore(snap) {
  S.data = JSON.parse(snap);
  save();
  render();
}
export async function copy(text, msg = 'Link copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    toast("Kopyalama burada kullanılamıyor — " + text, { kind: 'info', ms: 6000 });
  }
}
export function loadingBtn(id, ms, fn) {
  const b = document.getElementById(id);
  if (b) {
    b.classList.add('is-loading');
    b.setAttribute('aria-busy', 'true');
  }
  setTimeout(fn, ms);
}
export function curProjectId() {
  if (S.ui.route === 'project') return S.ui.params.id;
  return null;
}
/* ---------- navigation ---------- */
A.go = el => {
  const r = el.dataset.r;
  const p = {};
  if (el.dataset.id) p.id = el.dataset.id;
  if (el.dataset.tab) p.tab = el.dataset.tab;
  else if (r === 'project') p.tab = S.prefs.defaultTab || 'board';
  if (el.dataset.sec) p.sec = el.dataset.sec;
  S.ui.palette = null;
  const tabOnly = r === 'project' && S.ui.route === 'project' && S.ui.params.id === p.id;
  go(r, p, { tab: tabOnly });
};
A.back = () => {
  const h = S.ui.history.pop();
  if (h) go(h.route, h.params, { back: true });
  else go('home');
};
A.reload = () => render();
A.openProject = el => go('project', { id: el.dataset.id, tab: S.prefs.defaultTab || 'board' });
A.set = el => {
  const k = el.dataset.k;
  let v = el.dataset.v;
  if (/Tab$|Cat$|Mode$|View$/.test(k)) fxSet({ tabs: true });
  if (k === 'inboxSel' && !v) v = null;
  S.ui[k] = v;
  if (k === 'membersTab' || k === 'searchCat') S.ui.pop = null;
  render();
};
A.toggleSide = () => {
  S.ui.collapsed = !S.ui.collapsed;
  save();
  render();
};
A.openMnav = () => {
  S.ui.mnav = true;
  render();
};
A.closeMnav = () => {
  S.ui.mnav = false;
  render();
};
A.toggleExpand = el => {
  S.ui.expanded[el.dataset.id] = !S.ui.expanded[el.dataset.id];
  render();
};
A.goTasks = el => {
  const f = el.dataset.f;
  const v = viewOf('tasks');
  v.mode = 'list';
  delete v.hub;
  v.q = '';
  v.filters =
    f === 'open'
      ? [{ f: 'status', op: 'not', v: ['done'] }]
      : f === 'done'
        ? [
            { f: 'status', op: 'is', v: ['done'] },
            { f: 'updated', op: 'is', v: ['7'] },
          ]
        : f === 'overdue'
          ? [{ f: 'due', op: 'is', v: ['overdue'] }]
          : [];
  go('tasks');
};
A.goFilteredList = el => {
  const v = viewOf('p:' + el.dataset.id);
  v.filters = [{ f: 'status', op: 'is', v: [el.dataset.st] }];
  v.group = 'status';
  go('project', { id: el.dataset.id, tab: 'list' }, { tab: true });
};

/* ---------- theme ---------- */
A.setTheme = el => {
  S.prefs.theme = el.dataset.v;
  save();
  render();
};
A.toggleDark = () => {
  S.prefs.theme = effectiveDark() ? 'light' : 'dark';
  save();
  S.ui.palette = null;
  render();
  toast(effectiveDark() ? 'Dark mode on' : 'Light mode on', { kind: 'info', ms: 1800 });
};
A.setPref = el => {
  S.prefs[el.dataset.k] = el.dataset.v;
  save();
  render();
};

/* ---------- popovers ---------- */
A.pop = el => {
  if(el.dataset.pop==='role'&&centralAccountAction('update',el.dataset.id))return;
  const d = el.dataset;
  const p = S.ui.pop;
  if (p && p.type === d.pop && p.id === d.id && p.key === d.key && p.i == (d.i != null ? +d.i : undefined) && p.field === d.field) {
    closePop();
    return;
  }
  openPop(el);
};
A.ctxBtn = el => {
  const r = el.getBoundingClientRect();
  const d = el.dataset;
  const p = S.ui.pop;
  if (p && p.type === 'ctx' && p.id === d.id && p.ctx === d.ctx) {
    closePop();
    return;
  }
  S.ui.pop = { type: 'ctx', ctx: d.ctx, id: d.id, key: d.key, vid: d.vid, x: r.left, y: r.bottom + 4, top: r.top, w: r.width };
  render();
};
IN.dueClock = el => {
  const p = S.ui.pop;
  if (isHostedDemo && p?.type === 'date' && p.field === 'due') p.dueTime = el.value;
};
A.applyDueClock = KEY.applyDueClock = () => {
  const p = S.ui.pop;
  if (!isHostedDemo || p?.type !== 'date' || p.field !== 'due') return;
  const date = tgt(p)?.due;
  if (!date) return $('.task-date-presets button')?.focus();
  A.popPick({ dataset: { v: date } });
};
A.clearDueClock = () => {
  const input = $('#task-due-time');
  if (!input) return;
  input.value = '';
  A.applyDueClock();
};
A.popPick = el => {
  const p = S.ui.pop;
  let v = el.dataset.v;
  if (p.type === 'subassignee' || (p.type === 'date' && p.field === 'subdue')) {
    const t = task(p.id);
    const sb = t?.subtasks[p.i];
    if (!sb) return;
    const k = p.type === 'subassignee' ? 'assignee' : 'due';
    v = v || null;
    S.ui.pop = null;
    mutate(() => {
      sb[k] = v;
      logAct(
        k === 'assignee' ? 'assigned a subtask on' : 'set a subtask due date on',
        t,
        k === 'assignee' ? (v ? `to ${mem(v).name}` : '(unassigned)') : v ? fmtDate(v) : '(cleared)',
      );
    });
    return;
  }
  if (p.type === 'pstatus') {
    const pr = proj(p.id);
    mutate(() => {
      pr.status = v;
      D().activity.unshift({
        id: uid('a'),
        by: D().me,
        verb: 'changed status of project',
        task: null,
        project: pr.id,
        at: Date.now(),
        extra: 'to ' + PSTAT[v].name,
      });
    });
    S.ui.pop = null;
    render();
    toast(`${pr.name} marked ${PSTAT[v].name}`);
    return;
  }
  if (p.type === 'role') {
    if(centralAccountAction('update',p.id))return;
    const m = mem(p.id);
    mutate(() => {
      m.role = v;
    });
    S.ui.pop = null;
    render();
    toast(`${m.name} is now ${v === 'Admin' ? 'an' : 'a'} ${v}`);
    return;
  }
  const field = { status: 'status', priority: 'priority', assignee: 'assignee', project: 'project', recur: 'recur', estimate: 'estimate', date: p.field }[
    p.type
  ];
  if (!field) return;
  if (field === 'assignee' && !v) v = null;
  if (field === 'recur' && v === 'Does not repeat') v = null;
  if ((field === 'estimate' || field === 'due' || field === 'start') && !v) v = null;
  const patch = { [field]: v };
  if (isHostedDemo && field === 'due') {
    const input = $('#task-due-time');
    if (v && input && !input.reportValidity()) return;
    const dueTime = taskDueTime({ due: v, dueTime: input?.value ?? p.dueTime ?? taskDueTime(tgt(p)) });
    if (dueTime || tgt(p)?.dueTime) patch.dueTime = dueTime || null;
  }
  S.ui.pop = null;
  if (field === 'due' && v && p.id !== '__form') {
    const t = task(p.id);
    if (t.start && t.start > v) patch.start = v;
  }
  updateTask(p.id, patch);
};
A.popToggleLabel = el => {
  const p = S.ui.pop;
  const t = tgt(p);
  const v = el.dataset.v;
  const labels = t.labels.includes(v) ? t.labels.filter(x => x !== v) : [...t.labels, v];
  updateTask(p.id, { labels });
};
A.popToggleDep = el => {
  const p = S.ui.pop;
  const t = task(p.id);
  const v = el.dataset.v;
  updateTask(p.id, { deps: t.deps.includes(v) ? t.deps.filter(x => x !== v) : [...t.deps, v] });
};
A.popMonth = el => {
  const p = S.ui.pop;
  const m = parse(p.m);
  p.m = iso(new Date(m.getFullYear(), m.getMonth() + +el.dataset.d, 1));
  render();
};
IN.popQ = el => {
  if (S.ui.pop) {
    S.ui.pop.q = el.value;
    render();
  }
};
IN.assigneeBranch = el => {
  if (S.ui.pop?.type !== 'assignee') return;
  S.ui.pop.branch = el.value;
  S.ui.pop.q = '';
  render();
};
export const ctxTo = type => () => {
  S.ui.pop = { ...S.ui.pop, type, q: '' };
  if (type === 'date') S.ui.pop.m = iso(TODAY);
  render();
};
A.ctxStatus = ctxTo('status');
A.ctxAssign = ctxTo('assignee');
A.ctxPrio = ctxTo('priority');
A.ctxMove = ctxTo('project');
A.ctxRole = el => {if(!centralAccountAction('update',el.dataset.id))ctxTo('role')(el);};

/* ---------- tasks ---------- */
A.openTask = el => {
  const id = el.dataset.id;
  if (!task(id)) return;
  if (!canReadTask(task(id))) {
    toast('Bu görevi görüntüleme yetkiniz yok.', { kind: 'err' });
    return;
  }
  if (!S.ui.drawer || !document.activeElement?.closest?.('.drawer')) S.ui.drawerOpener = el.isConnected ? focusKey(el) : S.ui.drawerOpener;
  S.ui.drawer = id;
  S.ui.drawerFull = S.prefs.openTasks === 'full' || (S.ui.drawerFull && S.ui.drawer === id);
  S.ui.pop = null;
  S.ui.palette = null;
  S.ui.modals = [];
  S.ui.mention = null;
  S.ui.subOpen = null;
  S.ui.drawerTab = S.ui.drawerTab || 'comments';
  render();
  const dr = $('.drawer');
  if (dr && !dr.contains(document.activeElement)) dr.focus({ preventScroll: true });
};
A.closeDrawer = () => {
  S.ui.drawer = null;
  S.ui.drawerFull = false;
  S.ui.subOpen = null;
  render();
};
A.skipToContent = () => {
  const c = $('#main-content');
  c?.focus();
};
A.projUp = el => A._projMove(el, -1);
A.projDown = el => A._projMove(el, 1);
A._projMove = (el, d) => {
  const vis = visibleProjects().map(p => p.id);
  const i = vis.indexOf(el.dataset.id);
  const j = i + d;
  if (j < 0 || j >= vis.length) return;
  const o = D().projOrder;
  const a = o.indexOf(vis[i]),
    b = o.indexOf(vis[j]);
  [o[a], o[b]] = [o[b], o[a]];
  S.ui.pop = null;
  save();
  render();
  toast(`Moved ${proj(el.dataset.id).name} ${d < 0 ? 'up' : 'down'}`, { ms: 1600 });
};
A.toggleDrawerFull = () => {
  S.ui.drawerFull = !S.ui.drawerFull;
  render();
};
A.toggleDrawerAdvanced = el => {
  const id = el.dataset.id;
  S.ui.drawerAdvanced[id] = !S.ui.drawerAdvanced[id];
  render();
};
A.taskAudience = el => {
  const t = task(el.dataset.id);
  const kind = el.dataset.kind === 'observers' ? 'observers' : 'participants';
  if (!t || !canWriteTask(t)) return toast('Bu görevin katılımcılarını değiştirme yetkiniz yok.', { kind: 'err' });
  const current = Array.isArray(t[kind]) ? t[kind] : [];
  const id = el.dataset.member;
  if (!id || id === t.assignee || id === t.creator) return;
  const person = mem(id);
  if (!current.includes(id) && (!person || person.status !== 'active' || (kind !== 'observers' && person.role === 'Guest'))) return toast('Bu hesap yalnızca uygun rol ve aktif durumla eklenebilir.', { kind:'err' });
  t[kind] = current.includes(id) ? current.filter(x => x !== id) : [...current, id];
  t.updated = Date.now();
  logAct(current.includes(id) ? 'removed from' : 'added to', t, (kind === 'observers' ? 'gözlemci: ' : 'katılımcı: ') + (mem(id)?.name || id));
  S.ui.audienceTask = null;
  S.ui.audienceKind = null;
  save();
  render();
};
A.taskAudienceMenu = el => {
  S.ui.audienceTask = el.dataset.id;
  S.ui.audienceKind = el.dataset.kind;
  render();
};

A.loadTaskProof = async el => {
  const id = el.dataset.id;
  try {
    const { openTaskProof } = await import('../features/task-proof.js');
    await openTaskProof('personal', id, file => {
      S.ui.deliveryDrafts ||= {};
      S.ui.deliveryDrafts[id] = { ...S.ui.deliveryDrafts[id], reference: 'TASK2-KANIT:' + file.id };
      render();
    });
  } catch (error) { toast(error.message); }
};
A.toggleDone = async el => {
  const t = task(el.dataset.id);
  if (!t) return;
  if(t.lifecycle){A.openTask({dataset:{id:t.id}});return;}
  const wasDone = t.status === 'done';
  if (hasTaskWorkspaceSession()) {
    if (el instanceof HTMLInputElement) el.checked = wasDone;
    try {
      const { required } = await taskProofAction('personal', t.id, 'list');
      if (required) {
        toast(wasDone ? 'Kapanmış denetimli görev için yeni bir takip görevi açın.' : 'Bu görev kanıt ve bağımsız yönetici onayıyla kapatılır.');
        return;
      }
    } catch (error) { toast(error.message); return; }
  }
  S.ui.pop = null;
  const changed = updateTask(t.id, { status: wasDone ? (t.prevStatus && t.prevStatus !== 'done' ? t.prevStatus : 'todo') : 'done' });
  if (!wasDone && changed) toast(`“${t.title}” tamamlandı`, { action: 'Geri al', onAction: () => updateTask(t.id, { status: t.prevStatus || 'todo' }) });
};
A.toggleFavTask = el => {
  const t = task(el.dataset.id);
  mutate(() => {
    t.fav = !t.fav;
  });
  S.ui.pop = null;
  toast(t.fav ? 'Added to favorites' : 'Removed from favorites', { ms: 1800 });
  render();
};
A.toggleFavProj = el => {
  const p = proj(el.dataset.id);
  mutate(() => {
    p.fav = !p.fav;
  });
  S.ui.pop = null;
  render();
  toast(p.fav ? `Added ${p.name} to favorites` : 'Removed from favorites', { ms: 1800 });
};
A.copyLink = el => {
  S.ui.pop = null;
  render();
  const d = el.dataset;
  if (d.id && task(d.id)) {
    const url = new URL(location.href);
    url.searchParams.set('gorev', d.id);
    url.hash = 'tasks';
    copy(url.href, 'Görev bağlantısı kopyalandı');
    return;
  }
  const url = new URL(location.href);
  const projectId = d.pid || (d.id && proj(d.id)?.id) || (d.fid && D().files.find((f) => f.id === d.fid)?.project);
  if (projectId) { url.searchParams.set('proje', projectId); url.searchParams.delete('gorev'); url.hash = 'project'; }
  copy(url.href, 'Bağlantı kopyalandı');
};
A.copyText = el => copy(el.dataset.text, 'Copied to clipboard');
A.copyEmail = el => {
  S.ui.pop = null;
  render();
  copy(mem(el.dataset.id).email, 'Email copied');
};
A.dupTask = async el => {
  const t = task(el.dataset.id);
  if (!t || !canReadTask(t)) return;
  const assignmentError = taskAssignmentError(t, D().members, D().projects, me());
  if (assignmentError) return toast(assignmentError, { kind:'err' });
  if (isFlowTask(t)) return toast('Akış görevini çoğaltmak için yeni kaynak numarasıyla bir iş akışı başlatın.', { kind: 'info' });
  S.ui.pop = null;
  let n;
  const created = await commitTaskWrite(() => {
    n = createTask({ ...JSON.parse(JSON.stringify(t)), id: uid('t'), key: undefined, creator:D().me, status:'todo', archived:false, archivedAt:null, title: t.title + ' (kopya)', created: Date.now(), fav: false });
  });
  if (!created) return;
  toast('Görev çoğaltıldı', { action: 'Aç', onAction: () => A.openTask({ dataset: { id: n.id } }) });
};
A.archiveTask = el => {
  const t = task(el.dataset.id);
  if (!t || !canWriteTask(t)) return toast('Bu görevi arşivleme yetkiniz yok.', { kind:'err' });
  if (isFlowTask(t) && t.status !== 'done') return toast('Açık iş akışını arşivlemeden önce teslim ve onayını tamamlayın.', { kind: 'info' });
  const snap = snapshot();
  S.ui.pop = null;
  if (S.ui.drawer === t.id) S.ui.drawer = null;
  mutate(() => {
    t.archived = true;
    t.archivedAt = Date.now();
    logAct('archived', t);
  });
  toast(`Archived “${t.title}”`, { action: 'Undo', onAction: () => restore(snap) });
};
export function deleteTasks(ids) {
  if (D().tasks.some((t) => ids.includes(t.id) && isFlowTask(t))) throw new Error('Akış geçmişi silinemez. Tamamlanan görevi arşivleyebilirsiniz.');
  const set = new Set(ids);
  D().tasks = D().tasks.filter(t => !set.has(t.id));
  D().tasks.forEach(t => (t.deps = t.deps.filter(d => !set.has(d))));
  D().comments = D().comments.filter(c => !set.has(c.task));
  if (set.has(S.ui.drawer)) S.ui.drawer = null;
  ids.forEach(i => S.ui.sel.delete(i));
}
A.delTask = el => {
  const t = task(el.dataset.id);
  S.ui.pop = null;
  if (!t) return;
  if (!canWriteTask(t)) return toast('Bu görevi silme yetkiniz yok.', { kind:'err' });
  if (isFlowTask(t)) return toast('Akış geçmişi korunur. Tamamlanan görevi arşivleyebilirsiniz.', { kind: 'info' });
  const run = () => {
    const snap = snapshot();
    if (mutate(() => deleteTasks([t.id]))) toast(`Deleted “${t.title}”`, { action: 'Undo', onAction: () => restore(snap) });
  };
  if (S.prefs.confirmDel === false && !el.dataset.demo) return run();
  confirmDlg({
    title: 'Görev silinsin mi?',
    body: `<b>${esc(t.title)}</b>${t.subtasks.length ? `, its ${t.subtasks.length} subtasks,` : ''} and ${commentsOf(t.id).length} comment${commentsOf(t.id).length === 1 ? '' : 's'} will be permanently deleted.`,
    ok: 'Görevi sil',
    danger: true,
    run,
  });
};
A.editTask = el => {
  const t = task(el.dataset.id);
  if (!t) return;
  if (!canWriteTask(t)) return toast('Bu görevi düzenleme yetkiniz yok.', { kind:'err' });
  S.ui.form = {
    id: uid('t'),
    original: structuredClone(t),
    title: t.title,
    desc: (t.desc || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
    project: t.project,
    status: t.status,
    reviewerId:t.reviewerId||'',participants:[...(t.participants||[])],observers:[...(t.observers||[])],
    assignee: t.assignee,
    priority: t.priority,
    due: t.due,
    ...(isHostedDemo && { dueTime: taskDueTime(t) || null }),
    start: t.start,
    labels: [...t.labels],
    subtasks: t.subtasks.map(s => ({ ...s })),
    files: [],
    recur: t.recur,
    more: false,
  };
  S.ui.errors = {};
  openModal({ type: 'task', edit: t.id });
};
A.newTask = el => {
  if (me()?.role === 'Guest') {
    toast('İzleyici rolü görev oluşturamaz.', { kind: 'info' });
    return;
  }
  const d = el?.dataset || {};
  const pid =
    d.project ||
    curProjectId() ||
    projectFromKey(S.ui.composer?.ctx) ||
    (S.ui.drawer && task(S.ui.drawer)?.project) ||
    visibleProjects().find(p => canCreateInProject(p) && p.status !== 'complete')?.id;
  const selected = canCreateInProject(proj(pid)) ? pid : visibleProjects().find(canCreateInProject)?.id;
  if (!selected) {
    toast('Görev oluşturmak için bir projeye erişiminiz olmalı.', { kind: 'info' });
    return;
  }
  S.ui.form = {
    id: uid('t'), title: '', reviewerId:'',participants:[],observers:[],
    desc: '',
    project: selected,
    status: 'todo',
    assignee: d.assignee || D().me,
    priority: 'medium',
    due: d.due || null,
    start: null,
    labels: [],
    subtasks: [],
    files: [],
    recur: null,
    more: S.ui.form?.more || false,
  };
  S.ui.errors = {};
  openModal({ type: 'task' });
};
IN.form = el => {
  S.ui.form[el.dataset.f] = el.value;
  if (el.dataset.f === 'title' && S.ui.errors.title && el.value.trim()) {
    S.ui.errors.title = null;
    render();
  }
};
IN.formMore = el => {
  S.ui.form.more = el.checked;
};
IN.formFiles = el => {
  [...el.files].forEach(f => S.ui.form.files.push({ file:f, name: f.name, size: fsize(f.size), type: fileType(f.name) }));
  render();
};
KEY.formAddSub = el => {
  const v = el.value.trim();
  if (!v) return;
  S.ui.form.subtasks.push({ id: uid('s'), title: v, done: false });
  render();
  setTimeout(() => $('#f-sub')?.focus(), 0);
};
A.formRmSub = el => {
  S.ui.form.subtasks.splice(+el.dataset.i, 1);
  render();
};
A.formRmFile = el => {
  S.ui.form.files.splice(+el.dataset.i, 1);
  render();
};
A.submitTask = async () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  if (m?.type !== 'task' || m.busy || S.ui.commitBusy) return;
  const f = S.ui.form;
  const title = ($('#f-title')?.value ?? f.title).trim();
  f.title = title;
  f.desc = $('#f-desc')?.value ?? f.desc;
  if (!title || title.length > 500) {
    S.ui.errors.title = !title ? 'Görev adını girin.' : 'Görev adı en fazla 500 karakter olabilir.';
    render();
    $('#f-title')?.focus();
    return;
  }
  S.ui.errors = {};
  const files = [], actualFiles=f.files.map(x=>x.file).filter(Boolean);
  const base = {
    title,
    project: f.project,
    status: f.status,
    assignee: f.assignee,
    priority: f.priority,
    due: f.due,
    ...(isHostedDemo && (f.dueTime || task(m.edit)?.dueTime) && { dueTime: taskDueTime(f) || null }),
    start: f.start && f.due && f.start > f.due ? f.due : f.start,
    labels: f.labels,
    recur: f.recur,
    ...(typeof f.reviewerId==='string'&&{reviewerId:f.reviewerId,participants:f.participants||[],observers:f.observers||[]}),
    subtasks: f.subtasks,
  };
  if(!new URLSearchParams(location.search).has('demo')&&base.reviewerId&&(base.reviewerId===base.assignee||!D().members.some(p=>p.id===base.reviewerId&&p.status==='active'&&['Owner','Admin'].includes(p.role))))return toast('Onaylayıcı aktif, yetkili ve sorumludan farklı bir yönetici olmalı.',{kind:'err'});
  const assignmentError = taskAssignmentError(base, D().members, D().projects, m.edit ? null : me());
  if (assignmentError) { toast(assignmentError, { kind: 'err' }); return; }
  if (m.edit) {
    const t = task(m.edit);
    if (!t || !canWriteTask(t)) return toast('Bu görevi düzenleme yetkiniz yok.', { kind:'err' });
    const original = f.original || structuredClone(t);
    const requested = { ...base };
    if (f.desc !== (original.desc || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim())
      requested.desc = f.desc ? `<p>${esc(f.desc)}</p>` : '';
    m.busy = true; render();
    const committed = await commitTaskWrite(() => {
      const current = task(m.edit);
      if (!current || !canWriteTask(current)) throw new Error('Görev silinmiş veya düzenleme yetkiniz değişmiş. Listeyi yenileyin.');
      const patch = prepareTaskEdit(original, current, requested);
      if (workflowBlocksStatus(current, patch.status)) throw new Error('Görev durumunu ilgili iş akışı ekranından değiştirin.');
      if (isFlowTask(current) && ['assignee', 'project'].some(key => Object.hasOwn(patch, key) && patch[key] !== current[key]))
        throw new Error('Akış sorumlusunu İK sorumluluk devri üzerinden değiştirin.');
      applyPatch(current, patch);
      (current.attachments ||= []).push(...files);
    });
    m.busy = false;
    if (!committed) { render(); return; }
    if(actualFiles.length)await uploadLocalFiles(actualFiles,{task:m.edit,project:t.project});
    if(isHostedDemo)await removePrivateDraft(D().me,m.edit).catch(()=>{});
    S.ui.modals.pop();
    render();
    toast('Değişiklikler kaydedildi.');
    return;
  }
  let t;
  m.busy = true; render();
  const committed = await commitTaskWrite(() => {
    t = createTask({ ...base, id:f.id || (f.id=uid('t')), desc: f.desc ? `<p>${esc(f.desc)}</p>` : '', attachments: files });
    files.forEach(x => D().files.unshift({ ...x, project: t.project, task: t.id }));
  });
  m.busy = false;
  if (!committed) { render(); return; }
  t = task(t.id) || t;
  if(actualFiles.length)await uploadLocalFiles(actualFiles,{task:t.id,project:t.project});
  if(isHostedDemo)await removePrivateDraft(D().me,f.id).catch(()=>{});
  if (f.more) {
    Object.assign(f, { id:uid('t'), title: '', desc: '', subtasks: [], files: [] });
    render();
    setTimeout(() => $('#f-title')?.focus(), 0);
    toast(`${t.title} (${t.key}) oluşturuldu.`, { ms: 3000 });
    return;
  }
  S.ui.modals.pop();
  fxSet({ added: t.id });
  render();
  toast(`${t.title} (${t.key}) · ${proj(t.project).name} içinde oluşturuldu`, { action: 'Aç', onAction: () => A.openTask({ dataset: { id: t.id } }) });
};

/* inline composer */
A.startComposer = el => {
  S.ui.composer = { ctx: el.dataset.ctx, group: el.dataset.group, gb: JSON.parse(el.dataset.gb || '{}') };
  S.ui.pop = null;
  render();
  setTimeout(() => $('#composer-in')?.focus(), 0);
};
A.cancelComposer = () => {
  S.ui.composer = null;
  render();
};
KEY.commitComposer = () => A.commitComposer();
A.commitComposer = async () => {
  const c = S.ui.composer;
  const el = $('#composer-in');
  const v = el?.value.trim();
  if (!c) return;
  if (c.busy || S.ui.commitBusy) return;
  if (!v) {
    A.cancelComposer();
    return;
  }
  if (v.length > 500) { toast('Görev adı en fazla 500 karakter olabilir.', { kind:'err' }); return; }
  const f = { title: v, ...c.gb };
  f.project = f.project || projectFromKey(c.ctx) || curProjectId() || 'p1';
  if (c.ctx === 'mytasks') f.assignee = D().me;
  c.busy = true; c.value = v; f.id = c.draftId || (c.draftId=uid('t'));
  const error = taskAssignmentError(f, D().members, D().projects, me());
  if (error) { c.busy=false; toast(error, {kind:'err'}); return; }
  const saved = await commitTaskWrite(() => createTask(f));
  c.busy = false;
  if (saved) { c.value = ''; c.draftId = null; }
  render();
  if (!saved && $('#composer-in')) $('#composer-in').value = v;
  setTimeout(() => $('#composer-in')?.focus(), 0);
};
KEY.commitTitle = el => DBL._commitTitle(el);
DBL.editTitle = el => {
  const row = el.closest('[data-task-row]');
  if (!row) return;
  S.ui.drawer = null;
  S.ui.editCell = { id: row.dataset.taskRow, f: 'title' };
  render();
  const i = $('#edit-title');
  if (i) {
    i.focus();
    i.select();
  }
};
DBL._commitTitle = el => {
  const c = S.ui.editCell;
  if (!c) return;
  S.ui.editCell = null;
  const v = el.value.trim();
  if (v && v !== task(c.id).title) updateTask(c.id, { title: v });
  else render();
};
DBL.editCell = el => {
  S.ui.drawer = null;
  S.ui.editCell = { id: el.dataset.id || el.closest('[data-id]').dataset.id, f: el.dataset.f };
  render();
  const i = $('#edit-cell');
  if (i) {
    i.focus();
    i.select();
  }
};
A.editCell = el => DBL.editCell(el);
KEY.commitCell = el => {
  const c = S.ui.editCell;
  if (!c) return;
  S.ui.editCell = null;
  const v = el.value.trim();
  if (c.f === 'title' && !v) {
    render();
    return;
  }
  updateTask(c.id, { [c.f]: v || null });
};
BLUR.commitCell = el => KEY.commitCell(el);
BLUR.commitTitle = el => DBL._commitTitle(el);
IN.drawerTitleDraft=el=>{
  S.ui.drawerTitleDrafts ||= {};
  S.ui.drawerTitleDrafts[el.dataset.id]={value:el.value,base:el.dataset.editBase??el.defaultValue};
};
A.resetDrawerTitle=el=>{if(S.ui.drawerTitleDrafts)delete S.ui.drawerTitleDrafts[el.dataset.id];render();};
BLUR.commitDrawerTitle = async el => {
  const id=el.dataset.id,t=task(id),v=el.value.trim(),base=el.dataset.editBase??el.defaultValue;
  if(!t||!v)return;
  if(v===t.title){if(S.ui.drawerTitleDrafts)delete S.ui.drawerTitleDrafts[id];return;}
  IN.drawerTitleDraft(el);
  const conflict=()=>{const current=task(id);if(!current||(current.title!==base&&current.title!==v))throw Error('Başlık başka bir kullanıcı tarafından değişti. Taslağınız korundu; güncel başlıkla karşılaştırın.');};
  try{conflict();}catch(error){toast(error.message,{kind:'err'});return;}
  if(!new URLSearchParams(location.search).has('demo')){
    const saved=await commitTaskWrite(()=>{conflict();applyPatch(task(id),{title:v});});
    if(saved&&S.ui.drawerTitleDrafts?.[id]?.value===el.value)delete S.ui.drawerTitleDrafts[id];
    render();return;
  }
  try{conflict();if(updateTask(id,{title:v})&&S.ui.drawerTitleDrafts?.[id]?.value===el.value)delete S.ui.drawerTitleDrafts[id];}
  catch(error){toast(error.message,{kind:'err'});render();}
};
KEY.blur = el => el.blur();

/* subtasks */
A.toggleSub = el => {
  const t = task(el.dataset.id);
  const s = t.subtasks.find(x => x.id === el.dataset.sid);
  if (!s.done) fxSet({ done: s.id });
  mutate(() => {
    s.done = !s.done;
    logAct(s.done ? 'completed subtask on' : 'reopened subtask on', t, `“${s.title}”`);
  });
};
A.rmSub = el => {
  const t = task(el.dataset.id);
  mutate(() => {
    t.subtasks = t.subtasks.filter(x => x.id !== el.dataset.sid);
  });
};
KEY.addSub = el => {
  const t = task(el.dataset.id);
  const v = el.value.trim();
  if (!v) return;
  const nid = uid('s');
  fxSet({ added: nid });
  mutate(() => {
    t.subtasks.push({ id: nid, title: v, done: false });
    logAct('added subtask to', t, `“${v}”`);
  });
  setTimeout(() => $('#d-sub')?.focus(), 0);
};
A.expandRow = el => {
  S.ui.openTasks[el.dataset.id] = !S.ui.openTasks[el.dataset.id];
  render();
};

/* attachments */
A.rmAttach = el => {
  const t = task(el.dataset.id);
  const f = t.attachments.find(a => a.id === el.dataset.aid);
  mutate(() => {
    t.attachments = t.attachments.filter(a => a.id !== el.dataset.aid);
    logAct('removed a file from', t);
  });
  toast(`Removed ${f.name}`);
};
A.filePreview = el => {
  const t = task(el.dataset.tid);
  const f = t.attachments.find(a => a.id === el.dataset.aid);
  openModal({ type: 'filePreview', file: f, tid: t.id });
};
A.previewFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  if (f) openModal({ type: 'filePreview', file: f, tid: f.task });
};
export function handleFiles(files,ctx){return uploadLocalFiles(files,ctx);}

IN.uploadFiles = el => {
  handleFiles(el.files, { project: el.dataset.project, task: el.dataset.task });
  el.value = '';
};

/* comments */
IN.draft = el => {
  const id = el.dataset.id;
  S.ui.drafts[id] = el.value;
  const before = el.value.slice(0, el.selectionStart);
  const m = before.match(/(?:^|\s)@([A-Za-z]*)$/);
  const prev = JSON.stringify(S.ui.mention);
  S.ui.mention = m ? { tid: id, q: m[1] } : null;
  if (prev !== JSON.stringify(S.ui.mention)) render();
  if (el.dataset.autosize != null) autosize(el);
};
A.pickMention = el => {
  const id = el.dataset.id;
  const d = S.ui.drafts[id] || '';
  S.ui.drafts[id] = d.replace(/@([A-Za-z]*)$/, '@' + el.dataset.name + ' ');
  S.ui.mention = null;
  render();
  const ta = $('#d-cmt');
  if (ta) {
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
};
A.insertAt = el => {
  const id = el.dataset.id;
  const d = S.ui.drafts[id] || '';
  S.ui.drafts[id] = d + (d && !d.endsWith(' ') ? ' @' : '@');
  S.ui.mention = { tid: id, q: '' };
  render();
  const ta = $('#d-cmt');
  if (ta) {
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
};
KEY.postComment = el => A.postComment(el);
A.postComment = el => {
  const id = el.dataset.id;
  const txt = (S.ui.drafts[id] || '').trim();
  if (!txt) {
    $('#d-cmt, #inbox-reply')?.focus();
    return;
  }
  const t = task(id);
  if (!canWriteTask(t)) return toast('Bu göreve yorum yazma yetkiniz yok.', { kind:'err' });
  if (
    mutate(() => {
      D().comments.push({ id: uid('c'), task: id, by: D().me, at: Date.now(), text: txt, re: {} });
      logAct('commented on', t);
      S.ui.drafts[id] = '';
      S.ui.mention = null;
      S.ui.drawerTab = 'comments';
    })
  ) {
    if (S.ui.route === 'inbox') toast('Yanıt gönderildi');
  }
};
A.delComment = el => {
  const c = D().comments.find(x => x.id === el.dataset.id);
  const snap = snapshot();
  mutate(() => {
    D().comments = D().comments.filter(x => x !== c);
  });
  toast('Comment deleted', { action: 'Undo', onAction: () => restore(snap) });
};
A.react = el => {
  const c = D().comments.find(x => x.id === el.dataset.id);
  const e = el.dataset.e;
  S.ui.pop = null;
  mutate(() => {
    c.re = c.re || {};
    const l = c.re[e] || [];
    c.re[e] = l.includes(D().me) ? l.filter(x => x !== D().me) : [...l, D().me];
  });
};

/* rich text description */
document.addEventListener('mousedown', e => {
  const b = e.target.closest('[data-cmd]');
  if (!b) return;
  e.preventDefault();
  const [cmd, arg] = b.dataset.cmd.split(':');
  if (cmd === 'createLink') {
    const s = String(getSelection());
    if (/^https?:\/\//.test(s)) document.execCommand('createLink', false, s);
    else toast('Select a URL starting with https:// to turn it into a link', { kind: 'info' });
  } else document.execCommand(cmd, false, arg ? `<${arg}>` : null);
  const ed = $('#d-desc');
  if (ed) {
    const t = task(ed.dataset.rte);
    if(!canWriteTask(t)||t.lifecycle?.stage==="closed"){render();return;}
    t.desc = sanitizeHtml(ed.innerHTML);
    save();
  }
});
document.addEventListener('input', e => {
  const ed = e.target.closest?.('[data-rte]');
  if (!ed) return;
  const t = task(ed.dataset.rte);
  if (t) {
    if(!canWriteTask(t)||t.lifecycle?.stage==="closed"){render();return;}
    t.desc = sanitizeHtml(ed.innerHTML);
    t.updated = Date.now();
    save();
  }
});

/* selection & bulk */
A.selRow = el => {
  const id = el.dataset.id;
  S.ui.sel.has(id) ? S.ui.sel.delete(id) : S.ui.sel.add(id);
  render();
};
A.selAll = el => {
  const ids = $$('[data-task-row]', el.closest('.tlist')).map(r => r.dataset.taskRow);
  const all = ids.every(i => S.ui.sel.has(i));
  ids.forEach(i => (all ? S.ui.sel.delete(i) : S.ui.sel.add(i)));
  render();
};
A.clearSel = () => {
  S.ui.sel.clear();
  render();
};
A.bulkSet = el => {
  const f = el.dataset.f;
  const v = el.dataset.v || null;
  const selected = [...S.ui.sel].map(task).filter(Boolean);
  S.ui.pop = null;
  if (f === 'status' && selected.some(t => workflowBlocksStatus(t, v))) {
    render();
    return;
  }
  if (mutate(() => selected.forEach(t => applyPatch(t, { [f]: v })))) toast(`Updated ${selected.length} task${selected.length > 1 ? 's' : ''}`);
};
A.bulkDelete = () => {
  const ids = [...S.ui.sel];
  if (ids.some((id) => isFlowTask(task(id)))) return toast('Akış görevlerinin denetim geçmişi korunur. Bu görevler silinemez.', { kind: 'info' });
  confirmDlg({
    title: `Delete ${ids.length} task${ids.length > 1 ? 's' : ''}?`,
    body: 'The selected tasks, their subtasks, and comments will be permanently deleted.',
    ok: `Delete ${ids.length} task${ids.length > 1 ? 's' : ''}`,
    danger: true,
    run: () => {
      const snap = snapshot();
      if (mutate(() => deleteTasks(ids))) toast(`Deleted ${ids.length} tasks`, { action: 'Undo', onAction: () => restore(snap) });
    },
  });
};

/* views: sort, group, filters, columns */
A.sortBy = el => {
  const v = viewOf(el.dataset.key);
  const f = el.dataset.f;
  if (S.ui.justResized) return;
  v.sort = v.sort.f === f ? { f, dir: -v.sort.dir } : { f, dir: 1 };
  save();
  render();
};
A.setSort = el => {
  const v = viewOf(el.dataset.key);
  v.sort = { f: el.dataset.v, dir: v.sort.dir || 1 };
  S.ui.pop = null;
  save();
  render();
};
A.setSortDir = el => {
  viewOf(el.dataset.key).sort.dir = +el.dataset.v;
  save();
  render();
};
A.setGroup = el => {
  viewOf(el.dataset.key).group = el.dataset.v;
  S.ui.pop = null;
  save();
  render();
};
A.toggleGroup = el => {
  const gk = el.dataset.gk;
  S.ui.collapsedGroups[gk] = el.getAttribute('aria-expanded') === 'true';
  render();
};
A.setViewMode = el => {
  viewOf(el.dataset.key).mode = el.dataset.v;
  save();
  render();
};
A.toggleCol2 = el => {
  const v = viewOf(el.dataset.key);
  const c = el.dataset.v;
  v.hidden = v.hidden.includes(c) ? v.hidden.filter(x => x !== c) : [...v.hidden, c];
  save();
  render();
};
A.operationCols = el => {
  const view = viewOf(el.dataset.key);
  if (view.previousColumns) {
    view.hidden = view.previousColumns.hidden;
    view.colW = view.previousColumns.colW;
    delete view.previousColumns;
  } else {
    view.previousColumns = {hidden:[...view.hidden], colW:{...view.colW}};
    view.hidden = defaultHiddenColumns();
    view.colW = {};
  }
  S.ui.pop = null;
  save();
  render();
};
A.resetCols = el => {
  viewOf(el.dataset.key).colW = {};
  S.ui.pop = null;
  save();
  render();
};
IN.viewQ = el => {
  viewOf(el.dataset.key).q = el.value;
  render();
};
A.addFilter = el => {
  const v = viewOf(el.dataset.key);
  v.filters.push({ f: el.dataset.f, op: 'is', v: [] });
  if (S.ui.pop?.type === 'filter') S.ui.pop.edit = v.filters.length - 1;
  else {
    const r = el.getBoundingClientRect();
    S.ui.pop = { type: 'filter', key: el.dataset.key, x: r.left, y: r.bottom + 4, edit: v.filters.length - 1 };
  }
  save();
  render();
};
A.fEdit = el => {
  const p = S.ui.pop;
  p.edit = p.edit === +el.dataset.i ? null : +el.dataset.i;
  render();
};
A.fToggleVal = el => {
  const f = viewOf(el.dataset.key).filters[+el.dataset.i];
  const x = el.dataset.v;
  f.v = f.v.includes(x) ? f.v.filter(y => y !== x) : [...f.v, x];
  save();
  render();
};
A.rmFilter = el => {
  const v = viewOf(el.dataset.key);
  v.filters.splice(+el.dataset.i, 1);
  if (S.ui.pop && S.ui.pop.type === 'fvals') S.ui.pop = null;
  if (S.ui.pop?.type === 'filter') S.ui.pop.edit = null;
  save();
  render();
};
A.clearFilters = el => {
  const v = viewOf(el.dataset.key);
  v.filters = [];
  if(v.hub) Object.assign(v.hub,{role:el.dataset.key==='mytasks'?'assignee':'all',project:'',status:'all'});
  v.q = '';
  S.ui.pop = null;
  save();
  render();
};
IN.fField = el => {
  const f = viewOf(el.dataset.key).filters[+el.dataset.i];
  f.f = el.value;
  f.v = [];
  S.ui.pop.edit = +el.dataset.i;
  save();
  render();
};
IN.fOp = el => {
  viewOf(el.dataset.key).filters[+el.dataset.i].op = el.value;
  save();
  render();
};
A.saveView = el => {
  const k = 'p:' + el.dataset.id;
  openModal({ type: 'saveView', pid: el.dataset.id, nf: viewOf(k).filters.length });
};
A.saveViewSubmit = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const name = $('#sv-name').value.trim() || 'Untitled view';
  const type = $('#sv-type').value;
  const sv = { id: uid('v'), project: m.pid, name, type, filters: JSON.parse(JSON.stringify(viewOf('p:' + m.pid).filters)) };
  D().savedViews.push(sv);
  save();
  S.ui.modals.pop();
  go('project', { id: m.pid, tab: 'v:' + sv.id }, { tab: true });
  toast(`Saved view “${name}”`);
};
A.renameView = el => {
  const v = D().savedViews.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  openModal({
    type: 'prompt',
    title: 'Rename view',
    label: 'View name',
    value: v.name,
    run: val => {
      if (val) {
        v.name = val;
        save();
      }
    },
  });
};
A.delView = el => {
  const v = D().savedViews.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  D().savedViews = D().savedViews.filter(x => x !== v);
  save();
  if (S.ui.params.tab === 'v:' + v.id) go('project', { id: v.project, tab: 'list' }, { tab: true });
  else render();
  toast(`Deleted view “${v.name}”`);
};

/* board column menu */
A.toggleCol = el => {
  delete S.ui.collapsedCols[el.dataset.ck];
  render();
};
A.colCollapse = el => {
  S.ui.collapsedCols[S.ui.pop.key + ':' + el.dataset.id] = true;
  S.ui.pop = null;
  render();
};
A.colAdd = el => {
  const key = S.ui.pop.key;
  const pid = projectFromKey(key);
  S.ui.pop = null;
  A.startComposer({ dataset: { ctx: key, group: el.dataset.id, gb: JSON.stringify({ status: el.dataset.id, ...(pid ? { project: pid } : {}) }) } });
};
function takeColumnSelection(el) {
  const menu = S.ui.pop;
  S.ui.pop = null;
  const tasks = menu?.ctx === 'column' && menu.id === el.dataset.id && menu.columnIds && columnPreview(menu);
  if (!tasks?.length || S.ui.offline) {
    render();
    toast(S.ui.offline ? 'Çevrimiçiyken tekrar deneyin.' : 'Görevler değişti. Sütun menüsünü yeniden açın.', { kind: 'info' });
    return [];
  }
  return tasks;
}
A.colDoneAll = el => {
  const ts = takeColumnSelection(el);
  if (!ts.length || el.dataset.id === 'done') return;
  if(ts.some(t=>t.lifecycle)){toast('Bu görevler kabul, kanıt ve onay adımlarından ayrı ayrı ilerletilir.',{kind:'info'});render();return;}
  const snap = snapshot();
  if (mutate(() => ts.forEach(t => applyPatch(t, { status: 'done' }))))
    toast(`${ts.length} görev tamamlandı.`, { action: 'Undo', onAction: () => restore(snap) });
};
A.colArchive = el => {
  const ts = takeColumnSelection(el);
  if (!ts.length || el.dataset.id !== 'done') return;
  const snap = snapshot();
  if (
    mutate(() =>
      ts.forEach(t => {
        t.archived = true;
        t.archivedAt = Date.now();
      }),
    )
  )
    toast(`${ts.length} görev arşivlendi.`, { action: 'Undo', onAction: () => restore(snap) });
};
A.colSortPrio = el => {
  const ts = takeColumnSelection(el).sort((a, b) => PR[b.priority].w - PR[a.priority].w);
  if (!ts.length) return;
  const base = Math.min(...ts.map(t => t.order));
  mutate(() => ts.forEach((t, i) => (t.order = base + i * 0.001)));
};

/* calendar & timeline */
A.calNav = el => {
  const d = +el.dataset.d;
  const cur = parse(S.ui.calDate);
  S.ui.calDate = d === 0 ? iso(TODAY) : S.ui.calMode === 'month' ? iso(new Date(cur.getFullYear(), cur.getMonth() + d, 1)) : iso(addD(cur, d * 7));
  render();
};
A.tlToday = () => {
  const r = $('#tl-right');
  if (r) r.scrollTo({ left: Math.max(0, +$('.tl').dataset.tlToday - 160), behavior: 'smooth' });
};
IN.tlGroup = el => {
  S.ui.tlGroup = el.value;
  render();
};

/* projects */
IN.projQ = el => {
  S.ui.projQ = el.value;
  render();
};
IN.projStatus = el => {
  S.ui.projStatus = el.value;
  render();
};
IN.projSort = el => {
  S.ui.projSort = el.value;
  render();
};
A.clearProjFilters = () => {
  S.ui.projQ = '';
  S.ui.projStatus = 'all';
  render();
};
A.newProject = () => {
  S.ui.pform = { name: '', desc: '', icon: 'folder', color: 'indigo', team: me().team, lead: D().me, due: dOff(30), tmpl: 'blank' };
  S.ui.errors = {};
  S.ui.pop = null;
  openModal({ type: 'project' });
};
A.editProject = el => {
  const p = proj(el.dataset.id);
  S.ui.pop = null;
  S.ui.pform = { name: p.name, desc: p.desc, icon: p.icon, color: p.color, team: p.team, lead: p.lead, due: p.due, tmpl: 'blank' };
  S.ui.errors = {};
  openModal({ type: 'project', edit: p.id });
};
IN.pform = el => {
  S.ui.pform[el.dataset.f] = el.value;
  if (el.dataset.f === 'name' && S.ui.errors.pname && el.value.trim()) {
    S.ui.errors.pname = null;
    render();
  }
};
A.pformSet = el => {
  S.ui.pform[el.dataset.f] = el.dataset.v;
  if (el.dataset.f === 'tmpl') {
    const t = TEMPLATES.find(x => x.id === el.dataset.v);
    if (t && S.ui.pform.icon === 'folder') S.ui.pform.icon = t.icon === 'file' ? 'folder' : t.icon;
  }
  render();
};
export function makeKey(name) {
  let k = name
    .split(/\s+/)
    .map(w => w[0] || '')
    .join('')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);
  if (k.length < 2)
    k =
      name
        .replace(/[^A-Za-z]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'PRJ';
  while (D().projects.some(p => p.key === k)) k += 'X';
  return k;
}
export function createProject(f, tmplId) {
  const p = {
    id: uid('p'),
    key: makeKey(f.name),
    name: f.name,
    icon: f.icon,
    color: f.color,
    status: 'planning',
    team: f.team,
    lead: f.lead,
    due: f.due || dOff(30),
    start: dOff(0),
    fav: false,
    members: [...new Set([D().me, f.lead])],
    desc: f.desc || 'No description yet.',
    milestones: [],
    last: 0,
  };
  D().projects.push(p);
  D().projOrder.unshift(p.id);
  D().activity.unshift({ id: uid('a'), by: D().me, verb: 'created project', task: null, project: p.id, at: Date.now(), extra: '' });
  const tm = TEMPLATES.find(t => t.id === tmplId);
  (tm?.tasks || []).forEach((title, i) =>
    createTask({
      project: p.id,
      title,
      status: i === 0 ? 'todo' : 'backlog',
      assignee: i === 0 ? D().me : null,
      priority: i === 0 ? 'high' : 'medium',
      due: dOff(5 + i * 5),
      start: dOff(i * 5),
    }),
  );
  return p;
}
A.submitProject = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const f = S.ui.pform;
  f.name = ($('#p-name')?.value || '').trim();
  f.desc = $('#p-desc')?.value || '';
  if (!f.name) {
    S.ui.errors.pname = 'Give the project a name';
    render();
    $('#p-name')?.focus();
    return;
  }
  if (m.edit) {
    const p = proj(m.edit);
    if (
      mutate(() =>
        Object.assign(p, {
          name: f.name,
          desc: f.desc,
          icon: f.icon,
          color: f.color,
          team: f.team,
          lead: f.lead,
          due: f.due,
          members: [...new Set([...p.members, f.lead])],
        }),
      )
    ) {
      S.ui.modals.pop();
      render();
      toast('Project updated');
    }
    return;
  }
  let p;
  if (
    !mutate(() => {
      p = createProject(f, f.tmpl);
    })
  )
    return;
  S.ui.modals.pop();
  go('project', { id: p.id, tab: f.tmpl === 'blank' ? 'overview' : S.prefs.defaultTab || 'board' });
  toast(`Created ${p.name}${tasksOf(p.id).length ? ` with ${tasksOf(p.id).length} starter tasks` : ''}`);
};
A.dupProject = el => {
  const p = proj(el.dataset.id);
  S.ui.pop = null;
  let n;
  mutate(() => {
    n = createProject({ ...p, name: p.name + ' copy' }, 'blank');
    tasksOf(p.id).forEach(t => createTask({ ...JSON.parse(JSON.stringify(t)), id: uid('t'), key: undefined, project: n.id, status: 'todo' }));
  });
  toast(`Duplicated ${p.name}`, { action: 'Open', onAction: () => go('project', { id: n.id }) });
};
A.archiveProject = el => {
  const p = proj(el.dataset.id);
  if (D().tasks.some((t) => t.project === p.id && isFlowTask(t) && t.status !== 'done')) return toast('Bu projede açık iş akışı var. Önce teslim ve onayını tamamlayın.', { kind: 'info' });
  S.ui.pop = null;
  confirmDlg({
    title: `Archive ${p.name}?`,
    body: 'The project will be hidden from the sidebar and project lists. Tasks, files, and comments are kept, and you can restore it from Settings → Projects.',
    ok: 'Archive project',
    icon: 'archive',
    run: () => {
      const snap = snapshot();
      if (
        mutate(() => {
          p.archived = true;
          p.archivedAt = Date.now();
        })
      ) {
        if (S.ui.route === 'project' && S.ui.params.id === p.id) go('projects');
        toast(`Archived ${p.name}`, { action: 'Undo', onAction: () => restore(snap) });
      }
    },
  });
};
A.restoreProject = el => {
  const p = proj(el.dataset.id);
  mutate(() => {
    p.archived = false;
    p.archivedAt = null;
  });
  toast(`Restored ${p.name}`);
};
A.delProject = el => {
  const p = proj(el.dataset.id);
  if (D().tasks.some((t) => t.project === p.id && isFlowTask(t))) return toast('Bu projede iş akışı geçmişi var. Silme işlemi kullanılamaz.', { kind: 'info' });
  S.ui.pop = null;
  const n = tasksOf(p.id).length;
  confirmDlg({
    title: `Delete ${p.name}?`,
    body: `This permanently deletes the project and its <b>${n} task${n === 1 ? '' : 's'}</b>, files, and comments for everyone. This can't be undone.`,
    ok: 'Delete project',
    danger: true,
    typeName: p.name,
    run: () => {
      const snap = snapshot();
      if (
        mutate(() => {
          const ids = tasksOf(p.id).map(t => t.id);
          D()
            .tasks.filter(t => t.project === p.id)
            .forEach(t => ids.push(t.id));
          deleteTasks(ids);
          D().projects = D().projects.filter(x => x !== p);
          D().projOrder = D().projOrder.filter(x => x !== p.id);
          D().files = D().files.filter(f => f.project !== p.id);
        })
      ) {
        if (S.ui.route === 'project' && S.ui.params.id === p.id) go('projects');
        toast(`Deleted ${p.name}`, { action: 'Undo', onAction: () => restore(snap) });
      }
    },
  });
};
A.requestAccess = el => {
  const p = proj(el.dataset.id);
  toast(`Access requested. We'll notify you when ${mem(p?.lead)?.name || 'the owner'} responds.`);
};

/* sharing & invites */
A.share = el => {
  const id = el.dataset.id || curProjectId();
  S.ui.shareQ = '';
  S.ui.pop = null;
  openModal({ type: 'share', id });
};
IN.shareQ = el => {
  S.ui.shareQ = el.value;
  render();
};
A.shareAdd = el => {
  const p = proj(el.dataset.id);
  const m = mem(el.dataset.mid);
  if(!new URLSearchParams(location.search).has('demo')&&m?.status!=='active')return toast('Önce İK merkezindeki etkin giriş hesabını kontrol edin.',{kind:'err'});
  mutate(() => {
    p.members.push(m.id);
  });
  S.ui.shareQ = '';
  render();
  toast(`${m.name} can now edit ${p.name}`);
};
A.shareInvite = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const p = proj(m.id);
  const v = ($('#share-in')?.value || '').trim();
  const perm = $('#share-perm')?.value;
  if (!v) {
    $('#share-in')?.focus();
    return;
  }
  const ex = D().members.find(x => x.email.toLowerCase() === v.toLowerCase() || x.name.toLowerCase() === v.toLowerCase());
  if (ex) {
    if(!new URLSearchParams(location.search).has('demo')&&ex.status!=='active')return toast('Bu kişinin etkin giriş hesabı yok. Erişimini İK merkezinden kontrol edin.',{kind:'err'});
    if (!p.members.includes(ex.id))
      mutate(() => {
        p.members.push(ex.id);
        p.perms = p.perms || {};
        p.perms[ex.id] = perm;
      });
    S.ui.shareQ = '';
    render();
    toast(`Shared with ${ex.name}`);
    return;
  }
  if (!/^\S+@\S+\.\S+$/.test(v)) {
    toast('Enter a valid email address, like name@company.com', { kind: 'err' });
    return;
  }
  if(centralAccountAction('create'))return;
  const nm = v
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
  mutate(() => {
    const id = uid('m');
    D().members.push({ id, name: nm, email: v, role: 'Guest', team: p.team, title: 'Guest', c: '#6B7280', status: 'invited', last: null, tz: '—' });
    p.members.push(id);
    p.perms = p.perms || {};
    p.perms[id] = perm;
  });
  S.ui.shareQ = '';
  render();
  toast(`Invitation sent to ${v}`);
};
IN.sharePerm = el => {
  const p = proj(el.dataset.id);
  const mid = el.dataset.mid;
  if (el.value === '__remove') {
    const snap = snapshot();
    mutate(() => {
      p.members = p.members.filter(x => x !== mid);
    });
    toast(`Removed ${mem(mid).name}`, { action: 'Undo', onAction: () => restore(snap) });
  } else {
    mutate(() => {
      p.perms = p.perms || {};
      p.perms[mid] = el.value;
    });
    toast(`${mem(mid).name}: ${el.value}`, { ms: 1800 });
  }
};
IN.shareAccess = el => {
  const p = proj(el.dataset.id);
  mutate(() => {
    p.access = el.value;
  });
};
A.invite = () => {
  if(centralAccountAction('create'))return;
  S.ui.inviteDraft = '';
  S.ui.errors = {};
  S.ui.pop = null;
  openModal({ type: 'invite' });
};
A.submitInvite = () => {
  if(centralAccountAction('create'))return;
  const raw = $('#inv-emails').value;
  S.ui.inviteDraft = raw;
  const role = $('#inv-role').value;
  const team = $('#inv-team').value;
  const list = raw
    .split(/[\s,;]+/)
    .map(s => s.trim())
    .filter(Boolean);
  const bad = list.filter(e => !/^\S+@\S+\.\S+$/.test(e));
  if (!list.length) {
    S.ui.errors.invite = 'Enter at least one email address';
    render();
    return;
  }
  if (bad.length) {
    S.ui.errors.invite = `${bad[0]} geçerli bir e-posta adresi değil.`;
    render();
    return;
  }
  loadingBtn('inv-submit', 600, () => {
    if (
      !mutate(() =>
        list.forEach(e => {
          if (!D().members.some(m => m.email === e))
            D().members.push({
              id: uid('m'),
              name: e
                .split('@')[0]
                .replace(/[._-]+/g, ' ')
                .replace(/\b\w/g, c => c.toUpperCase()),
              email: e,
              role,
              team,
              title: role,
              c: '#6B7280',
              status: 'invited',
              last: null,
              tz: '—',
            });
        }),
      )
    )
      return;
    S.ui.modals.pop();
    S.ui.errors = {};
    render();
    toast(`${list.length} invitation${list.length > 1 ? 's' : ''} sent`);
  });
};
A.copyInviteLink = () => new URLSearchParams(location.search).has('demo')?copy(`https://gr8rstudio.com/join/${D().ws.url}-7f3k2`, 'Invite link copied'):copy(hrAccountLink(location.href),'İK hesap yönetimi bağlantısı kopyalandı');
A.resendInvite = el => {
  if(centralAccountAction('invite',el.dataset.id))return;
  S.ui.pop = null;
  render();
  toast(`Invite resent to ${mem(el.dataset.id).email}`);
};
A.viewProfile = el => go('member', { id: el.dataset.id });
A.assignToMember = el => {
  S.ui.pop = null;
  A.newTask({ dataset: { assignee: el.dataset.id } });
};
A.removeMember = el => {
  if(centralAccountAction('update',el.dataset.id))return;
  const m = mem(el.dataset.id);
  S.ui.pop = null;
  const n = allTasks().filter(t => t.assignee === m.id && t.status !== 'done').length;
  confirmDlg({
    title: `Remove ${m.name}?`,
    body: `${esc(m.name)} will lose access to ${esc(D().ws.name)} immediately.${n ? ` Their <b>${n} open task${n > 1 ? 's' : ''}</b> will become unassigned.` : ''}`,
    ok: 'Remove member',
    danger: true,
    icon: 'user-minus',
    run: () => {
      const snap = snapshot();
      if (
        mutate(() => {
          D().members = D().members.filter(x => x !== m);
          D().tasks.forEach(t => {
            if (t.assignee === m.id) t.assignee = null;
          });
          D().projects.forEach(p => (p.members = p.members.filter(x => x !== m.id)));
        })
      ) {
        if (S.ui.route === 'member') go('members');
        toast(`Removed ${m.name}`, { action: 'Undo', onAction: () => restore(snap) });
      }
    },
  });
};
IN.memQ = el => {
  S.ui.memQ = el.value;
  render();
};
IN.actWho = el => {
  S.ui.actWho = el.value;
  render();
};

/* files */
IN.fileQ = el => {
  S.ui.fileQ = el.value;
  render();
};
IN.fileType = el => {
  S.ui.fileType = el.value;
  render();
};
IN.fileSort = el => {
  S.ui.fileSort = el.value;
  render();
};
A.renameFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  openModal({
    type: 'prompt',
    title: 'Rename file',
    label: 'File name',
    value: f.name,
    run: v => {
      if (v)
        mutate(() => {
          f.name = v;
          f.type = fileType(v);
        });
    },
  });
};
A.dupFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  mutate(() => {
    const i = D().files.indexOf(f);
    D().files.splice(i + 1, 0, { ...f, id: uid('f'), name: f.name.replace(/(\.[^.]+)$/, ' copy$1'), at: Date.now(), by: D().me });
  });
  toast('File duplicated');
};
A.delFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  confirmDlg({
    title: 'Delete file?',
    body: `<b>${esc(f.name)}</b> will be removed from the project${f.task ? ' and its task' : ''}.`,
    ok: 'Delete file',
    danger: true,
    run: () => {
      const snap = snapshot();
      if (
        mutate(() => {
          D().files = D().files.filter(x => x !== f);
          if (f.task && task(f.task)) task(f.task).attachments = task(f.task).attachments.filter(a => a.name !== f.name);
        })
      )
        toast(`Deleted ${f.name}`, { action: 'Undo', onAction: () => restore(snap) });
    },
  });
};

/* inbox & notifications */
A.selNotif = el => {
  const n = visibleNotifications().find(x => x.id === el.dataset.id);
  if (!n) return;
  n.read = true;
  if(D().taskOperations?.outbox?.some(x=>x.id===n.id&&x.recipient===D().me&&x.state==='sent'))markNotificationSeen(D(),n.id,D().me);
  S.ui.inboxSel = n.id;
  save();
  render();
};
A.toggleRead = el => {
  const n = visibleNotifications().find(x => x.id === el.dataset.id);
  if (!n) return;
  n.read = !n.read;
  save();
  render();
};
A.markAllRead = () => {
  const n = visibleNotifications().filter(x => !x.read).length;
  visibleNotifications().forEach(x => (x.read = true));
  save();
  render();
  if (n) toast("You're all caught up.");
};
A.toggleUnreadOnly = () => {
  S.ui.inboxUnread = !S.ui.inboxUnread;
  render();
};
A.openNotif = el => {
  const n = visibleNotifications().find(x => x.id === el.dataset.id);
  if (!n) return;
  n.read = true;
  save();
  if (n.task) A.openTask({ dataset: { id: n.task } });
  else if (n.project) go('project', { id: n.project, tab: 'overview' });
};

/* search & palette */
A.openPalette = () => {
  S.ui.palOpener = focusKey(document.activeElement);
  S.ui.palette = { q: '', mode: 'cmd', scope: 'all', hl: 0 };
  S.ui.pop = null;
  render();
};
A.openSearch = () => {
  S.ui.palOpener = focusKey(document.activeElement);
  S.ui.palette = { q: '', mode: 'search', scope: 'all', hl: 0 };
  S.ui.pop = null;
  S.ui.mnav = false;
  render();
};
A.closePalette = () => {
  S.ui.palette = null;
  render();
};
A.palScope = el => {
  S.ui.palette.scope = el.dataset.v;
  S.ui.palette.hl = 0;
  render();
  $('#pal-in')?.focus();
};
IN.palQ = el => {
  S.ui.palette.q = el.value;
  S.ui.palette.hl = 0;
  render();
};
A.palRun = el => {
  const it = S.ui.palette?._flat?.[+el.dataset.i];
  if (!it) return;
  S.ui.palette = null;
  render();
  it.run();
};
IN.searchQ = el => {
  S.ui.searchQ = el.value;
  render();
};
A.setSearch = el => {
  S.ui.searchQ = el.dataset.q;
  render();
  $('#search-page-q')?.focus();
};

/* workspace, account, prototype controls */
A.switchWs = el => {
  const w = D().workspaces.find(x => x.id === el.dataset.v);
  S.ui.pop = null;
  D().ws = { name: w.name, url: w.name.toLowerCase().replace(/[^a-z0-9]+/g, ''), c: w.c, brand: !!w.brand };
  save();
  go('home');
  toast(`Switched to ${w.name}`);
};
A.newWorkspace = () => {
  S.ui.pop = null;
  S.ui.auth = 'onboarding';
  S.ui.onb = 1;
  S.ui.onbData.ws = '';
  S.ui.onbData.url = '';
  render();
};
A.signOut = () => {
  S.ui.pop = null;
  S.ui.palette = null;
  S.ui.drawer = null;
  S.ui.modals = [];
  S.ui.auth = 'login';
  S.ui.errors = {};
  render();
};
A.shortcuts = () => {
  S.ui.pop = null;
  S.ui.palette = null;
  openModal({ type: 'shortcuts' });
};
A.startOnboarding = () => {
  S.ui.pop = null;
  S.ui.auth = 'onboarding';
  S.ui.onb = 0;
  render();
};
A.toggleOffline = () => {
  S.ui.offline = !S.ui.offline;
  S.ui.pop = null;
  render();
  toast(S.ui.offline ? 'Offline mode on — edits will fail to save' : 'Back online', { kind: S.ui.offline ? 'err' : 'ok' });
};
A.retryOnline = el => {
  el.classList.add('is-loading');
  setTimeout(() => {
    S.ui.offline = false;
    render();
    toast('Reconnected. All changes are synced.');
  }, 700);
};
A.resetDemo = () => {
  S.ui.pop = null;
  confirmDlg({
    title: 'Reset demo data?',
    body: 'All projects, tasks, and settings in this browser go back to the original sample workspace.',
    ok: 'Reset data',
    danger: true,
    icon: 'rotate-ccw',
    run: () => {
      S.data = seed();
      S.views = {};
      S.prefs = { ...DEFAULT_PREFS, theme: S.prefs.theme };
      S.ui.drawer = null;
      save();
      go('home');
      toast('Demo data restored');
    },
  });
};
A.toastInfo = el => toast(el.dataset.msg, { kind: 'info' });
A.demoToast = el => {
  const v = el.dataset.v;
  if (v === 'err') toast("Your changes couldn't be saved.", { kind: 'err', action: 'Try again', onAction: () => toast('Saved') });
  else if (v === 'retry') {
    toast('Retrying…', { kind: 'info', ms: 1200 });
    setTimeout(() => toast('Loaded successfully'), 1300);
  } else toast('Moved “Create homepage wireframes” to Review', { action: 'Undo', onAction: () => toast('Undone', { kind: 'info' }) });
};
A.demoConfirm = () =>
  confirmDlg({
    title: 'Archive Marketing Website?',
    body: 'The project will be hidden from the sidebar. You can restore it any time.',
    ok: 'Archive project',
    icon: 'archive',
    run: () => toast('This was a preview — nothing was archived', { kind: 'info' }),
  });
A.demoLoad = el => {
  el.classList.add('is-loading');
  setTimeout(() => {
    el.classList.remove('is-loading');
    toast('Loaded');
  }, 1400);
};
A.reloadPage = () => {
  S.ui.loading = true;
  render();
  setTimeout(() => {
    S.ui.loading = false;
    render();
  }, 1400);
};

/* modals */
A.closeModal = () => closeModal();
A.closeModalBg = (el, e) => {
  if (e.target === el) closeModal();
};
A.confirmOk = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  if (m.typeName && S.ui.confirmText !== m.typeName) return;
  S.ui.modals.pop();
  S.ui.confirmText = '';
  render();
  m.run && m.run();
};
IN.confirmText = el => {
  S.ui.confirmText = el.value;
  const m = S.ui.modals[S.ui.modals.length - 1];
  const b = $('.modal:last-of-type [data-a="confirmOk"]') || $$('[data-a="confirmOk"]').pop();
  if (b) b.disabled = el.value !== m.typeName;
};
A.promptSubmit = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const v = $('#prompt-in').value.trim();
  S.ui.modals.pop();
  render();
  m.run(v);
};
IN.noop = () => {};

/* settings */
IN.prefToggle = el => {
  S.prefs[el.dataset.k] = el.checked;
  save();
};
IN.npToggle = el => {
  D().notifPrefs[el.dataset.k] = el.checked;
  save();
  toast('Notification preferences saved', { ms: 1500 });
};
IN.prefSel = el => {
  const k = el.dataset.k;
  S.prefs[k] = k === 'weekStart' ? +el.value : el.value;
  save();
  render();
  toast('Preference saved', { ms: 1500 });
};
A.wsColor = el => {
  D().ws.c = el.dataset.v;
  save();
  render();
};
A.saveWorkspace = () => {
  const n = $('#ws-name').value.trim();
  const u = D().ws.url;
  if (!n) {
    toast("Workspace name can't be empty", { kind: 'err' });
    return;
  }
  loadingBtn('ws-save', 600, () => {
    if (
      mutate(() => {
        const old = D().ws.name;
        D().ws.name = n;
        D().ws.url = u || D().ws.url;
        const w = D().workspaces.find(x => x.name === old);
        if (w) w.name = n;
      })
    )
      toast('Workspace settings saved');
  });
};
A.delWorkspace = () =>
  confirmDlg({
    title: `Delete ${D().ws.name}?`,
    body: 'Every project, task, file, and comment in this workspace will be permanently deleted for all members.',
    ok: 'Delete workspace',
    danger: true,
    typeName: D().ws.name,
    run: () => {
      S.data = seed();
      S.views = {};
      save();
      S.ui.auth = 'login';
      render();
      toast('Workspace deleted. Demo data was restored for this prototype.', { kind: 'info', ms: 5000 });
    },
  });
A.avColor = el => {
  me().c = el.dataset.v;
  save();
  render();
};
A.saveProfile = () => {
  if(centralAccountAction('list',D().me))return;
  const n = $('#pf-name').value.trim();
  if (!n) {
    S.ui.errors.pname2 = 'Adınızı girin';
    render();
    return;
  }
  S.ui.errors.pname2 = null;
  const tt = $('#pf-title').value.trim();
  loadingBtn('pf-save', 600, () => {
    if (
      mutate(() => {
        S.prefs.name = n;
        S.prefs.title = tt;
        me().name = n;
        me().title = tt;
      })
    )
      toast('Profil güncellendi');
  });
};
IN.pwStrength = el => {
  S.ui.pwNew = el.value;
  const m = el.parentElement.querySelector('.row .strength')?.parentElement;
  const tmp = document.createElement('div');
  tmp.innerHTML = strengthMeter(el.value);
  if (m) m.replaceWith(tmp.firstElementChild || document.createTextNode(''));
  else if (tmp.firstElementChild) el.after(tmp.firstElementChild);
};
A.savePassword = () => {
  const e = (S.ui.errors = {});
  const cur = $('#pw-cur').value,
    nw = $('#pw-new').value,
    cf = $('#pw-conf').value;
  S.ui.pwDone = false;
  if (!cur) e.pwCur = 'Mevcut parolanızı girin';
  if (nw.length < 10 || !/[0-9\W]/.test(nw)) e.pwNew = 'En az 10 karakter, bir sayı veya simge kullanın';
  if (nw !== cf) e.pwConf = "Parolalar eşleşmiyor";
  if (Object.keys(e).length) {
    render();
    return;
  }
  loadingBtn('pw-save', 800, () => {
    S.ui.pwDone = true;
    S.ui.pwNew = '';
    render();
    toast('Parola güncellendi');
  });
};
A.revokeSession = el => {
  mutate(() => {
    D().sessions = D().sessions.filter(s => s.id !== el.dataset.id);
  });
  toast('Oturum kapatıldı');
};
A.revokeAll = () =>
  confirmDlg({
    title: 'Diğer tüm oturumlar kapatılsın mı?',
    body: "Bu cihazdaki oturum açık kalır. Diğer cihazlarda yeniden giriş gerekir.",
    ok: 'Diğer oturumları kapat',
    danger: true,
    icon: 'log-out',
    run: () => {
      mutate(() => {
        D().sessions = D().sessions.filter(s => s.cur);
      });
      toast('Diğer oturumlar kapatıldı');
    },
  });
A.setup2fa = () => {
  S.ui.tfaSetup = true;
  S.ui.errors = {};
  render();
};
A.cancel2fa = () => {
  S.ui.tfaSetup = false;
  render();
};
A.verify2fa = () => {
  const v = $('#tfa-code').value.trim();
  if (!/^\d{6}$/.test(v)) {
    S.ui.errors.tfa = 'Uygulamanızdaki altı haneli kodu girin';
    render();
    return;
  }
  S.ui.errors = {};
  mutate(() => {
    D().tfa = true;
    S.ui.tfaSetup = false;
  });
  toast('İki adımlı doğrulama açıldı');
};
A.disable2fa = () =>
  confirmDlg({
    title: 'İki adımlı doğrulama kapatılsın mı?',
    body: 'Hesabınıza parolanızla giriş yapılır.',
    ok: 'Turn off',
    danger: true,
    icon: 'shield-off',
    run: () => {
      mutate(() => {
        D().tfa = false;
      });
      toast('İki adımlı doğrulama kapatıldı');
    },
  });
A.changePlan = el => {
  const v = el.dataset.v;
  const price = { Free: 0, Team: 12, Business: 24 }[v];
  confirmDlg({
    title: `${v === 'Free' ? 'Downgrade' : 'Upgrade'} to ${v}?`,
    body: `${D().members.length} members × $${price}/month = <b>$${D().members.length * price}/month</b>, prorated from today and billed to Visa ending 4242.`,
    ok: v === 'Free' ? 'Downgrade' : `Upgrade to ${v}`,
    icon: 'gem',
    run: () => {
      mutate(() => {
        D().plan = v;
      });
      toast(`You're now on the ${v} plan`);
    },
  });
};

/* auth */
A.auth = el => {
  S.ui.auth = el.dataset.v;
  S.ui.errors = {};
  S.ui.pwNew = '';
  render();
  setTimeout(() => $('.auth input')?.focus(), 20);
};
A.toggleShowPw = () => {
  const v = $('#l-pw')?.value;
  S.ui.showPw = !S.ui.showPw;
  render();
  const i = $('#l-pw');
  if (i) {
    i.value = v;
    i.focus();
  }
};
export const EMAIL_RE = /^\S+@\S+\.\S+$/;
export function enterApp(msg) {
  S.ui.auth = null;
  S.ui.errors = {};
  go(S.prefs.home || 'home');
  toast(msg);
}
A.doLogin = () => {
  const e = (S.ui.errors = {});
  const em = $('#l-email').value.trim(),
    pw = $('#l-pw').value;
  S.ui.af.email = em;
  if (!em) e.email = 'Enter your email address';
  else if (!EMAIL_RE.test(em)) e.email = 'Enter a valid email, like name@company.com';
  if (!pw) e.pw = 'Enter your password';
  if (Object.keys(e).length) {
    render();
    (e.email ? $('#l-email') : $('#l-pw'))?.focus();
    if (!e.email) $('#l-pw').value = pw;
    return;
  }
  loadingBtn('login-btn', 750, () => enterApp(`Signed in as ${em}`));
};
A.socialAuth = el => {
  el.classList.add('is-loading');
  setTimeout(() => enterApp(`Signed in with ${el.dataset.v}`), 800);
};
A.doSignup = () => {
  const e = (S.ui.errors = {});
  const nm = $('#s-name').value.trim(),
    em = $('#s-email').value.trim(),
    pw = $('#s-pw').value;
  S.ui.af.name = nm;
  S.ui.af.email = em;
  if (!nm) e.name = 'Adınızı girin';
  if (!EMAIL_RE.test(em)) e.email = 'Enter a valid work email';
  if (pw.length < 10 || !/[0-9\W]/.test(pw)) e.pw = 'En az 10 karakter, bir sayı veya simge kullanın';
  if (Object.keys(e).length) {
    render();
    $('#s-email').value = em;
    return;
  }
  loadingBtn('signup-btn', 800, () => {
    S.ui.auth = 'verify';
    startResend();
    render();
  });
};
export function startResend() {
  S.ui.resendT = 30;
  clearInterval(startResend._i);
  startResend._i = setInterval(() => {
    S.ui.resendT--;
    const el = $('#resend-t');
    if (el) el.textContent = S.ui.resendT;
    if (S.ui.resendT <= 0) {
      clearInterval(startResend._i);
      if (S.ui.auth === 'verify') render();
    }
  }, 1000);
}
A.resend = el => {
  if (el.dataset.v === 'verify') {
    startResend();
    render();
    toast(`Verification email sent to ${S.ui.af.email}`);
  } else toast(`Reset link sent to ${S.ui.af.email}`);
};
A.verified = () => {
  S.ui.auth = 'onboarding';
  S.ui.onb = 0;
  S.ui.onbData.ws = '';
  S.ui.onbData.url = '';
  render();
};
A.doForgot = () => {
  const em = $('#f-email').value.trim();
  S.ui.af.email = em;
  S.ui.errors = {};
  if (!EMAIL_RE.test(em)) {
    S.ui.errors.email = 'Enter the email you use to sign in';
    render();
    return;
  }
  loadingBtn('forgot-btn', 700, () => {
    S.ui.auth = 'forgot-sent';
    render();
  });
};
A.doReset = () => {
  const a = $('#r-pw').value,
    b = $('#r-pw2').value;
  const e = (S.ui.errors = {});
  if (a.length < 10 || !/[0-9\W]/.test(a)) e.pw = 'En az 10 karakter, bir sayı veya simge kullanın';
  if (a !== b) e.pw2 = "Parolalar eşleşmiyor";
  if (Object.keys(e).length) {
    render();
    return;
  }
  loadingBtn('reset-btn', 700, () => {
    S.ui.auth = 'reset-done';
    S.ui.pwNew = '';
    render();
  });
};

/* onboarding */
A.onbSet = el => {
  S.ui.onbData[el.dataset.k] = el.dataset.v;
  if (el.dataset.k === 'tmpl') {
    const t = TEMPLATES.find(x => x.id === el.dataset.v);
    if (t && !S.ui.onbData.projTouched) S.ui.onbData.proj = t.name === 'Website' ? 'Website Launch' : t.name;
  }
  render();
};
IN.onbWs = el => {
  const o = S.ui.onbData;
  o.ws = el.value;
  if (!o.urlTouched)
    o.url = el.value
      .toLocaleLowerCase('tr-TR')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replaceAll('ı', 'i')
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  if (S.ui.errors.ws && el.value.trim()) S.ui.errors.ws = null;
  render();
};
IN.onbUrl = el => {
  S.ui.onbData.url = el.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  S.ui.onbData.urlTouched = true;
  render();
};
IN.onbProj = el => {
  S.ui.onbData.proj = el.value;
  S.ui.onbData.projTouched = true;
};
IN.onbInv = el => {
  const a = (S.ui.onbData.invites || '').split(',');
  a[+el.dataset.i] = el.value.trim();
  S.ui.onbData.invites = a.join(',');
};
A.onbBack = () => {
  S.ui.onb = Math.max(0, S.ui.onb - 1);
  render();
};
A.onbNext = el => {
  const o = S.ui.onbData;
  if (S.ui.onb === 1 && !o.ws.trim()) {
    S.ui.errors.ws = 'Devam etmek için çalışma alanı adını girin.';
    render();
    $('#o-ws')?.focus();
    return;
  }
  if (S.ui.onb === 3 && !o.proj.trim()) {
    toast('Proje adını girin.', { kind: 'err' });
    return;
  }
  if (S.ui.onb === 4 && el.dataset.skip) o.invites = '';
  if (S.ui.onb === 4 && !el.dataset.skip) {
    const bad = (o.invites || '').split(',').filter(x => x && !EMAIL_RE.test(x));
    if (bad.length) {
      toast(`${bad[0]} geçerli bir e-posta adresi değil.`, { kind: 'err' });
      return;
    }
  }
  S.ui.onb++;
  render();
  setTimeout(() => $('.auth input')?.focus(), 20);
};
A.onbExit = () => {
  S.ui.auth = null;
  render();
};
A.onbFinish = () => {
  const o = S.ui.onbData;
  let p;
  mutate(() => {
    if (o.ws.trim()) {
      const c = ['#2F2E2A', '#5A67D8', '#23918A', '#C54B78'][D().workspaces.length % 4];
      D().ws = { name: o.ws.trim(), url: o.url || 'ototr-gorev-takip', c };
      if (!D().workspaces.some(w => w.name === D().ws.name)) D().workspaces.push({ id: uid('w'), name: D().ws.name, c, plan: 'Free' });
    }
    S.prefs.defaultTab = { kanban: 'board', list: 'list', timeline: 'timeline', table: 'table' }[o.team] || 'board';
    const tm = TEMPLATES.find(t => t.id === o.tmpl) || TEMPLATES[2];
    p = createProject(
      {
        name: o.proj.trim() || tm.name,
        icon: tm.icon === 'file' ? 'folder' : tm.icon,
        color: 'indigo',
        team: me().team,
        lead: D().me,
        desc: `Created during setup from the ${tm.name} template.`,
      },
      tm.id,
    );
    (o.invites || '')
      .split(',')
      .filter(x => EMAIL_RE.test(x))
      .forEach(e =>
        D().members.push({
          id: uid('m'),
          name: e.split('@')[0].replace(/\b\w/g, c => c.toUpperCase()),
          email: e,
          role: 'Member',
          team: me().team,
          title: 'Member',
          c: '#6B7280',
          status: 'invited',
          last: null,
          tz: '—',
        }),
      );
  });
  S.ui.auth = null;
  go('project', { id: p.id, tab: S.prefs.defaultTab });
  toast(`${D().ws.name} hazır.`);
};

const receiptBusy = new Set();
async function assignmentAction(el, accept) {
  const id = el.dataset.id;
  if (receiptBusy.has(id)) return;
  receiptBusy.add(id);
  try {
    const receipt = await (accept ? acceptAssignment(id) : readAssignmentReceipt(id));
    toast(receipt.accepted ? 'Bu görev sürümü çalışan tarafından kabul edildi. Teslim veya yönetici onayı değildir.' : 'Bu görev sürümü için geçerli çalışan kabulü yok.');
  } catch (error) { toast(error.message || 'Kabul doğrulanamadı.'); }
  finally { receiptBusy.delete(id); }
}
A.readAssignmentReceipt = el => assignmentAction(el, false);
A.acceptAssignment = el => assignmentAction(el, true);

async function deliveryAction(el, action) {
  const id = el.dataset.id;
  S.ui.deliveryBusy ||= {};
  if (S.ui.deliveryBusy[id]) return;
  const panel = el.closest('[data-delivery-panel]');
  const reference = panel?.querySelector('[data-delivery-reference]')?.value || '';
  const note = panel?.querySelector('[data-delivery-note]')?.value || '';
  S.ui.deliveryDrafts ||= {};
  S.ui.deliveryDrafts[id] = { reference, note };
  S.ui.deliveryBusy[id] = true;
  render();
  try {
    let result;
    if (action === 'read') result = await readTaskDelivery(id);
    else {
      const payload = action === 'submit' ? { reference } : action === 'close' ? {} : { decision: action === 'approve' ? 'approve' : 'reject', note };
      result = await advanceTaskDelivery(id, ['approve', 'reject'].includes(action) ? 'review' : action, payload);
    }
    S.ui.deliveryStates ||= {};
    S.ui.deliveryStates[id] = result;
    if (action !== 'read') toast('Teslim kaydı sunucudan doğrulandı.');
  } catch (error) { toast(error.message || 'Teslim işlemi doğrulanamadı.'); }
  finally { S.ui.deliveryBusy[id] = false; render(); }
}
A.loadTaskDelivery = el => deliveryAction(el, 'read');
A.submitTaskDelivery = el => deliveryAction(el, 'submit');
A.approveTaskDelivery = el => deliveryAction(el, 'approve');
A.rejectTaskDelivery = el => deliveryAction(el, 'reject');
A.closeTaskDelivery = el => deliveryAction(el, 'close');

async function handoffAction(el, action) {
  const id = el.dataset.id;
  S.ui.handoffBusy ||= {};
  if (S.ui.handoffBusy[id]) return;
  const panel = el.closest('[data-handoff-panel]');
  const draft = {
    recipient_id: panel?.querySelector('[data-handoff-recipient]')?.value || '',
    acceptance: panel?.querySelector('[data-handoff-acceptance]')?.value || '',
    reason: panel?.querySelector('[data-handoff-reason]')?.value || '',
  };
  S.ui.handoffDrafts ||= {};
  S.ui.handoffDrafts[id] = draft;
  S.ui.handoffBusy[id] = true;
  render();
  try {
    const payload = action === 'offer' ? { recipient_id: draft.recipient_id, acceptance: draft.acceptance } :
      action === 'accept' ? {} : { reason: draft.reason };
    const result = action === 'read' ? await readTaskHandoff(id) : await advanceTaskHandoff(id, action, payload);
    S.ui.handoffStates ||= {};
    S.ui.handoffStates[id] = result;
    if (action !== 'read') toast('Devir kaydi sunucudan dogrulandi.');
  } catch (error) { toast(error.message || 'Devir dogrulanamadi.'); }
  finally { S.ui.handoffBusy[id] = false; render(); }
}
A.loadTaskHandoff = el => handoffAction(el, 'read');
A.offerTaskHandoff = el => handoffAction(el, 'offer');
A.acceptTaskHandoff = el => handoffAction(el, 'accept');
A.declineTaskHandoff = el => handoffAction(el, 'decline');
A.cancelTaskHandoff = el => handoffAction(el, 'cancel');
