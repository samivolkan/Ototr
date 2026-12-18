import { createHandoffService } from './features/handoff-service.js';
import { createDeliveryService } from './features/delivery-service.js';
import { createAssignmentReceiptService } from './features/assignment-receipt.js';
import { createClient } from '../../../task-merkezi-v2/js/vendor/supabase.js';
import { requireSession, signIn, signOut as erpSignOut } from '../../../task-merkezi-v2/js/auth.js';
import { seed } from './data/seed.js';
import { S, _saveT } from './core/store.js';
import { isMemberDemo } from './data/member-demo.js';
import { sanitizeHtml } from './core/utils.js';
import { mergeWorkspaceEdits } from './features/workspace-merge.mjs';
import { taskWriteConfirmed } from './features/task-write-proof.mjs';
import {useErpTaskStages} from './features/operations-context.mjs';
import { lockVault } from './features/local-vault.js';
import {assertAccountDirectoryEdits} from './features/account-directory.mjs';

const cfg = window.OTOTR_SUPABASE_CONFIG;
const client = isMemberDemo ? null : createClient(cfg.url, cfg.publishableKey);
const endpoint = cfg?.islerApi || `${cfg?.url}/functions/v1/isler-api/api`;
let session = null;
let version = 0;
let chain = Promise.resolve();
let saving = false;
let dirty = false;
let lastSnapshot = '';
let lastSaveError = null;
let authority=null;

function currentSnapshot() {
  return JSON.stringify({ data: S.data, prefs: S.prefs, views: S.views, collapsed: S.ui.collapsed });
}

function freshWorkspace(identity, users) {
  const base = seed();
  const project = { ...base.projects[0], id: 'p1', key: 'OTR', name: 'Genel Görevler', desc: 'OTOTR ortak görev alanı', team: '', lead: identity.id, due: '', start: '', fav: true, members: users.map(u => u.id), milestones: [], last: Date.now() };
  const members = users.map(u => ({ id: u.id, name: u.name, email: '', role: u.id === identity.id ? (identity.role === 'yonetici' ? 'Owner' : identity.role === 'izleyici' ? 'Guest' : 'Member') : 'Member', team: '', title: 'OTOTR', c: '#5A67D8', status: 'active', last: 0, tz: 'Europe/Istanbul' }));
  return { ws: { name: 'OTOTR Görevler', url: 'ototr-gorevler', c: '#1D1C1A', brand: true }, workspaces: [{ id: 'w1', name: 'OTOTR Görevler', c: '#1D1C1A', plan: 'Team', brand: true }], me: identity.id, members, projects: [project], teams: [], tasks: [], comments: [], activity: [], notifs: [], files: [], events: [], projOrder: ['p1'], savedViews: [], recentSearches: [], sessions: [], invoices: [], tfa: false, notifPrefs: { email_mention: false, email_assign: false, email_digest: false, email_comment: false, push_mention: true, push_assign: true, push_comment: true, push_due: true, mention_all: true, assign_self: true } };
}

