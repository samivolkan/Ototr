import { canManageDemo, me } from '../core/store.js';
import { isHostedDemo } from '../data/member-demo.js';
import { esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { orgKey } from './org-model.js';
import './org-edits.css';

const storageKey = 'ototr.isler.org-edits.v1';
const canEdit = () => isHostedDemo && canManageDemo() && me()?.status === 'active';
const unitIds = (units) => new Map(units.map((u) => [u.id, u]));
let originals = new Map();
let edits = new Map();
let renderedRevision;

function readEdits(raw) {
  const rows = raw === null ? [] : JSON.parse(raw);
  if (
    !Array.isArray(rows) ||
    rows.some(
      (r) =>
        !r ||
        typeof r.id !== 'string' ||
        typeof r.name !== 'string' ||
        !r.name.trim() ||
        typeof r.description !== 'string' ||
        (r.parentId !== null && typeof r.parentId !== 'string') ||
        (r.leadId !== null && typeof r.leadId !== 'string'),
    )
  )
    throw Error('Geçersiz kayıt.');
  return unitIds(rows);
}

function validParent(units, id, parentId) {
  const seen = new Set([id]);
  while (parentId && parentId !== '__org__') {
    if (seen.has(parentId) || !units.has(parentId)) return false;
    seen.add(parentId);
    parentId = units.get(parentId).parentId;
  }
  return true;
}

// Only the displayed projection changes. Teams, project memberships and ERP roles stay untouched.
export function applyOrgEdits(snapshot) {
  if (!isHostedDemo || snapshot.source !== 'demo') return snapshot;
  originals = unitIds(snapshot.units);
  edits = new Map();
  const units = new Map(originals);
  try {
    const raw = localStorage.getItem(storageKey);
    const saved = readEdits(raw);
    for (const item of saved.values()) {
      const original = originals.get(item.id);
      if (!original && !item.id.startsWith('demo-dept-')) continue;
      const leadId = snapshot.people.some((p) => p.id === item.leadId) ? item.leadId : null;
      edits.set(item.id, { ...item, leadId });
      units.set(item.id, {
        ...(original || { id: item.id, kind: 'department' }),
        name: item.name,
        parentId: item.parentId,
        managerId: leadId,
        description: item.description,
      });
    }
    for (const u of units.values()) {
      if (!validParent(units, u.id, u.parentId)) throw Error('Geçersiz birim ağacı.');
    }
    renderedRevision = raw;
  } catch {
    // Keep unreadable or inconsistent data intact, including on the next save.
    edits.clear();
    renderedRevision = undefined;
    return snapshot;
  }
  if (!edits.size) return snapshot;
  const people = snapshot.people.map((person) => {
    const additions = [...edits.values()].filter(
      (u) => u.leadId === person.id && !person.units.some((link) => link.id === u.id),
    );
    return additions.length ? { ...person, units: [...person.units, ...additions.map((u) => ({ id: u.id }))] } : person;
  });
  return { ...snapshot, units: [...units.values()], people };
}

export function openOrgEdit(model, { id, parentId } = {}, onSave) {
  if (!canEdit() || document.getElementById('org-edit')) return;
  const unit = id ? model.nodes.get(id) : null;
  if (id && (!unit || ['root', 'other'].includes(unit.kind))) return;
  const user = me().id;
  const initialRevision = renderedRevision;
  const original = originals.get(id);
  const root = unit && unit.id === model.root.id;
  const savedId = id || 'demo-dept-' + crypto.randomUUID();
  const selectedParent = unit?.parentId || parentId || model.root.id;
  const parents = model.order.filter((p) => !['other', 'root'].includes(p.kind) && validParent(model.nodes, savedId, p.id));
  const people = [...model.people.values()].sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  const option = (item, selected) =>
    `<option value="${esc(item.id)}" ${selected === item.id ? 'selected' : ''}>${esc(item.name)}</option>`;
  const dialog = document.createElement('dialog');
  dialog.id = 'org-edit';
  dialog.setAttribute('aria-labelledby', 'org-edit-title');
  dialog.innerHTML = `<form>
    <header><span class="oe-icon">${ic('network', 22)}</span>
      <div><small>Organizasyon şeması</small><h2 id="org-edit-title">${unit ? 'Birimi düzenle' : 'Departman ekle'}</h2></div>
      <button type="button" class="oe-x" aria-label="Kapat" data-close>${ic('x', 19)}</button>
    </header>
    <section>
      <label><span>${unit ? 'Birim adı' : 'Departman adı'}</span>
        <input name="name" maxlength="120" required autofocus autocomplete="off" placeholder="Örn. Müşteri Deneyimi" value="${esc(unit?.name || '')}">
      </label>
      <label><span>Üst birim</span>
        <select name="parentId" ${root ? 'disabled' : 'required'}>
          ${root ? '<option>Organizasyonun en üst birimi</option>' : parents.map((p) => option(p, selectedParent)).join('')}
        </select>
      </label>
      <label><span>Birim yöneticisi</span>
        <select name="leadId" ${unit ? 'disabled' : ''}><option value="">Yönetici seçilmedi</option>${people.map((p) => option(p, unit?.managerId)).join('')}</select>
        ${unit ? '<small>Yönetici değişikliği için birim kartında Personeli yönet seçeneğini kullanın.</small>' : ''}
      </label>
      <label><span>Açıklama <small>İsteğe bağlı</small></span>
        <textarea name="description" rows="3" maxlength="1000" placeholder="Birimin sorumluluklarını kısaca yazın.">${esc(unit?.description || '')}</textarea>
      </label>
      <aside>${ic('info', 16)}<span>Değişiklikler bu tarayıcıdaki örnek şemaya kaydedilir. Yönetici seçimi hesap yetkilerini ve ekip üyeliklerini değiştirmez.</span></aside>
      <p role="alert" hidden></p>
    </section>
    <footer>
      ${original && edits.has(id) ? `<button type="button" class="oe-reset" data-reset>${ic('rotate-ccw', 15)}İlk hâline döndür</button>` : ''}
      <button type="button" data-close>Vazgeç</button>
      <button type="submit" class="oe-save">${unit ? 'Kaydet' : 'Departman ekle'}</button>
    </footer>
  </form>`;
  const form = dialog.querySelector('form');
  const error = dialog.querySelector('[role=alert]');
  const fail = (message, field) => {
    error.textContent = message;
    error.hidden = false;
    field?.focus();
  };
  function persist(reset) {
    if (!canEdit() || me().id !== user) return fail('Demo hesabı değişti. Formu yeniden açın.');
    let latest;
    try {
      const raw = localStorage.getItem(storageKey);
      if (initialRevision === undefined) return fail('Kaydedilmiş şema okunamadı. Tarayıcı depolamasını kontrol edin.');
      if (raw !== initialRevision) return fail('Şema başka bir pencerede değişti. Sayfayı yenileyip tekrar deneyin.');
      latest = readEdits(raw);
    } catch {
      return fail('Şema okunamadı. Tarayıcı depolamasını kontrol edin.');
    }
    const fields = form.elements;
    const name = reset ? original.name : fields.namedItem('name').value.trim();
    const parent = reset ? original.parentId : root ? null : fields.parentId.value;
    const leadId = reset
      ? original.managerId
      : unit
        ? (latest.get(id) || { leadId: original?.managerId || null }).leadId
        : fields.leadId.value || null;
    if (!name) return fail('Bir ad yazın.', fields.namedItem('name'));
    if (!reset && !root && !parents.some((p) => p.id === parent)) return fail('Bir üst birim seçin.', fields.parentId);
    if (!validParent(model.nodes, savedId, parent)) return fail('Bir birimi kendi altına taşıyamazsınız.', fields.parentId);
    if (model.visible.some((p) => p.id !== savedId && p.parentId === parent && orgKey(p.name) === orgKey(name))) {
      return fail('Bu üst birimde aynı ad kullanılıyor. Başka bir ad seçin.', fields.namedItem('name'));
    }
    if (!reset && leadId && !model.people.has(leadId)) return fail('Geçerli bir yönetici seçin.', fields.leadId);
    if (reset) latest.delete(id);
    else latest.set(savedId, { id: savedId, name, parentId: parent, leadId, description: fields.description.value.trim() });
    try {
      const raw = JSON.stringify([...latest.values()]);
      localStorage.setItem(storageKey, raw);
      edits = latest;
      renderedRevision = raw;
    } catch {
      return fail('Şema kaydedilemedi. Tarayıcı depolamasını ve boş alanı kontrol edin.');
    }
    dialog.close();
    onSave(savedId);
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    persist(false);
  });
  dialog.querySelector('[data-reset]')?.addEventListener('click', () => persist(true));
  dialog.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => dialog.close()));
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.append(dialog);
  dialog.showModal();
}

