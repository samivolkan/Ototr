import { overdue } from '../features/operations-context.mjs';
/* ---------- store ---------- */
import { TODAY, iso, uid } from './utils.js';
import { PCOLORS, TEAMS_SEED } from './constants.js';
import { seed } from '../data/seed.js';
import { isHostedDemo, isMemberDemo, isTaskScenario } from '../data/member-demo.js';
import { enrichTask } from '../features/agent-registry.js';
import { directProjectAccess, mayReadTask, mayWriteTask } from './task-permissions.mjs';
import {mergeWorkspaceEdits} from '../features/workspace-merge.mjs';

export const STORE_KEY = 'gr8r.v2';
const activeStoreKey = isTaskScenario ? 'ototr.isler.task-list-sample.v1' : isHostedDemo ? 'ototr.isler.public-task-demo.v1' : isMemberDemo ? 'ototr.isler.uyelik-demo.v1' : STORE_KEY;
export const DEFAULT_PREFS = {
  theme: 'system',
  accent: 'indigo',
  side: 'comfortable',
  density: 'comfortable',
  weekStart: 1,
  dateFmt: 'MMM d',
  lang: 'Turkish',
  tz: '(GMT+03:00) Istanbul',
  motion: 'system',
  home: 'home',
  openTasks: 'drawer',
  name: '',
  title: 'OTOTR',
};
export function load() {
  if (!new URLSearchParams(location.search).has('demo')) return null;
  try {
    const raw = localStorage.getItem(activeStoreKey);
    if (raw) {
      const j = JSON.parse(raw);
      if (j && j.data && j.data.tasks) return j;
    }
  } catch {
    /* storage blocked or corrupt: start from seed data */
  }
  return null;
}
export const saved = load();
const initialDemoBase=saved?structuredClone(saved):null;
export const S = {
  data: saved?.data || seed(),
  prefs: Object.assign({}, DEFAULT_PREFS, saved?.prefs || {}),
  views: saved?.views || {},
  ui: {
    fx: {},
    auth: null,
    authStep: 'login',
    onb: 0,
    onbData: { use: 'product', team: 'kanban', size: '2-10', ws: '', proj: 'Website Launch', tmpl: 'web', invites: '' },
    route: 'home',
    params: {},
    history: [],
    collapsed: !!saved?.collapsed,
    mnav: false,
    expanded: { p1: true },
    drawer: null,
    drawerFull: false,
    drawerAdvanced: {},
    audienceTask: null,
    audienceKind: null,
    drawerTab: 'comments',
    modals: [],
    pop: null,
    palette: null,
    loading: false,
    offline: false,
    sel: new Set(),
    composer: null,
    editCell: null,
    openTasks: {},
    collapsedGroups: {},
    calDate: iso(TODAY),
    calMode: 'month',
    tlZoom: 'week',
    tlGroup: 'status',
    fileView: 'grid',
    projView: 'grid',
    homeTab: 'upcoming',
    inboxCat: 'all',
    inboxUnread: false,
    inboxSel: null,
    notifFilter: 'all',
    settings: 'appearance',
    searchQ: '',
    searchCat: 'all',
    myView: 'list',
    membersTab: 'members',
    collapsedCols: {},
    errors: {},
    drafts: {},
  },
};
// Eski görev kayıtlarını da ortak çalışan/ajan sözleşmesine yükselt.
S.data.tasks = (S.data.tasks || []).map(enrichTask);
let demoBase=initialDemoBase;
const demoPacket=()=>({data:S.data,prefs:S.prefs,views:S.views,collapsed:S.ui.collapsed});
function mergeDemo(remote){
  const local=demoPacket();
  if(!demoBase||!remote)return local;
  const theirs=structuredClone(remote),base=structuredClone(demoBase);
  theirs.prefs ||= {};base.prefs ||= {};
  // Selected sample personas are tab state, not a remote reassignment.
  theirs.data.me=base.data.me=local.data.me;
  theirs.prefs.name=base.prefs.name=local.prefs.name;
  return mergeWorkspaceEdits(base,local,theirs);
}
export function refreshDemoSnapshot(){
 if(!new URLSearchParams(location.search).has('demo')||S.ui.commitBusy)return false;
 const remote=load();if(!remote)return false;
 const merged=mergeDemo(remote);S.data=merged.data;S.prefs=merged.prefs;S.views=merged.views;
 demoBase=structuredClone({...remote,data:{...remote.data,me:S.data.me},prefs:{...remote.prefs,name:S.prefs.name}});return true;
}
export let _saveT;
export function save() {
  clearTimeout(_saveT);
  // Demo transitions must survive an immediate reload after a delivery/approval.
  if (new URLSearchParams(location.search).has('demo')) {
    try {
      const merged=mergeDemo(load());
      localStorage.setItem(activeStoreKey, JSON.stringify(merged));
      S.data=merged.data;S.prefs=merged.prefs;S.views=merged.views;demoBase=structuredClone(merged);
      S.ui.localLastSuccess=Date.now();S.ui.localSaveError=false;
      return true;
    } catch(error) {
      S.ui.localSaveError=true;
      window.dispatchEvent(new CustomEvent('task2-save-error', { detail: error.name==='WorkspaceConflict'?'Başka sekmede aynı kayıt değişti. Taslağınızı koruyup son kaydı yenileyin.':'Demo verisi tarayıcıya kaydedilemedi.' }));
      return false;
    }
  }
  _saveT = setTimeout(() => {
    if (window.__TASK2_PERSIST__) {
      window.__TASK2_PERSIST__();
      return;
    }
    if (new URLSearchParams(location.search).has('demo')) try {
      localStorage.setItem(activeStoreKey, JSON.stringify({ data: S.data, prefs: S.prefs, views: S.views, collapsed: S.ui.collapsed }));
    } catch {
      window.dispatchEvent(new CustomEvent('task2-save-error', { detail: 'Demo verisi tarayıcıya kaydedilemedi.' }));
    }
  }, 150);
  return true;
}