async function request(method, body, resource = 'workspace') {
  if(resource==='workspace') S.ui.workspaceHealth={...(S.ui.workspaceHealth||{}),state:'loading',error:''};
  try {
  const active = await client.auth.getSession();
  if(active.error)throw active.error;
  session = active.data.session;
  if (!session?.access_token) {const error=new Error('ERP oturumu bulunamadı. ERP’ye yeniden giriş yapın.');error.status=401;throw error;}
  const target = `${endpoint}/${resource}`;
  const response = await fetch(target, { method, credentials: 'omit', cache: 'no-store', headers: { Authorization: `Bearer ${session.access_token}`, apikey: cfg.publishableKey, 'Content-Type': 'application/json', 'X-Kokpit-Request': '1' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const result = await response.json();
  if (!response.ok) { const error = new Error(result.error || 'Görev alanı kaydedilemedi.'); error.status = response.status; if(resource==='workspace')S.ui.workspaceHealth={...(S.ui.workspaceHealth||{}),state:'error',error:error.message};throw error; }
  if(resource==='workspace')S.ui.workspaceHealth={state:'ready',at:Date.now(),error:''};
  return result;
  } catch(error) {if(resource==='workspace')S.ui.workspaceHealth={...(S.ui.workspaceHealth||{}),state:'error',error:error.message};throw error;}
}

function importLegacyTasks(rows, identity, users) {
  const data = freshWorkspace(identity, users);
  const projectIds = new Map();
  for (const row of rows) {
    const name = String(row.proj || 'Genel Görevler').trim() || 'Genel Görevler';
    if (name === 'Genel Görevler') continue;
    if (!projectIds.has(name)) {
      const id = `legacy-project-${projectIds.size + 1}`;
      projectIds.set(name, id);
      data.projects.push({ ...data.projects[0], id, key: `OTR${projectIds.size}`, name, fav: false, last: Number(row.created || Date.now()) });
      data.projOrder.push(id);
    }
  }
  const validUsers = new Set(users.map(user => user.id));
  const person = value => validUsers.has(value) ? value : null;
  const status = { yapilacak: 'todo', devam: 'progress', bitti: 'done' };
  const priority = { yuksek: 'high', orta: 'medium', dusuk: 'low' };
  const importedIds = new Map(rows.map(row => [row.id, `legacy-${row.id}`]));
  data.tasks = rows.map((row, index) => {
    const project = String(row.proj || 'Genel Görevler').trim() || 'Genel Görevler';
    const id = importedIds.get(row.id);
    const timestamp = Number(row.created || Date.now());
    return {
      id, key: `OTR-${index + 1}`, project: projectIds.get(project) || 'p1', title: String(row.title || 'İsimsiz görev'),
      creator: person(row.creator) || identity.id, desc: sanitizeHtml(row.desc || ''), status: status[row.status] || 'todo', assignee: person(row.who), priority: priority[row.pri] || 'none',
      start: row.start || null, due: row.due || null, labels: Array.isArray(row.tags) ? row.tags.map(String) : [],
      subtasks: (Array.isArray(row.subs) ? row.subs : []).map((sub, i) => ({ id: `legacy-sub-${row.id}-${i + 1}`, title: String(sub.t || ''), done: Boolean(sub.d) })),
      attachments: [], deps: [], estimate: null, created: timestamp, updated: timestamp, order: index + 1, fav: false,
      recur: ({ gunluk: 'Daily', haftalik: 'Weekly', aylik: 'Monthly' })[String(row.rec || '').toLowerCase()] || null,
      helpers: (Array.isArray(row.helpers) ? row.helpers : []).map(person).filter(Boolean), elapsed: Number(row.time || 0),
    };
  });
  data.comments = [];
  data.activity = [];
  for (const row of rows) {
    const taskId = importedIds.get(row.id);
    for (const [index, comment] of (Array.isArray(row.comments) ? row.comments : []).entries()) {
      const [author, ...message] = String(comment.a || '').split(' · ');
      const by = users.find(user => user.name === author)?.id || person(author) || identity.id;
      data.comments.push({ id: `legacy-comment-${row.id}-${index + 1}`, task: taskId, by, at: Number(comment.d || row.created || Date.now()), text: message.join(' · ') || String(comment.m || ''), re: {} });
    }
    for (const [index, entry] of (Array.isArray(row.log) ? row.log : []).entries()) {
      data.activity.push({ id: `legacy-activity-${row.id}-${index + 1}`, by: identity.id, verb: 'Güncelleme', task: taskId, project: data.tasks.find(task => task.id === taskId)?.project || 'p1', at: Number(entry.d || row.created || Date.now()), extra: String(entry.m || '') });
    }
  }
  return data;
}

export async function startWorkspace() {
  const demo = new URLSearchParams(location.search).has('demo');
  if (demo && ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)) return { demo: true };
  session = await requireSession(client);
  if (!session) return { authenticated: false };
  if (demo) return { demo: true };
  useErpTaskStages();
  const [workspace, userResult] = await Promise.all([request('GET'), request('GET', undefined, 'users')]);
  const identity = workspace.identity;
  authority={id:identity.id,scope:identity.scope,role:identity.role};
  await loadAssigneeBranches(identity.scope);
  const users = Array.isArray(workspace.directory) ? workspace.directory : Array.isArray(userResult) ? userResult : [{ id: identity.id, name: identity.name }];
  const hasWorkspace = Number(workspace.version || 0) > 0 && workspace.data?.tasks && workspace.data?.projects && workspace.data?.members;
  let stored = hasWorkspace ? workspace.data : freshWorkspace(identity, users);
  if (!hasWorkspace && Number(workspace.version || 0) === 0) {
    try {
      const legacy = await request('GET', undefined, 'isler');
      if (Array.isArray(legacy) && legacy.length) stored = importLegacyTasks(legacy, identity, users);
    } catch (error) {
      console.warn('Önceki görevler alınamadı; boş görev alanı açılıyor.', error);
    }
  }
  const privatePrefs = stored._task2 || {};
  delete stored._task2;
  S.data = stored;
  S.data.me = identity.id;
  S.data.members = users.map(u => ({ id: u.id, name: u.name, email: '', role: u.role || (u.id === identity.id ? (identity.role === 'yonetici' ? 'Owner' : identity.role === 'izleyici' ? 'Guest' : 'Member') : 'Member'), team: '', title: 'OTOTR', c: '#5A67D8', status: u.status || 'active', last: 0, tz: 'Europe/Istanbul' }));
  if (!S.data.projects.some(p => p.id === 'p1')) S.data.projects.unshift(freshWorkspace(identity, users).projects[0]);
  Object.assign(S.prefs, privatePrefs.prefs || {});
  S.prefs.name = identity.name;
  S.prefs.lang = 'Turkish';
  S.views = privatePrefs.views || {};
  S.ui.collapsed = Boolean(privatePrefs.collapsed);
  S.ui.auth = null;
  version = Number(workspace.version || 0);
  lastSnapshot = JSON.stringify({ data: S.data, prefs: S.prefs, views: S.views, collapsed: S.ui.collapsed });
  window.__TASK2_PERSIST__ = persist;
  window.setInterval(refresh, 5000);
  window.addEventListener('focus', () => refresh(true));
  window.addEventListener('online', () => refresh(true));
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(true); });
  return { authenticated: true, identity };
}

