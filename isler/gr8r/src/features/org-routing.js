import { esc } from '../core/utils.js';
import { orgTaskAction } from '../erp-bridge.js';
import './org-routing.css';

export const statuses = {
  pending: 'Kabul bekliyor', accepted: 'İşlemde', declined: 'Reddedildi',
  submitted: 'Onay bekliyor', closed: 'Kapandı', cancelled: 'İptal', returned: 'Düzeltme istendi',
};
const actions = {
  create: 'Atandı', accept: 'Kabul et', decline: 'Reddet', submit: 'Sonucu teslim et',
  close: 'Onayla ve kapat', cancel: 'İptal et', return: 'Düzeltmeye gönder',
  reassign: 'Sorumluyu değiştir',
  note: 'Not ekle',
};
const historyActions = {
  create: 'Atandı', accept: 'Kabul edildi', decline: 'Reddedildi', submit: 'Teslim edildi',
  close: 'Onaylandı ve kapandı', cancel: 'İptal edildi', return: 'Düzeltme istendi', reassign: 'Sorumlu değişti',
  note: 'Not eklendi',
  risk_escalated: 'Güvenlik riski önceliği yükseltildi',
};
const priorities = { low: 'Düşük', normal: 'Normal', high: 'Yüksek', urgent: 'Acil' };
const unitKinds = { headquarters: 'Genel merkez', dealer: 'Bayi', branch: 'Şube', department: 'Departman', team: 'Ekip' };
const date = value => value ? new Intl.DateTimeFormat('tr-TR', {
  dateStyle: 'medium', timeZone: 'Europe/Istanbul',
}).format(new Date(value)) : '';
const button = (label, action, id = '') => `<button type="button" class="btn btn-secondary" data-org-action="${action}" data-id="${esc(id)}">${label}</button>`;
const unitOptions = units => units.map(u => `<option value="${esc(u.id)}">${esc(u.path)} · ${esc(unitKinds[u.kind])}</option>`).join('');

