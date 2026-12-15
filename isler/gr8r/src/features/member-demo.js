import {ensureOpsRoster} from './ops-roster.js';
import { D, S, canManageDemo, canSee, me, mem, proj, save, teamsList, visibleProjects } from '../core/store.js';
import { esc, uid } from '../core/utils.js';
import { demoOwner, hostedDemoSnapshot, isHostedDemo, isTaskScenario, memberDemoData, personTeams } from '../data/member-demo.js';
import { seed } from '../data/seed.js';
import { A, IN, confirmDlg } from '../actions/actions.js';
import { closeModal, openModal } from '../overlays/modals.js';
import { go } from '../shell/render.js';
import { toast } from '../ui/toast.js';
import { memberIdentity } from '../components/member-identity.js';
import { ic } from '../core/icons.js';
import './member-demo.css';
import { registerDemoWorkflows } from './demo-workflows.js';
import { isFlowTask, reconcileFlowPeople } from './workflow-engine.mjs';

export const demoRole = value => ({ Owner: 'Sistem yöneticisi', Admin: 'Yönetici', Member: 'Çalışan', Guest: 'İzleyici' })[value] || 'İzleyici';
const editableRoles = ['Admin', 'Member', 'Guest'];

export function demoBanner() {
  const users = D().members.filter(m => m.status === 'active');
  return `<aside class="demo-persona" aria-label="Demo oturumu">
    <div><strong>Yönetim demosu</strong><span>${isTaskScenario ? 'Ayrı görev örnekleri · ' : isHostedDemo ? 'Örnek çalışan ve görevler · ' : ''}Değişiklikler bu tarayıcıya kaydedilir.</span></div>
    <div class="demo-persona-controls"><label for="demo-persona">Kullanıcı olarak dene</label>
      <select class="input" id="demo-persona" data-in="demoPersona">${users.map(m =>
        `<option value="${esc(m.id)}" ${m.id === D().me ? 'selected' : ''}>${esc(m.name)} · ${demoRole(m.role)}</option>`).join('')}</select>
      <button class="btn btn-secondary btn-sm" data-a="demoWorkflows">Modül iş akışları</button>
      ${D().me === demoOwner ? '' : '<button class="btn btn-secondary btn-sm" data-a="demoReturn">Yöneticiye dön</button>'}
    </div></aside>`;
}

function openPersona(id) {
  const person = mem(id);
  if (!person || person.status !== 'active') return;
  D().me = person.id;
  S.prefs.name = person.name;
  Object.assign(S.ui, { drawer: null, drawerFull: false, palette: null, modals: [], subOpen: null, history: [],
    inboxSel: null, membersTab: 'members', memQ: '', demoTeam: '', demoProject: '', searchQ: '', projQ: '' });
  document.getElementById('toasts')?.replaceChildren();
  save();
  go(id === demoOwner ? 'members' : 'mytasks', {}, { back: true });
}

async function loadSnapshot() {
  if (isHostedDemo) return hostedDemoSnapshot;
  const res = await fetch('./uyelik-verisi.json', { cache: 'no-store' });
  if (!res.ok) throw Error('Yerel ekip ve proje kopyası yüklenemedi.');
  const snapshot = await res.json();
  return snapshot;
}

function setDemoBranches(snapshot) {
  S.ui.assigneeBranches = snapshot.branches || [];
  D().demoBranches = S.ui.assigneeBranches;
  if(isHostedDemo){ensureOpsRoster(D());S.ui.assigneeBranches=D().demoBranches;}
  const ids = new Map(snapshot.people.map(person => [person.id, person.branchId]));
  for (const person of D().members) {
    if (!Object.hasOwn(person, 'branchId')) person.branchId = ids.get(person.id) || (person.id === demoOwner ? 'hq' : '');
  }
}