async function loadAssigneeBranches(scope) {
  const headquarters = { id: 'hq', name: 'Genel Merkez' };
  const current = scope === 'hq' ? headquarters : { id: scope, name: 'Mevcut şube' };
  S.ui.assigneeScope = scope;
  S.ui.assigneeBranches = [current];
  try {
    const { data } = await client.from('branches').select('id,name').eq('is_active', true).order('name')
      .abortSignal(AbortSignal.timeout(4000));
    if (!data) return;
    S.ui.assigneeBranches = [headquarters, ...data];
    if (!S.ui.assigneeBranches.some(branch => branch.id === scope)) S.ui.assigneeBranches.push(current);
  } catch {
    // Kişi listesi kendi ERP kapsamıyla çalışmaya devam eder.
  }
}

export function markWorkspaceClean() {
  lastSnapshot = currentSnapshot();
  dirty = false;
  lastSaveError = null;
}

function applyWorkspaceSaveFields(data, saved) {
  for (const [key, fields] of [['tasks', ['creator', 'key']], ['comments', ['by', 'at']], ['activity', ['by', 'at']]]) {
    const records = new Map((saved[key] || []).map(record => [record.id, record]));
    for (const record of data[key] || []) {
      const stored = records.get(record.id);
      if (stored) for (const field of fields) { if (field !== 'key' || record.project === stored.project) record[field] = stored[field]; }
    }
  }
}

function persist() {
  if (!session || new URLSearchParams(location.search).has('demo')) return Promise.resolve(false);
  dirty = true;
  chain = chain.then(async () => {
    saving = true;
    try {
     for (let attempt = 0; attempt < 3; attempt++) {
      const snapshot = currentSnapshot();
      if (snapshot === lastSnapshot) { dirty = false; return true; }
      const values = JSON.parse(snapshot);
      assertAccountDirectoryEdits(JSON.parse(lastSnapshot).data.members,values.data.members);
      const data = { ...values.data, tasks: values.data.tasks.map(task => ({ ...task, desc: sanitizeHtml(task.desc) })),
        _task2: { prefs: values.prefs, views: values.views, collapsed: values.collapsed } };
      let result;
      try { result = await request('PUT', { data, version }); }
      catch (error) {
        if (error.status !== 409 || attempt === 2) throw error;
        const latest = await request('GET');
        const base = JSON.parse(lastSnapshot);
        const remote = remoteSnapshot(latest, base);
        const merged = mergeWorkspaceEdits(base, JSON.parse(currentSnapshot()), remote);
        version = Number(latest.version); lastSnapshot = JSON.stringify(remote);
        Object.assign(S, { data: merged.data, prefs: merged.prefs, views: merged.views }); S.ui.collapsed = merged.collapsed;
        continue;
      }
      version = Number(result.version);
      // Keep server-stamped authors and times without replacing edits made during this request.
      applyWorkspaceSaveFields(values.data, result.data);
      applyWorkspaceSaveFields(S.data, result.data);
      lastSnapshot = JSON.stringify(values);
      if (currentSnapshot() === lastSnapshot) dirty = false;
      else persist();
      lastSaveError = null;
      return true;
     }
    } finally {
      saving = false;
    }
  }).catch(error => {
    lastSaveError = error;
    window.dispatchEvent(new CustomEvent('task2-save-error', { detail: error.message }));
    return false;
  });
  return chain;
}