// Reparenting is an explicit local demo edit. Compare the whole stored revision
// before undo so an edit in another tab can never be silently discarded.
export function changeOrgParent(model, id, parentId) {
  const item = model.nodes.get(id),
    parent = model.nodes.get(parentId);
  if (
    !canEdit() ||
    !item ||
    item === model.root ||
    !parent ||
    ['other', 'root'].includes(parent.kind) ||
    item.parentId === parentId ||
    !validParent(model.nodes, id, parentId)
  )
    throw Error('Bu birim, seçili hedefe taşınamaz.');
  if (parent.children.some((key) => orgKey(model.nodes.get(key).name) === orgKey(item.name)))
    throw Error('Bu hedefte aynı adlı birim var.');
  const before = localStorage.getItem(storageKey);
  if (renderedRevision === undefined || before !== renderedRevision)
    throw Error('Şema başka bir sekmede değişti. Yenileyip tekrar deneyin.');
  const updates = readEdits(before);
  const src = originals.get(id);
  const previous = updates.get(id) || {
    id,
    name: item.name,
    leadId: src?.managerId || null,
    description: item.description || '',
  };
  updates.set(id, { ...previous, parentId });
  const after = JSON.stringify([...updates.values()]);
  localStorage.setItem(storageKey, after);
  return { before, after };
}
export function replayOrgParent(entry, reverse) {
  if (!canEdit()) throw Error('İşlem yetkisi bulunamadı.');
  const expected = reverse ? entry.after : entry.before,
    value = reverse ? entry.before : entry.after;
  if (localStorage.getItem(storageKey) !== expected) throw Error('Birimler değiştiği için taşıma geri alınamadı.');
  if (value === null) localStorage.removeItem(storageKey);
  else localStorage.setItem(storageKey, value);
}