/* ---------- lookups ---------- */
export const D = () => S.data;
export const me = () => D().members.find(m => m.id === D().me);
export const canManageDemo = () => isMemberDemo && ['Owner', 'Admin'].includes(me()?.role);
export const mem = id => D().members.find(m => m.id === id);
export const proj = id => D().projects.find(p => p.id === id);
export const task = id => D().tasks.find(t => t.id === id);
export const pColor = p => PCOLORS[p?.color] || PCOLORS.slate;
export const visibleProjects = () =>
  D()
    .projOrder.map(proj)
    .filter(Boolean)
    .filter(p => !p.archived && canSee(p));
export const canCreateInProject = p => !!p && directProjectAccess(p, me()) && !p.archived;
export const canReadTask = t => mayReadTask(t, proj(t?.project), me());
export const canWriteTask = t => mayWriteTask(t, proj(t?.project), me());
export const canSee = p => !!p && (directProjectAccess(p, me()) || D().tasks.some(t => t.project === p.id && canReadTask(t)));
export const tasksOf = pid => D().tasks.filter(t => t.project === pid && !t.archived && canReadTask(t));
export const allTasks = () => D().tasks.filter(t => !t.archived && canReadTask(t));
export const isOver = t => overdue(t);
export const commentsOf = tid => D().comments.filter(c => c.task === tid);
export const visibleNotifications = () => D().notifs.filter((n) => (!n.recipient || n.recipient === D().me) &&
  (!n.task || canReadTask(task(n.task))));
export function progressOf(pid) {
  const ts = tasksOf(pid);
  if (!ts.length) return 0;
  return Math.round((ts.filter(t => t.status === 'done').length / ts.length) * 100);
}
export function taskProg(t) {
  if (t.status === 'done') return 100;
  if (t.subtasks.length) return Math.round((t.subtasks.filter(s => s.done).length / t.subtasks.length) * 100);
  return { backlog: 0, todo: 5, progress: 45, review: 80 }[t.status] || 0;
}

/* ---------- activity + notification helpers ---------- */
export function logAct(verb, t, extra = '') {
  D().activity.unshift({ id: uid('a'), by: D().me, verb, task: t?.id || null, project: t?.project || null, at: Date.now(), extra });
  if (t) t.updated = Date.now();
}

/* ---------- teams (workspace data, seeded on first use) ---------- */
export const NO_TEAM = { id: '', name: 'No team', icon: 'users', c: '#8A867E', desc: '' };
export function teamsList() {
  const d = D();
  if (!d.teams) d.teams = TEAMS_SEED.map(t => ({ ...t }));
  return d.teams;
}
export function team(id) {
  return teamsList().find(t => t.id === id) || null;
}
export const TM = new Proxy({}, { get: (_, k) => team(k) || NO_TEAM });