function directoryMembers(rows, current) {
  return rows.map(u => ({ ...(current.find(m => m.id === u.id) || { email:'',team:'',title:'OTOTR',c:'#5A67D8',last:0,tz:'Europe/Istanbul' }), id:u.id,name:u.name,role:u.role,status:u.status || 'active' }));
}
function remoteSnapshot(result, fallback) {
  if (result.identity?.id !== S.data.me) throw new Error('ERP oturumu değişti. Yeniden giriş yapın.');
  const data = structuredClone(result.data), personal = data._task2 || {}; delete data._task2;
  data.me = S.data.me;
  data.members = result.directory ? directoryMembers(result.directory, S.data.members) : S.data.members;
  data.tasks?.forEach(t => { t.desc = sanitizeHtml(t.desc); });
  const prefs = { ...fallback.prefs, ...(personal.prefs || {}), name:result.identity.name };
  return { data, prefs, views:personal.views || fallback.views, collapsed:personal.collapsed ?? fallback.collapsed };
}

export async function flushWorkspace() {
  clearTimeout(_saveT);
  if (!await persist()) throw lastSaveError || new Error('ERP kaydı doğrulanamadı. Yeniden giriş yapın.');
}

async function reconcileWrite(confirm) {
  const actor = S.data.me;
  const result = await request('GET');
  if (S.data.me !== actor || result.identity?.id !== actor) throw new Error('ERP oturumu değişti.');
  const updated = { ...result.data };
  if (!Array.isArray(updated.tasks)) return false;
  delete updated._task2;
  updated.tasks.forEach((t) => { t.desc = sanitizeHtml(t.desc); });
  // Only called after a batch whose earlier edits were already acknowledged.
  // Recover an acknowledged-but-lost HTTP response or a concurrent version bump.
  const members = result.directory ? directoryMembers(result.directory, S.data.members) : S.data.members;
  Object.assign(S.data, updated, { me: actor, members });
  version = Number(result.version);
  lastSnapshot = currentSnapshot(); dirty = false; lastSaveError = null;
  return confirm(updated.tasks);
}

export const reconcileCommandWrite = ids => reconcileWrite(tasks => ids.length > 0 && ids.every(id => tasks.some(t => t.id === id)));
export const reconcileTaskWrite = proof => reconcileWrite(tasks => taskWriteConfirmed(proof, tasks));

export async function analyzeTaskDirective(text) {
  if (!session || isMemberDemo) throw new Error('ERP oturumu gerekli.');
  const { data, error } = await client.functions.invoke('task-command-plan', { body: { command: text }, signal: AbortSignal.timeout(45000) });
  if (error) {
    let payload;
    try { payload = await error.context?.json(); } catch { /* Invalid gateway response. */ }
    const e = new Error(payload?.error || 'Talimat analizi tamamlanamadı. Yeniden deneyin.');
    e.code = payload?.code;
    throw e;
  }
  return data;
}

export async function readProfilePhotos(ids) {
  if (!session || isMemberDemo) throw new Error('ERP oturumu gerekli.');
  const { data, error } = await client.rpc('task2_profile_photo', { p_action: 'read', p_data: { ids } });
  if (error) throw new Error(error.message || 'Profil fotoğrafları alınamadı.');
  return data || [];
}
export async function writeProfilePhoto(id, image, version) {
  if (!session || isMemberDemo) throw new Error('ERP oturumu gerekli.');
  const { data, error } = await client.rpc('task2_profile_photo', { p_action: image ? 'save' : 'remove', p_data: { id, image, version } });
  if (error) throw new Error(error.message || 'Profil fotoğrafı kaydedilemedi.');
  return data;
}