export async function startMemberDemo() {
  registerDemoWorkflows();
  try {
    const snapshot = await loadSnapshot();
    if (!D().demoSnapshot) S.data = memberDemoData(seed(), snapshot);
    setDemoBranches(snapshot);
  } catch (error) {
    if (!D().demoSnapshot) throw error;
    S.ui.assigneeBranches = D().demoBranches || [];
  }
  const cleanNames = {
    'Demo Yöneticisi': 'Deniz Soydan', 'Demo Koordinatörü': 'Kerem Erden',
    'Demo Franchise Sorumlusu': 'Baran Önder', 'Demo Finans Sorumlusu': 'Ece Alkan',
    'Demo İK Sorumlusu': 'Selin Uslu', 'Demo Yorum Sorumlusu': 'Aylin Demiröz',
    'Demo Şikâyet Sorumlusu': 'Emre Bilge', 'Demo Şube Çalışanı': 'Ozan Taner', 'Demo İzleyici': 'İpek Başar',
  };
  D().members.forEach(person => { if (cleanNames[person.name]) person.name = cleanNames[person.name]; });
  if (me()?.status !== 'active') D().me = demoOwner;
  IN.demoPersona = el => openPersona(el.value);
  IN.demoFilter = el => A.set({ dataset: { k: el.name, v: el.value } });
  A.demoReturn = () => openPersona(demoOwner);
  A.demoTeamMembers = el => {
    Object.assign(S.ui, { memQ: '', demoTeam: el.dataset.id, demoProject: '' });
    go('members');
  };
  A.invite = () => { if (canManageDemo()) openModal({ type: 'demoMember' }); };
  A.demoEdit = el => { if (editable(el.dataset.id)) openModal({ type: 'demoMember', id: el.dataset.id }); };
  A.ctxRole = A.demoEdit;
  A.share = el => {
    const p = proj(el.dataset.id || S.ui.params.id);
    if (canSee(p)) openModal({ type: 'demoProjectMembers', id: p.id });
  };
  A.demoSavePerson = savePerson;
  A.demoSaveProjectMembers = saveProjectMembers;
  A.removeMember = el => confirmDelete(el.dataset.id);
  A.demoToggleStatus = el => toggleStatus(el.dataset.id);
  A.newTeam = A.editTeam = A.deleteTeam = () => toast('Ekip üyeliklerini Üyeler sayfasından düzenleyin.', { kind: 'info' });
  A.newWorkspace = () => toast('Bu demo OTOTR Görev Takip çalışma alanını kullanır.', { kind: 'info' });
  A.resetDemo = () => {
    if (D().me !== demoOwner) return;
    confirmDlg({ title: 'Demo sıfırlansın mı?', body: 'Yerel değişiklikler silinir ve başlangıçtaki ekip ile proje listesi geri yüklenir.',
      ok: 'Demoyu sıfırla', danger: true, run: async () => {
        try {
          const snapshot = await loadSnapshot();
          if(isHostedDemo) {
            localStorage.removeItem('ototr.isler.org-edits.v1');
            localStorage.removeItem('ototr.isler.org-assignment.v1');
            localStorage.removeItem('ototr.isler.org-order.v1.'+D().me);
          }
          S.data = memberDemoData(seed(), snapshot);
          setDemoBranches(snapshot);
          openPersona(demoOwner);
        }
        catch { toast('Yerel ekip ve proje kopyası yüklenemedi.', { kind: 'err' }); }
      } });
  };
  return { demo: true };
}

const editable = id => canManageDemo() && id !== demoOwner && id !== D().me && mem(id);
const currentModal = () => S.ui.modals.at(-1);

