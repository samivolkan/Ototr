import { D, me, canManageDemo } from '../core/store.js';
import { isHostedDemo } from '../data/member-demo.js';
import { esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import './org-assignment.css';

const key = 'ototr.isler.org-assignment.v1';
const unitEdits = 'ototr.isler.org-edits.v1';
const modes = {
  move: 'Ana birimi değiştir',
  add: 'Ek birime bağla',
  remove: 'Ek birimden çıkar',
  lead: 'Birim yöneticisi ata',
  deputy: 'Yönetici yardımcısını düzenle',
};
const allowed = () => isHostedDemo && canManageDemo() && me()?.status === 'active';
const index = (rows) => new Map(rows.map((r) => [r.id, r]));
const memberOf = (p, id) => p.units.some((link) => link.id === id);
const primary = (p) => p.units[0]?.id || '';
const requireValue = (ok, message) => {
  if (!ok) throw Error(message);
};
const roster = (data = D()) => JSON.stringify(data.members.map((p) => [p.id, p.status, p.role, p.team, p.demoTeams]));
let current;

// Every preview and replay works on its own directory projection. No writes to
// the account store, actual memberships, permissions, projects or work items.
function project(snapshot, edit) {
  const units = index(snapshot.units.map((u) => ({ ...u, deputyIds: [...(u.deputyIds || [])] })));
  const people = index(snapshot.people.map((p) => ({ ...p, units: [...p.units] })));
  const { mode, personId, unitId, replacementId } = edit;
  const person = people.get(personId);
  const to = units.get(unitId);
  requireValue(person && to && Object.hasOwn(modes, mode), 'Çalışan ve birim seçin.');
  const from = units.get(primary(person));
  const moving = mode === 'move';
  const leaving = moving ? from : mode === 'remove' ? to : null;

  function supervisor(unit, except) {
    const seen = new Set();
    while (unit && !seen.has(unit.id)) {
      seen.add(unit.id);
      if (unit.managerId !== except && people.has(unit.managerId)) return unit.managerId;
      unit = units.get(unit.parentId);
    }
    return null;
  }
  function join(p, unit) {
    if (!memberOf(p, unit.id)) p.units.push({ id: unit.id });
  }
  function lead(unit, manager) {
    requireValue(manager && unit.managerId !== manager.id, 'Ayrılan yöneticinin yerine başka bir çalışan seçin.');
    const previous = unit.managerId;
    join(manager, unit);
    unit.managerId = manager.id;
    unit.deputyIds = unit.deputyIds.filter((id) => id !== manager.id);
    if (primary(manager) === unit.id || manager.managerId === previous)
      manager.managerId = supervisor(units.get(unit.parentId), manager.id);
    for (const p of people.values()) {
      if (p.id === manager.id) continue;
      const own = units.get(primary(p));
      // An existing lead of a child unit now reports to the new parent lead.
      if (own === unit || (previous && p.managerId === previous && own?.parentId === unit.id && own.managerId === p.id))
        p.managerId = manager.id;
    }
  }
  if (moving) {
    requireValue(primary(person) === edit.fromId, 'Çalışanın ana birimi değişti. Şemayı yenileyin.');
    requireValue(from !== to, 'Çalışan zaten bu ana birimde. Başka bir birim seçin.');
  }
  if (mode === 'remove')
    requireValue(
      from !== to && memberOf(person, unitId),
      'Yalnızca ek üyelik kaldırılabilir. Ana birimi değiştirmek için taşıma işlemini seçin.',
    );
  if (leaving) {
    if (leaving.managerId === personId) lead(leaving, people.get(replacementId));
    leaving.deputyIds = leaving.deputyIds.filter((id) => id !== personId);
    person.units = person.units.filter((link) => link.id !== leaving.id);
  }
  if (moving) {
    person.units = [{ id: unitId }, ...person.units.filter((link) => link.id !== unitId)];
    const automatic = supervisor(to, personId);
    if (edit.supervisorId) requireValue(people.has(edit.supervisorId), 'Bağlı yönetici artık etkin değil.');
    person.managerId = edit.supervisorId || automatic;
    requireValue(person.managerId || (!to.parentId && to.managerId === personId), 'Bu birim için bağlı yönetici seçin.');
  } else if (mode === 'add') {
    requireValue(!memberOf(person, unitId), 'Çalışan bu birimde zaten kayıtlı.');
    join(person, to);
    if (!from) person.managerId = supervisor(to, personId);
  } else if (mode === 'lead') {
    requireValue(to.managerId !== personId, 'Çalışan zaten bu birimin yöneticisi.');
    lead(to, person);
  } else if (mode === 'deputy') {
    requireValue(
      to.managerId && to.managerId !== personId,
      'Yardımcı, birim yöneticisinden farklı olmalı. Önce bir yönetici seçin.',
    );
    if (edit.withdraw) {
      requireValue(to.deputyIds.includes(personId), 'Yardımcılık kaydı bulunamadı.');
      to.deputyIds = to.deputyIds.filter((id) => id !== personId);
    } else {
      join(person, to);
      if (!from) person.managerId = to.managerId;
      if (!to.deputyIds.includes(personId)) to.deputyIds.push(personId);
    }
  }
  requireValue(person.units.length, 'Çalışanı birimsiz bırakamazsınız.');
  for (const p of people.values()) {
    let next = p;
    const seen = new Set();
    while (next) {
      requireValue(!seen.has(next.id), 'Bu seçim yönetici zincirinde döngü oluşturuyor. Başka bir yönetici seçin.');
      seen.add(next.id);
      next = people.get(next.managerId);
    }
  }
  return {
    ...snapshot,
    people: [...people.values()],
    units: [...units.values()],
  };
}

function read(raw) {
  const state = raw === null ? { version: 0, edits: [] } : JSON.parse(raw);
  requireValue(
    Number.isSafeInteger(state?.version) &&
      state.version >= 0 &&
      Array.isArray(state.edits) &&
      state.edits.every(
        (e) => e && Object.hasOwn(modes, e.mode) && typeof e.personId === 'string' && typeof e.unitId === 'string',
      ),
    'Kaydedilmiş atamalar okunamadı.',
  );
  return state;
}

export function applyOrgAssignments(snapshot) {
  current = null;
  if (!isHostedDemo || snapshot.source !== 'demo') return snapshot;
  let result = {
    ...snapshot,
    units: snapshot.units.map((u) => ({ ...u, deputyIds: [] })),
  };
  try {
    const raw = localStorage.getItem(key);
    const state = read(raw);
    let skipped = 0;
    for (const edit of state.edits) {
      // A removed unit or deactivated person must not be recreated on replay.
      try {
        result = project(result, edit);
      } catch {
        skipped++;
      }
    }
    current = {
      result,
      state,
      raw,
      skipped,
      units: localStorage.getItem(unitEdits),
      roster: roster(),
    };
  } catch {
    // Leave unreadable data intact. Never silently replace it on the next save.
  }
  return result;
}

const option = (id, name) => `<option value="${esc(id)}">${esc(name)}</option>`;
export function openAssignment(m, { personId, unitId, mode = 'move' } = {}, onSave) {
  if (!allowed() || document.getElementById('org-assignment')) return;
  const initial = current;
  let stale = false;
  const actor = me().id;
  const units = index(initial?.result.units || []);
  const people = index(initial?.result.people || []);
  const byName = (a, b) => a.name.localeCompare(b.name, 'tr');
  const staff = [...people.values()].sort(byName);
  const name = (id) => people.get(id)?.name || 'Atanmadı';
  const unitName = (id) => units.get(id)?.name || 'Birim yok';
  const fmtPerson = (p) => p.name + ' · ' + unitName(primary(p));
  const dialog = document.createElement('dialog');
  dialog.id = 'org-assignment';
  dialog.setAttribute('aria-labelledby', 'oa-title');
  dialog.innerHTML = `<form>
    <header><span class="oa-logo">${ic('users', 21)}</span><div><small>Organizasyon · Simülasyon</small>
      <h2 id="oa-title">Personel görevlendirme</h2></div>
      <button type="button" class="oa-x" data-close aria-label="Kapat">${ic('x', 19)}</button></header>
    <section>
      <label>İşlem<select name="mode">${Object.entries(modes)
        .map(([k, v]) => option(k, v))
        .join('')}</select></label>
      <label>Çalışan<select name="personId">${option('', 'Çalışan seçin')}${staff.map((p) => option(p.id, fmtPerson(p))).join('')}</select></label>
      <label><span data-target>Birim</span><select name="unitId"></select></label>
      <label hidden><span data-replace></span><select name="replacementId"></select></label>
      <label hidden>Bağlı yönetici<select name="supervisorId"></select></label>
      <div class="oa-preview" aria-live="polite"></div>
      <aside>${ic('info', 16)}<span>Yalnızca bu tarayıcıdaki örnek şema değişir. ERP hesapları, ekip erişimi, proje üyelikleri ve görev sahipleri korunur.</span></aside>
      ${initial?.skipped ? '<p class="oa-warning">Güncel kadroyla uyuşmayan ' + initial.skipped + ' eski işlem şemaya uygulanmadı.</p>' : ''}
      <p role="alert" hidden></p>
    </section>
    <footer>${initial?.state.edits.length ? '<button type="button" data-undo>Son işlemi geri al</button>' : ''}
      <button type="button" data-close>Vazgeç</button><button class="oa-save" type="submit">Uygula</button></footer>
  </form>`;
  const form = dialog.querySelector('form');
  const f = form.elements;
  const save = form.querySelector('[type=submit]');
  const error = form.querySelector('[role=alert]');
  const preview = form.querySelector('.oa-preview');
  const fail = (message) => {
    error.textContent = message;
    error.hidden = false;
  };
  const changed = () => fail('Kadro veya şema değişti. Sayfayı yenileyip tekrar deneyin.');
  function checkStorage(event) {
    if (event.key === 'ototr.isler.public-task-demo.v1') {
      try {
        const other = JSON.parse(event.newValue)?.data;
        if (other && roster(other) === initial?.roster && other.me === actor) return;
      } catch {
        /* Inconsistent shared demo data requires a reload. */
      }
    } else if (event.key && event.key !== key && event.key !== unitEdits) return;
    stale = true;
    save.disabled = true;
    changed();
  }
  f.mode.value = Object.hasOwn(modes, mode) ? mode : 'move';
  f.personId.value = people.has(personId) ? personId : '';
  function selection() {
    const p = people.get(f.personId.value);
    const unit = units.get(f.unitId.value);
    return {
      mode: f.mode.value,
      personId: f.personId.value,
      unitId: f.unitId.value,
      fromId: p ? primary(p) : '',
      replacementId: f.replacementId.value,
      supervisorId: f.supervisorId.value,
      withdraw: f.mode.value === 'deputy' && Boolean(unit?.deputyIds.includes(p?.id)),
    };
  }
  function targets(preferred) {
    const p = people.get(f.personId.value);
    const action = f.mode.value;
    const choices = [...units.values()]
      .filter((u) => {
        if (!p) return action !== 'remove';
        if (action === 'move') return primary(p) !== u.id;
        if (action === 'add') return !memberOf(p, u.id);
        if (action === 'remove') return primary(p) !== u.id && memberOf(p, u.id);
        return true;
      })
      .sort(byName);
    const item = (u) => option(u.id, units.has(u.parentId) ? unitName(u.parentId) + ' / ' + u.name : u.name);
    dialog.querySelector('[data-target]').textContent = action === 'remove' ? 'Kaldırılacak ek üyelik' : 'Hedef birim';
    f.unitId.innerHTML = option('', choices.length ? 'Birim seçin' : 'Uygun birim yok') + choices.map(item).join('');
    const auto = action === 'remove' && choices.length === 1 ? choices[0].id : '';
    f.unitId.value = choices.some((u) => u.id === preferred) ? preferred : auto;
  }
  function supervisors() {
    const { mode: action, personId: id, unitId: target, fromId } = selection();
    const leaving = units.get(action === 'move' ? fromId : action === 'remove' ? target : '');
    const replace = Boolean(id && leaving?.managerId === id);
    const options = staff
      .filter((p) => p.id !== id)
      .map((p) => option(p.id, fmtPerson(p)))
      .join('');
    f.replacementId.parentElement.hidden = !replace;
    dialog.querySelector('[data-replace]').textContent = replace ? 'Yeni yönetici · ' + leaving.name : '';
    f.replacementId.innerHTML = option('', 'Yerine geçecek kişiyi seçin') + (replace ? options : '');
    f.supervisorId.parentElement.hidden = action !== 'move';
    f.supervisorId.innerHTML = option('', 'Birim hiyerarşisine göre') + (action === 'move' ? options : '');
  }
  function show() {
    if (stale) return changed();
    error.hidden = true;
    save.disabled = true;
    const edit = selection();
    const p = people.get(edit.personId);
    const target = units.get(edit.unitId);
    save.textContent = edit.withdraw ? 'Yardımcılığı kaldır' : 'Uygula';
    if (!initial) return fail('Atamalar okunamadı. Tarayıcı depolamasını kontrol edip sayfayı yenileyin.');
    if (!p || !target) {
      preview.textContent =
        edit.mode === 'remove' && p && p.units.length < 2
          ? 'Kaldırılabilecek ek üyelik yok.'
          : 'Önizleme için çalışan ve hedef birimi seçin.';
      return;
    }
    try {
      const result = project(initial.result, edit);
      const next = result.people.find((row) => row.id === p.id);
      const affected = result.people.filter((row) => row.managerId !== people.get(row.id).managerId);
      const memberships = (row) => row.units.map((link) => unitName(link.id)).join(' · ') || 'Birim yok';
      const change = (label, before, after) =>
        `<div><small>${esc(label)}</small><span>${esc(before)} <b aria-label="yerine">→</b> <strong>${esc(after)}</strong></span></div>`;
      const leaders = result.units.filter((u) => u.managerId !== units.get(u.id).managerId);
      const rows = leaders.map((u) => change(u.name + ' · Yönetici', name(units.get(u.id).managerId), name(u.managerId)));
      const substitute = result.people.find((row) => row.id === edit.replacementId);
      if (substitute && memberships(substitute) !== memberships(people.get(substitute.id)))
        rows.push(change(substitute.name + ' · Üyelikler', memberships(people.get(substitute.id)), memberships(substitute)));
      if (memberships(p) !== memberships(next))
        rows.push(change('Birimler · ilk birim ana birimdir', memberships(p), memberships(next)));
      if (p.managerId !== next.managerId) rows.push(change('Bağlı yönetici', name(p.managerId), name(next.managerId)));
      if (edit.mode === 'deputy')
        rows.push(
          change('Yönetici yardımcılığı', edit.withdraw ? target.name : 'Yok', edit.withdraw ? 'Kaldırıldı' : target.name),
        );
      const count = m.people.get(p.id)?.tasks?.length || 0;
      preview.innerHTML =
        rows.join('') +
        `<p>${affected.length ? affected.length + ' kişinin bağlı olduğu yönetici değişecek.' : 'Yönetici bağlantıları korunacak.'}
        ${count ? esc(p.name) + ' üzerindeki ' + count + ' açık görev aynı kişide kalacak.' : 'Çalışana atanmış açık proje görevi yok.'}</p>`;
      save.disabled = false;
    } catch (reason) {
      preview.textContent = reason.message;
    }
  }
  function persist(undo) {
    if (!allowed() || actor !== me().id) return fail('Demo hesabı değişti. Pencereyi yeniden açın.');
    if (!initial) return fail('Atamalar okunamadı. Sayfayı yenileyin.');
    const edits = [...initial.state.edits];
    const edit = undo ? edits.pop() : selection();
    if (!edit) return;
    if (!undo) {
      try {
        project(initial.result, edit);
      } catch (reason) {
        return fail(reason.message);
      }
      edits.push(edit);
    }
    try {
      if (
        stale ||
        initial.raw !== localStorage.getItem(key) ||
        initial.units !== localStorage.getItem(unitEdits) ||
        initial.roster !== roster()
      )
        return changed();
      localStorage.setItem(key, JSON.stringify({ version: initial.state.version + 1, edits }));
    } catch {
      return fail('İşlem kaydedilemedi. Tarayıcı depolamasını ve boş alanı kontrol edin.');
    }
    dialog.close();
    onSave?.(edit.personId, undo ? edit.fromId || edit.unitId : edit.unitId);
  }
  targets(unitId);
  supervisors();
  show();
  form.addEventListener('change', (event) => {
    if (['personId', 'mode'].includes(event.target.name)) targets(f.unitId.value || unitId);
    if (['personId', 'mode', 'unitId'].includes(event.target.name)) supervisors();
    show();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    persist(false);
  });
  form.querySelector('[data-undo]')?.addEventListener('click', () => persist(true));
  for (const close of form.querySelectorAll('[data-close]')) close.addEventListener('click', () => dialog.close());
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  window.addEventListener('storage', checkStorage);
  dialog.addEventListener(
    'close',
    () => {
      window.removeEventListener('storage', checkStorage);
      dialog.remove();
    },
    { once: true },
  );
  document.body.append(dialog);
  dialog.showModal();
}