export const refreshWorkspace=()=>refresh(true);
async function refresh(force = false) {
  if (!session || S.ui.contextReloading || (!force && document.hidden) || saving || dirty) return;
  if(!force&&document.activeElement?.dataset?.blur&&document.activeElement.dataset.in!=='drawerTitleDraft')return;
  const healthWasError=S.ui.workspaceHealth?.state==='error';
  try {
    const result = await request('GET');
    if(authority&&(result.identity?.id!==authority.id||result.identity?.scope!==authority.scope||result.identity?.role!==authority.role)){
      S.ui.contextReloading=true;lockVault();
      const {render}=await import('./shell/render.js');render();location.reload();return;
    }
    if (Number(result.version) > version && !dirty) {
      const actor = S.data.me;
      if (result.identity?.id !== actor) return;
      const members = result.directory ? directoryMembers(result.directory, S.data.members) : S.data.members;
      const updated = { ...result.data };
      const privatePrefs = updated._task2 || {};
      delete updated._task2;
      updated.tasks?.forEach(task => { task.desc = sanitizeHtml(task.desc); });
      Object.assign(S.data, updated, { me: actor, members });
      if (privatePrefs.prefs) Object.assign(S.prefs, privatePrefs.prefs);
      S.prefs.name = members.find(member => member.id === actor)?.name || S.prefs.name;
      if (privatePrefs.views) S.views = privatePrefs.views;
      if (privatePrefs.collapsed !== undefined) S.ui.collapsed = Boolean(privatePrefs.collapsed);
      version = Number(result.version);
      lastSnapshot = currentSnapshot();
      const { render } = await import('./shell/render.js');
      render();
    } else if (!dirty && result.identity?.id === S.data.me && Array.isArray(result.directory)) {
      // HR role/name/status changes do not change the shared task version.
      const members = directoryMembers(result.directory, S.data.members);
      if (JSON.stringify(members) !== JSON.stringify(S.data.members)) {
        S.data.members = members;
        S.prefs.name = result.identity.name;
        lastSnapshot = currentSnapshot();
        const { render } = await import('./shell/render.js'); render();
      }
    }
    if(healthWasError){const {render}=await import('./shell/render.js');render();}
  } catch (error) {
    S.ui.workspaceHealth={...(S.ui.workspaceHealth||{}),state:'error',error:error.message};
    if (error.status === 401 || error.status === 403) { await leaveWorkspace(); return; }
    window.dispatchEvent(new CustomEvent('task2-save-error', { detail: error.message }));
  }
}

export function renderErpLogin() {
  document.documentElement.lang = 'tr';
  document.title = 'OTOTR · Görevler';
  const app = document.querySelector('#app');
  app.innerHTML = `<main class="task2-login"><form class="task2-login-form">
    <div class="task2-login-brand"><img src="./mobile/brand-logo.svg" width="174" height="52" alt="OtoTR Ekspertiz"></div>
    <h1>OTOTR · Görevler</h1>
    <label>E-posta<input name="email" type="email" autocomplete="username" required></label>
    <label>Parola<input name="password" type="password" autocomplete="current-password" required></label>
    <p role="alert" hidden></p>
    <button class="btn btn-primary" type="submit">Giriş yap</button>
    <a class="btn btn-secondary" href="?demo=task">Örnek çalışma alanını aç</a>
  </form></main>`;
  const form = app.querySelector('form');
  const submit = form.querySelector('button');
  const errorBox = form.querySelector('[role="alert"]');
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (submit.disabled) return;
    errorBox.hidden = true;
    submit.disabled = true;
    try {
      const { error } = await signIn(client, form.elements.email.value, form.elements.password.value);
      if (error) throw error;
      location.reload();
    } catch {
      errorBox.textContent = 'Giriş yapılamadı. E-posta ve parolanızı kontrol edip tekrar deneyin.';
      errorBox.hidden = false;
      submit.disabled = false;
    }
  });
}

export async function leaveWorkspace() {
  lockVault();
  await erpSignOut(client);
  location.replace('./');
}

const assignmentReceipts = createAssignmentReceiptService({
  rpc: async (name, args) => {
    const { data, error } = await client.rpc(name, args);
    if (error) throw Error(error.message || 'Kabul kaydı alınamadı.');
    return data;
  },
  getVersion: () => version,
  getSnapshot: currentSnapshot,
  isReady: () => !!session && !saving && !dirty && version > 0 && currentSnapshot() === lastSnapshot && !new URLSearchParams(location.search).has('demo'),
  newId: () => crypto.randomUUID(),
});
export const readAssignmentReceipt = id => assignmentReceipts.read(id);
export const acceptAssignment = id => assignmentReceipts.accept(id);
export const assignmentReceiptCurrent = id => assignmentReceipts.current(id);
export const workspaceVersion = () => version;