function filterOptions(items, value, label) {
  return `<option value="">${label}</option>${items.map(x =>
    `<option value="${esc(x.id)}" ${x.id === value ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}`;
}

export function demoRoster() {
  const people = D().members.filter((p) => p.id !== demoOwner && p.status === 'active').length;
  const units = teamsList().length, projects = D().projects.length;
  const q = (S.ui.memQ || '').trim().toLocaleLowerCase('tr');
  const teams = teamsList();
  const projectList = visibleProjects();
  const rows = D().members.filter(m => m.id !== demoOwner && (!q || `${m.name} ${demoRole(m.role)}`.toLocaleLowerCase('tr').includes(q)) &&
    (!S.ui.demoTeam || personTeams(m).includes(S.ui.demoTeam)) &&
    (!S.ui.demoProject || projectList.find(p => p.id === S.ui.demoProject)?.members.includes(m.id)));
  return `<div class="page wide demo-roster"><div class="ph"><div><h1>Erişim ve Yetkiler</h1>
    <p>Organizasyon çalışanlarının sistem erişimleri · ${people} aktif üye · ${units} birim${projects ? ' · ' + projects + ' kayıtlı proje' : ''}</p></div>
    <div class="acts"><button class="btn btn-secondary" data-a="go" data-r="organization">${ic('network', 14)}Organizasyon</button><button class="btn btn-secondary" data-a="go" data-r="teams">${ic('users', 14)}Ekipler</button>
    <button class="btn btn-secondary" data-a="go" data-r="projects">${ic('folder-kanban', 14)}Projeler</button>
    ${canManageDemo() ? `<button class="btn btn-primary" data-a="invite">${ic('user-plus', 14)}Üye ekle</button>` : ''}</div></div>
    <div class="demo-filters"><input class="input" id="mem-q" data-in="memQ" value="${esc(S.ui.memQ || '')}" placeholder="Çalışan veya yetki ara" aria-label="Çalışan veya yetki ara">
    <select class="input" name="demoTeam" data-in="demoFilter" aria-label="Ekibe göre filtrele">${filterOptions(teams, S.ui.demoTeam, 'Tüm ekipler')}</select>
    <select class="input" name="demoProject" data-in="demoFilter" aria-label="Projeye göre filtrele">${filterOptions(projectList, S.ui.demoProject, 'Tüm projeler')}</select></div>
    <div class="panel"><table class="perm-t demo-table"><thead><tr><th>Çalışan</th><th>Sistem rolü</th><th>Ekip erişimi</th><th>Proje erişimi</th><th>Durum</th>${canManageDemo() ? '<th>İşlemler</th>' : ''}</tr></thead>
    <tbody>${rows.map(m => {
      const assignedTeams = teams.filter(t => personTeams(m).includes(t.id));
      const assignedProjects = projectList.filter(p => p.members.includes(m.id));
      const inactive = m.status === 'deactivated';
      return `<tr><td data-label="Çalışan">${memberIdentity(m, '', { demo: true })}</td>
        <td data-label="Sistem rolü">${esc(demoRole(m.role))}</td>
        <td data-label="Ekipler"><div class="demo-links">${assignedTeams.map(t =>
          `<button class="badge" data-a="go" data-r="team" data-id="${t.id}">${esc(t.name)}</button>`).join('') || '—'}</div></td>
        <td data-label="Proje erişimi"><div class="demo-links">${assignedProjects.map(p =>
          `<button class="badge" data-a="go" data-r="project" data-id="${p.id}">${esc(p.name)}</button>`).join('') || '—'}</div></td>
        <td data-label="Durum"><span class="badge ${inactive ? 'badge-muted' : 'badge-success'}">${inactive ? 'Pasif' : 'Aktif'}</span></td>
        ${canManageDemo() ? `<td data-label="İşlemler"><div class="demo-links">${editable(m.id) ?
          `<button class="btn btn-secondary btn-sm" data-a="demoEdit" data-id="${m.id}">Düzenle</button>
          <button class="btn btn-ghost btn-sm" data-a="demoToggleStatus" data-id="${m.id}">${inactive ? 'Etkinleştir' : 'Pasife al'}</button>
          <button class="btn btn-ghost btn-sm demo-delete" data-a="removeMember" data-id="${m.id}">Sil</button>` : 'Etkin kullanıcı'}</div></td>` : ''}</tr>`;
    }).join('') || '<tr><td colspan="6">Filtrelere uyan çalışan bulunamadı.</td></tr>'}</tbody></table></div></div>`;
}

function checks(items, field, selected, locked = null) {
  return items.map(({ id, name }) => `<label class="demo-check"><input type="checkbox" name="${field}" value="${esc(id)}"
    ${selected.includes(id) ? 'checked' : ''} ${id === locked ? 'disabled' : ''}><span>${esc(name)}</span></label>`).join('');
}

const formFooter = label => `<div class="modal-f"><span class="sp"></span><button class="btn btn-secondary" type="button" data-a="closeModal">Vazgeç</button>
  <button class="btn btn-primary" type="submit">${label}</button></div>`;

export function demoMemberModal(m, header) {
  const person = m.id ? editable(m.id) : null;
  if (!canManageDemo() || (m.id && !person)) return header('Üye düzenlenemiyor');
  const teams = teamsList();
  const projects = D().projects.filter(p => !p.archived);
  const selectedProjects = projects.filter(p => p.members.includes(m.id)).map(p => p.id);
  return `${header(person ? 'Üyeyi düzenle' : 'Üye ekle')}
    <form data-submit="demoSavePerson"><div class="modal-b">
      <div class="field"><label class="label" for="demo-name">Ad soyad</label><input class="input" id="demo-name" name="name" value="${esc(person?.name || '')}" required maxlength="120" autofocus></div>
      <div class="field"><label class="label" for="demo-role">Rol</label><select class="input" id="demo-role" name="role">${editableRoles.map(role =>
        `<option value="${role}" ${(person?.role || 'Member') === role ? 'selected' : ''}>${demoRole(role)}</option>`).join('')}</select></div>
      <div class="field"><label class="label" for="demo-branch">Şube</label><select class="input" id="demo-branch" name="branchId">${filterOptions(S.ui.assigneeBranches || [], person?.branchId, 'Şube belirtilmemiş')}</select></div>
      <fieldset class="demo-choices"><legend>Ekip üyelikleri</legend>${checks(teams, 'teams', person ? personTeams(person) : [])}</fieldset>
      <fieldset class="demo-choices"><legend>Proje üyelikleri</legend>${checks(projects.filter(p => p.lead !== m.id), 'projects', selectedProjects)}
        ${projects.filter(p => p.lead === m.id).map(p => `<span class="demo-check">${esc(p.name)} · Proje sorumlusu</span>`).join('')}</fieldset>
      <p class="demo-form-error" role="alert" hidden></p>
    </div>${formFooter(person ? 'Değişiklikleri kaydet' : 'Üye ekle')}</form>`;
}

export function demoProjectMembersModal(m, header) {
  const p = proj(m.id);
  if (!canSee(p)) return header('Proje erişimi gerekli');
  const people = D().members.filter(x => x.id !== demoOwner && (x.status === 'active' || p.members.includes(x.id)));
  const title = header('Proje üyeleri', esc(p.name));
  if (!canManageDemo()) return `${title}<ul class="modal-b demo-project-people">${people.filter(x => p.members.includes(x.id))
    .map(x => `<li>${esc(x.name)}</li>`).join('') || '<li>Proje üyesi yok.</li>'}</ul>`;
  return `${title}<form data-submit="demoSaveProjectMembers"><div class="modal-b">
    <fieldset class="demo-choices"><legend>Bu projeye erişebilen kişiler</legend>${checks(people, 'people', p.members, p.lead)}</fieldset>
    ${p.lead ? '<p class="hint">Proje sorumlusunun üyeliğini kaldırmak için önce proje sorumlusunu değiştirin.</p>' : ''}
    </div>${formFooter('Proje üyelerini kaydet')}</form>`;
}

function setProjectAccess(p, id, allow) {
  if (allow) {
    if (!p.members.includes(id)) p.members.push(id);
  } else if (p.members.includes(id)) {
    p.members = p.members.filter(member => member !== id);
    if (p.perms) delete p.perms[id];
    for (const t of D().tasks.filter(t => t.project === p.id)) clearAssignment(t, id);
  }
}

function clearAssignment(task, id) {
  if (isFlowTask(task)) return;
  if (task.assignee === id) task.assignee = null;
  if (task.helpers) task.helpers = task.helpers.filter(person => person !== id);
}

function savePerson(form) {
  const m = currentModal();
  if (!canManageDemo() || m?.type !== 'demoMember' || (m.id && !editable(m.id))) return;
  const f = new FormData(form);
  const name = String(f.get('name') || '').trim();
  const role = f.get('role');
  if (!name || !editableRoles.includes(role)) {
    const error = form.querySelector('.demo-form-error');
    error.textContent = 'Ad soyad ve geçerli bir rol girin.';
    error.hidden = false;
    return;
  }
  const ids = new Set(f.getAll('teams'));
  const demoTeams = teamsList().filter(t => ids.has(t.id)).map(t => t.id);
  const pids = new Set(f.getAll('projects'));
  const person = m.id ? mem(m.id) : { id: uid('demo-uye-'), email: '', status: 'active', last: null,
    c: '#4e68b6', title: 'Demo üyesi', tz: 'Europe/Istanbul' };
  const branchId = S.ui.assigneeBranches?.find(branch => branch.id === f.get('branchId'))?.id || '';
  Object.assign(person, { name, role, branchId, demoTeams, team: demoTeams.includes(person.team) ? person.team : demoTeams[0] || '' });
  if (!m.id) D().members.push(person);
  for (const p of D().projects.filter(p => !p.archived)) setProjectAccess(p, person.id, p.lead === person.id || pids.has(p.id));
  save();
  closeModal();
  toast(m.id ? 'Üye güncellendi.' : 'Demo üyesi eklendi.');
}

function saveProjectMembers(form) {
  const m = currentModal();
  const p = m?.type === 'demoProjectMembers' && proj(m.id);
  if (!canManageDemo() || !p) return;
  const ids = new Set(new FormData(form).getAll('people'));
  for (const person of D().members) {
    if (person.id !== demoOwner) setProjectAccess(p, person.id, person.id === p.lead || ids.has(person.id));
  }
  save();
  closeModal();
  toast('Proje üyeleri kaydedildi.');
}

function toggleStatus(id) {
  const person = editable(id);
  if (!person) return;
  if (person.status === 'deactivated') {
    person.status = 'active';
    save();
    go('members', {}, { back: true });
    toast('Üye etkinleştirildi.');
    return;
  }
  confirmDlg({ title: 'Üye pasife alınsın mı?', body: `${esc(person.name)} kullanıcı seçicisinden çıkarılır. Üyelikleri saklanır.`,
    ok: 'Pasife al', danger: true, run: () => {
      if (!editable(id)) return;
      person.status = 'deactivated';
      reconcileFlowPeople(D());
      save();
      go('members', {}, { back: true });
      toast('Üye pasife alındı.');
    } });
}

function confirmDelete(id) {
  const person = editable(id);
  if (!person) return;
  if (D().tasks.some((t) => isFlowTask(t) && t.status !== 'done' &&
    (t.workflowMeta.run.owners.includes(id) || t.workflowMeta.run.reviewer === id))) {
    toast('Önce Ajan ve iş akışları merkezindeki İK sorumluluk devrini tamamlayın.', { kind: 'info' });
    return;
  }
  confirmDlg({ title: 'Demo üyesi silinsin mi?', body: `${esc(person.name)} ekiplerden, projelerden ve kullanıcı seçicisinden çıkarılır. Görevleri korunur ve atamaları kaldırılır.`,
    ok: 'Üyeyi sil', danger: true, run: () => {
      if (!editable(id)) return;
      for (const p of D().projects) {
        if (p.lead === id) p.lead = null;
        setProjectAccess(p, id, false);
      }
      for (const task of D().tasks) clearAssignment(task, id);
      D().members = D().members.filter(m => m.id !== id);
      save();
      go('members', {}, { back: true });
      toast('Demo üyesi silindi.');
    } });
}