export async function openOrgRouting(initialId) {
  if (document.querySelector('#org-routing')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'org-routing';
  dialog.className = 'org-routing';
  dialog.setAttribute('aria-labelledby', 'org-routing-title');
  dialog.innerHTML = `
    <header><h2 id="org-routing-title">Birimler arası işler</h2>${button('Kapat', 'dismiss')}</header>
    <p class="org-error" role="alert" hidden></p>
    <section class="org-body" aria-live="polite"><p>Görevler yükleniyor…</p></section>`;
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();

  const body = dialog.querySelector('.org-body');
  const errorBox = dialog.querySelector('.org-error');
  let directory = [];
  let configAllowed = false;
  let direction = 'all';
  let filter = 'all';
  let search = '';
  let cursor = {};
  let selected;
  let pending = false;

  async function run(operation) {
    if (pending) return;
    pending = true;
    errorBox.hidden = true;
    body.inert = true;
    body.setAttribute('aria-busy', 'true');
    try { await operation(); }
    catch (error) {
      errorBox.textContent = error.message || 'İşlem tamamlanamadı.';
      errorBox.hidden = false;
    } finally {
      pending = false;
      body.inert = false;
      body.removeAttribute('aria-busy');
    }
  }

  async function list(next = {}, announcement = '') {
    const rows = await orgTaskAction('list', { direction, filter, search, ...next });
    cursor = rows.length === 30
      ? { before_at: rows.at(-1).updated_at, before_id: rows.at(-1).id }
      : {};
    body.innerHTML = `
      ${announcement ? `<p role="status">${esc(announcement)}</p>` : ''}
      <form class="org-tools" data-kind="search">
        <label>Görev yönü
          <select name="direction">
            ${Object.entries({ all: 'Tümü', incoming: 'Gelen', outgoing: 'Giden' }).map(([k,v]) =>
              `<option value="${k}" ${k === direction ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </label>
        <label>Durum
          <select name="filter">
            ${Object.entries({ all: 'Tümü', mine: 'Sorumlu olduklarım', overdue: 'Geciken', ...statuses }).map(([k,v]) =>
              `<option value="${k}" ${k === filter ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </label>
        <label>Görev ara<input name="search" value="${esc(search)}" maxlength="160" type="search"></label>
        <button class="btn btn-secondary">Ara</button>
        ${button('Yenile', 'refresh')}
        ${directory.some(u => u.targets.length) ? button('Yeni iş ata', 'new') : ''}
      </form>
      ${directory.length === 0 ? '<p>ERP hesabınıza henüz bir görev birimi tanımlanmadı.</p>' : ''}
      ${configAllowed ? button('Birimleri ve yetkileri yönet', 'settings') : ''}
      ${directory.some(unit => unit.permission === 'manage') ? button('Birim iş yükü', 'report') : ''}
      ${rows.length === 0 ? '<p>Bu görünümde görev yok.</p>' : ''}
      <ul class="org-list">${rows.map(row => `
        <li><button type="button" data-org-action="detail" data-id="${esc(row.id)}">
          <strong>${esc(row.title)}</strong>
          <span>${esc(row.source_name)} → ${esc(row.target_name)}</span>
          <span>${esc(statuses[row.status])} · ${esc(priorities[row.priority])} · ${date(row.due_on)}${row.overdue ? ' · Termin geçti' : ''}</span>
        </button></li>`).join('')}</ul>
      ${next.before_at ? button('İlk sayfa', 'refresh') : ''}
      ${cursor.before_at ? button('Sonraki 30 görev', 'next') : ''}`;
  }

  async function loadDirectory() {
    const [catalog, configuration] = await Promise.all([orgTaskAction('directory'), orgTaskAction('read', {}, true)]);
    directory = catalog.sources;
    configAllowed = configuration.allowed === true;
  }

  async function report(unitId) {
    const units = directory.filter(unit => unit.permission === 'manage');
    const selectedUnit = unitId ?? units.find(unit => unit.kind === 'headquarters')?.id ?? units[0]?.id;
    const rows = await orgTaskAction('report', { unit_id: selectedUnit });
    body.innerHTML = `
      ${button('Listeye dön', 'refresh')}
      <h3>Birim iş yükü</h3>
      <label>Rapor kapsamı<select name="report_unit">${unitOptions(units)}</select></label>
      <ul class="org-report">${rows.map(row => `<li>
        <strong>${esc(row.path)}</strong>
        <span>${row.pending} kabul bekliyor · ${row.in_progress} işlemde · ${row.submitted} onay bekliyor</span>
        <span>${row.closed} kapandı · ${row.stopped} reddedildi veya iptal edildi · ${row.overdue} gecikti</span>
      </li>`).join('')}</ul>`;
    body.querySelector('[name="report_unit"]').value = selectedUnit;
  }

  function settings(configuration, operation) {
    const active = configuration.units.filter(unit => unit.active);
    const units = unitOptions(active);
    const ref = id => configuration.units.find(unit => unit.id === id)?.path;
    body.innerHTML = `
      ${button('Listeye dön', 'refresh')}
      <h3>Birimleri ve yetkileri yönet</h3>
      ${operation ? '<p role="status">Yapılandırma kaydedildi.</p>' : ''}
      <details ${!operation || operation === 'create_unit' ? 'open' : ''}><summary>Birim oluştur</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="create_unit">
          <label>Birim adı<input name="name" maxlength="120" required></label>
          <label>Birim türü<select name="kind">${Object.entries(unitKinds).map(([key,label]) =>
            `<option value="${key}">${label}</option>`).join('')}</select></label>
          <label>Üst birim<select name="unit_id"><option value="">Genel merkez için boş bırak</option>${units}</select></label>
          <button class="btn btn-primary">Birim oluştur</button>
        </form>
      </details>
      <details ${operation === 'rename_unit' ? 'open' : ''}><summary>Birim adını değiştir</summary>
        <form class="org-form" data-kind="config">
          <input type="hidden" name="operation" value="rename_unit">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${unitOptions(configuration.units)}</select></label>
          <label>Yeni ad<input name="name" maxlength="120" required></label>
          <button class="btn btn-primary">Adı kaydet</button>
        </form>
      </details>
      <details ${operation?.endsWith('_member') ? 'open' : ''}><summary>ERP hesabına birim yetkisi ver veya kaldır</summary>
        <form class="org-form" data-kind="config">
          <label>Birim<select name="unit_id" required><option value="">Seçin</option>${unitOptions(configuration.units)}</select></label>
          <label>ERP e-posta adresi<input type="email" name="email" required></label>
          <label>Yetki<select name="permission">
            <option value="view">İzleyici</option><option value="dispatch">Atama ve yürütme</option><option value="manage">Birim yöneticisi</option>
          </select></label>
          <div class="org-tools">
            <button class="btn btn-primary" name="operation" value="grant_member">Yetkiyi kaydet</button>
            <button class="btn btn-secondary" name="operation" value="revoke_member">Yetkiyi kaldır</button>
          </div>
        </form>
        <ul aria-label="Mevcut üyelikler">${configuration.members.map(member =>
          `<li>${esc(ref(member.unit_id))} · ${esc(member.name)} · ${esc(({ view: 'İzleyici', dispatch: 'Atama ve yürütme', manage: 'Birim yöneticisi' })[member.permission])}${member.active ? '' : ' · Hesap pasif'}</li>`).join('')}</ul>
      </details>
      <details ${operation?.endsWith('_route') ? 'open' : ''}><summary>Yönlü atama izni tanımla</summary>
        <form class="org-form" data-kind="config">
          <label>Gönderen birim<select name="unit_id" required><option value="">Seçin</option>${units}</select></label>
          <label>Alıcı birim<select name="target_id" required><option value="">Seçin</option>${units}</select></label>
          <div class="org-tools">
            <button class="btn btn-primary" name="operation" value="grant_route">Atama izni ver</button>
            <button class="btn btn-secondary" name="operation" value="revoke_route">Atama iznini kaldır</button>
          </div>
        </form>
        <ul aria-label="Ek atama izinleri">${configuration.routes.map(route =>
          `<li>${esc(ref(route.source_id))} → ${esc(ref(route.target_id))}</li>`).join('')}</ul>
      </details>`;
  }

  function detail(job) {
    selected = job;
    body.innerHTML = `
      ${button('Listeye dön', 'refresh')}
      <h3>${esc(job.title)}</h3>
      <p>${esc(job.source_path)} → ${esc(job.target_path)}</p>
      <p>${esc(statuses[job.status])} · ${esc(priorities[job.priority])} · Termin ${date(job.due_on)}</p>
      ${job.restricted ? '<p>Kısıtlı erişim</p>' : ''}
      ${job.owner_name ? `<p>Sorumlu · ${esc(job.owner_name)}</p>` : ''}
      <p class="org-text">${esc(job.description)}</p>
      ${job.child_counts.total ? `<p>Alt işler · ${job.child_counts.open} açık / ${job.child_counts.total} toplam</p>` : ''}
      ${job.children.length ? `<ul class="org-list" aria-label="Erişebildiğiniz alt işler">${job.children.map(child =>
        `<li>${button(esc(child.title) + ' · ' + esc(statuses[child.status]), 'detail', child.id)}</li>`).join('')}</ul>` : ''}
      <div class="org-tools">
        ${job.actions.map(action => button(actions[action], 'transition', action)).join('')}
        ${job.can_delegate ? button('Alt iş ata', 'delegate') : ''}
      </div>
      <ol class="org-history" aria-label="İşlem geçmişi">${job.events.map(event =>
        `<li>${esc(historyActions[event.action])} · ${esc(event.actor_name)} · ${date(event.occurred_at)}
          ${event.owner_name ? `<p>Sorumlu · ${esc(event.owner_name)}</p>` : ''}
          ${event.note ? `<p class="org-text">${esc(event.note)}</p>` : ''}</li>`).join('')}</ol>`;
  }

  function creation(parent) {
    const sources = directory.filter(unit => unit.targets.length && (!parent || parent.target_id === unit.id));
    body.innerHTML = `
      ${button('Geri', parent ? 'current' : 'refresh')}
      <h3>${parent ? 'Alt iş ata' : 'Birimler arası iş ata'}</h3>
      <form class="org-form" data-kind="create">
        <label>Gönderen birim<select name="source_id" required>${unitOptions(sources)}</select></label>
        <fieldset class="org-targets"><legend>Alıcı birimler</legend><div data-targets></div></fieldset>
        <label>Görev başlığı<input name="title" maxlength="160" required></label>
        <label>Beklenen sonuç ve açıklama<textarea name="description" rows="3" maxlength="5000"></textarea></label>
        <label>Termin<input name="due_on" type="date" required ${parent ? `max="${esc(parent.due_on)}"` : ''}></label>
        <label>Öncelik<select name="priority">${Object.entries(priorities).map(([k,v]) =>
          `<option value="${k}" ${k === 'normal' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="org-check"><input name="restricted" type="checkbox" value="true" ${parent?.restricted ? 'checked disabled' : ''}>
          <span>Erişimi gönderen, sorumlu ve ilgili birim yöneticileriyle sınırla</span></label>
        ${parent ? `<input type="hidden" name="parent_id" value="${esc(parent.id)}">` : ''}
        <button class="btn btn-primary" ${sources.length ? '' : 'disabled'}>Görevi ata</button>
      </form>`;
    const form = body.querySelector('form');
    const updateTargets = () => {
      const units = sources.find(unit => unit.id === form.elements.source_id.value)?.targets ?? [];
      form.querySelector('[data-targets]').innerHTML = units.map(unit =>
        `<label><input type="checkbox" name="target" value="${esc(unit.id)}" data-request="${crypto.randomUUID()}">
          <span>${esc(unit.path)} · ${esc(unitKinds[unit.kind])}</span></label>`).join('');
    };
    form.elements.source_id.addEventListener('change', updateTargets);
    updateTargets();
  }

  function transition(action) {
    const required = ['decline', 'submit', 'return', 'cancel', 'reassign', 'note'].includes(action);
    body.innerHTML = `
      ${button('Geri', 'current')}
      <h3>${esc(actions[action])}</h3>
      <p>${esc(selected.title)}</p>
      <form class="org-form" data-kind="${esc(action)}">
        ${['accept', 'reassign'].includes(action) ? `<label>Sorumlu<select name="owner_id" ${action === 'reassign' ? 'required' : ''}>
          <option value="">${action === 'accept' ? 'Kendim' : 'Sorumluyu seçin'}</option>
          ${selected.eligible_owners.map(person => `<option value="${esc(person.id)}">${esc(person.name)}</option>`).join('')}
        </select></label>` : ''}
        <label>${action === 'submit' ? 'Sonuç ve kanıt açıklaması' : 'İşlem açıklaması'}
          <textarea name="note" rows="4" maxlength="5000" ${required ? 'required' : ''}></textarea>
        </label>
        <button class="btn btn-primary">İşlemi kaydet</button>
      </form>`;
  }

  dialog.addEventListener('click', event => {
    const control = event.target.closest('[data-org-action]');
    if (!control) return;
    const { orgAction, id } = control.dataset;
    if (orgAction === 'dismiss') { dialog.close(); return; }
    void run(async () => {
      if (orgAction === 'refresh') {
        await loadDirectory();
        await list();
      }
      if (orgAction === 'settings') settings(await orgTaskAction('read', {}, true));
      if (orgAction === 'report') await report();
      if (orgAction === 'next') await list(cursor);
      if (orgAction === 'detail') detail(await orgTaskAction('read', { id }));
      if (orgAction === 'new') creation();
      if (orgAction === 'delegate') creation(selected);
      if (orgAction === 'current') detail(await orgTaskAction('read', { id: selected.id }));
      if (orgAction === 'transition') transition(id);
    });
  });
  dialog.addEventListener('change', event => {
    if (event.target.name === 'report_unit') {
      void run(() => report(event.target.value));
      return;
    }
    if (event.target.name === 'direction') direction = event.target.value;
    else if (event.target.name === 'filter') filter = event.target.value;
    else return;
    void run(() => list());
  });
  dialog.addEventListener('submit', event => {
    event.preventDefault();
    const { kind } = event.target.dataset;
    const payload = Object.fromEntries(new FormData(event.target, event.submitter));
    if (payload.owner_id === '') delete payload.owner_id;
    void run(async () => {
      if (kind === 'search') {
        search = payload.search.trim();
        await list();
        return;
      }
      if (kind === 'config') {
        const { operation, ...data } = payload;
        if (data.unit_id === '') delete data.unit_id;
        settings(await orgTaskAction(operation, data, true), operation);
        return;
      }
      if (kind === 'create') {
        const targets = [...event.target.querySelectorAll('input[name="target"]:checked')].map(input =>
          ({ id: input.dataset.request, target_id: input.value }));
        if (targets.length < 1 || targets.length > 20) throw Error('Bir defada 1–20 farklı birim seçin.');
        delete payload.target;
        const jobs = await orgTaskAction('create_batch', { ...payload, targets });
        if (jobs.length === 1) detail(jobs[0]);
        else {
          direction = 'outgoing';
          filter = 'all';
          search = '';
          await list({}, `${jobs.length} birime görev atandı.`);
        }
        return;
      }
      detail(await orgTaskAction(kind, { id: selected.id, version: selected.version, ...payload }));
    });
  });

  await run(async () => {
    await loadDirectory();
    if (initialId) detail(await orgTaskAction('read', { id: initialId }));
    else await list();
  });
  if (!errorBox.hidden) body.innerHTML = button('Tekrar dene', 'refresh');
}