const deliveries = createDeliveryService({
  rpc: async args => {
    const { data, error } = await client.rpc('task2_delivery_action', args);
    if (error) throw Error(error.message || 'Teslim işlemi doğrulanamadı.');
    return data;
  },
  getVersion: () => version,
  getSnapshot: currentSnapshot,
  isReady: () => !!session && !saving && !dirty && version > 0 && currentSnapshot() === lastSnapshot && !new URLSearchParams(location.search).has('demo'),
  sync: () => refresh(true),
  newId: () => crypto.randomUUID(),
});
export const readTaskDelivery = id => deliveries.read(id);
export const advanceTaskDelivery = (id, action, payload) => deliveries.act(id, action, payload);
export const taskDeliveryCurrent = id => deliveries.current(id);

const handoffs = createHandoffService({
  rpc: async args => {
    const { data, error } = await client.rpc('task2_handoff_action', args);
    if (error) throw Error(error.message || 'Devir işlemi doğrulanamadı.');
    return data;
  },
  getVersion: () => version,
  getSnapshot: currentSnapshot,
  isReady: () => !!session && !saving && !dirty && version > 0 && currentSnapshot() === lastSnapshot && !new URLSearchParams(location.search).has('demo'),
  sync: () => refresh(true),
  newId: () => crypto.randomUUID(),
});
export const readTaskHandoff = id => handoffs.read(id);
export const advanceTaskHandoff = (id, action, payload) => handoffs.act(id, action, payload);
export const taskHandoffCurrent = id => handoffs.current(id);

// Use the existing authenticated project. The organization service checks the
// HQ role itself. A directory result never grants access to personnel records.
export async function readOrgSnapshot() {
  if (!session || !client || new URLSearchParams(location.search).has('demo')) return null;
  if (['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname) && new URL(cfg.url).origin !== location.origin) return null;
  if (S.ui.assigneeScope === 'hq') {
    const { data, error } = await client.functions.invoke('hr-account-management', {
      body: { action: 'organization' }, signal: AbortSignal.timeout(6000),
    });
    if (!error && Array.isArray(data?.people) && Array.isArray(data?.branches)) return { source: 'hr', data };
  }
  const { data, error } = await client.rpc('task2_org_action', { p_action: 'directory', p_data: {} })
    .abortSignal(AbortSignal.timeout(6000));
  return error ? null : { source: 'task2', data };
}

export const hasTaskWorkspaceSession = () => Boolean(session) && !new URLSearchParams(location.search).has('demo');

export async function taskCorrectionIntervene(id, action = 'read', payload = {}) {
  if (!session) throw Error('Aktif ERP oturumu gerekli.');
  const { data, error } = await client.rpc('task2_correction_intervene', { p_task_id: id, p_action: action, p_data: payload });
  if (error) throw Error(error.message || 'Koordinatör işlemi tamamlanamadı.');
  return data;
}

export async function taskCorrectionQueue(id) {
  if (!session) throw Error('Aktif ERP oturumu gerekli.');
  const { data, error } = await client.rpc('task2_correction_queue', id ? { p_task_id: id } : {});
  if (error) throw Error(error.message || 'Düzeltme takibi okunamadı.');
  return data;
}

export async function taskProofAction(kind, id, action, payload = {}) {
  if (!session) throw Error('Aktif ERP oturumu gerekli.');
  const { data, error } = await client.rpc('task2_proof', { p_kind: kind, p_task_id: id, p_action: action, p_data: payload });
  if (error) throw Error(error.message || 'Kanıt dosyası işlemi tamamlanamadı.');
  return data;
}

export async function orgTaskAction(action, payload = {}, configure = false) {
  if (!session || new URLSearchParams(location.search).has('demo')) throw Error('Aktif ERP oturumu gerekli.');
  const { data, error } = await client.rpc(configure ? 'task2_org_config' : 'task2_org_action', { p_action: action, p_data: payload });
  if (!error) return data;
  if (error.code === 'PGRST202') throw Error('Birimler arası görev servisi bu ortamda henüz etkin değil.');
  throw Error(error.message || 'Birimler arası görev işlemi tamamlanamadı.');
}
export async function agentIntakeAction(action, payload = {}) {
  if (!session || new URLSearchParams(location.search).has('demo')) throw Error('Aktif ERP oturumu gerekli.');
  const { data, error } = await client.rpc('task2_agent_intake', { p_action: action, p_data: payload });
  if (!error) return data;
  if (error.code === 'PGRST202') throw Error('Ajan ve koordinatör bağlantısı bu ortamda henüz etkin değil.');
  throw Error(error.message || 'Ajan işlemi tamamlanamadı.');
}
