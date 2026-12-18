import { esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { orgTaskAction as erpAction, taskCorrectionQueue, taskCorrectionIntervene } from '../erp-bridge.js';
import './org-routing.css';
import './org-dispatch.css';
import { openTaskProof } from './task-proof.js';

export const statuses = {
  pending: 'Kabul bekliyor', accepted: 'İşlemde', declined: 'Reddedildi',
  submitted: 'Onay bekliyor', closed: 'Kapandı', cancelled: 'İptal', returned: 'Düzeltme istendi',
};
const actions = {
  create: 'Atandı', accept: 'Kabul et', decline: 'Reddet', submit: 'Sonucu teslim et',
  close: 'Onayla ve kapat', cancel: 'İptal et', return: 'Düzeltmeye gönder',
  reassign: 'Sorumluyu değiştir', extend_correction: 'Ek süre ver', reassign_correction: 'Yeniden ata',
  note: 'Not ekle',
};
const historyActions = {
  correction_extended: 'Ek süre verildi',
  correction_overdue: 'Düzeltme gecikmesi Koordinatöre iletildi',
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

export async function openOrgRouting(initialId, options = {}) {
  const demo = options.demo;
  const orgTaskAction = demo ? (await import('./org-demo-dispatch.js')).demoDispatch(demo.id, demo.name) : erpAction;
  if (document.querySelector('#org-routing')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'org-routing';
  dialog.setAttribute('translate','no');
  dialog.className = 'org-routing';
  dialog.setAttribute('aria-labelledby', 'org-routing-title');
  dialog.innerHTML = `
    <header><h2 id="org-routing-title">${options.branch ? 'Şube görevleri' : 'Birimler arası işler'}</h2>${button('Kapat', 'dismiss')}</header>
    ${demo ? '<div class="dispatch-training">Demo · Merkez ve şube adımlarını aynı oturumda deneyebilirsiniz.</div>' : ''}
    <p class="org-error"  role="alert" hidden></p>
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
  let lastBatch = [];
  let currentBatchId = null;
  const canDispatch = () => directory.some(source => source.targets.some(u => u.kind === 'branch'));
  const newDispatch = () => canDispatch() ? `<button type="button" class="btn btn-primary" data-org-action="dispatch">${ic('plus',15)}Şubelere görev ata</button>` : '';
  function batchLink(job) {
    return job.batch_id || lastBatch.some(t=>t.id === job.id)
      ? button('Teslimleri izle','batch',job.id) : '';
  }

  async function track(id) {
    // Old deployments do not return a batch id. Limit the fallback to the exact
    // job ids returned by this dialog's create_batch call. Never group by title.
    const fallback = lastBatch.some(t=>t.id === id && !t.batch_id);
    const jobs = fallback ? await Promise.all(lastBatch.map(t => orgTaskAction('read',{id:t.id}))) : await orgTaskAction('batch',{id});
    showBatch(jobs);
  }
  function showBatch(jobs) {
    if (!jobs.length) throw Error('Bu dağıtımda erişebildiğiniz iş yok.');
    lastBatch = jobs;
    currentBatchId = jobs[0].id;
    const total = jobs.length;
    const closed = jobs.filter(t=>t.status==='closed').length;
    const awaiting = jobs.filter(t=>t.status==='submitted').length;
    const problems = jobs.filter(t=>['returned','declined','cancelled'].includes(t.status)).length;
    const outstanding = total-closed-awaiting-problems;
    const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new Date());
    const branchOnly = jobs.every(t => t.target_kind === 'branch' || demo);
    body.innerHTML = `<div class="dispatch-toolbar">
       ${button('Tüm işler','refresh')}${button('Yenile','batch',currentBatchId)}${newDispatch()}</div>
       <div class="dispatch-title">
        <div class="dispatch-kicker">${ic('network',14)}${esc(jobs[0].source_name)} · ${total} ${branchOnly?'şube':'birim'}</div>
        <h3>${esc(jobs[0].title)}</h3>
        <p>${ic('calendar',14)} Son tarih ${date(jobs[0].due_on)} · ${esc(priorities[jobs[0].priority])}</p>
        <div class="dispatch-progress"><span>Onaylanıp kapanan</span><b>${closed} / ${total}</b></div>
        <progress max="${total}" value="${closed}" aria-label="Kapanan işler"></progress>
       </div>
       <div class="dispatch-counts">
        ${[[outstanding,'Teslim bekliyor'],[awaiting,'Onay bekliyor'],[closed,'Kapandı'],[problems,'Düzeltme / ret / iptal']].map(([n,label])=>`<div><b>${n}</b>${label}</div>`).join('')}
       </div>
       <section class="dispatch-rows" aria-label="Teslim takibi">
       ${jobs.map(t=>{
         const note = [...(t.events || [])].reverse().find(e=>e.note && ['submit','return','cancel','decline'].includes(e.action));
         const late = !['closed','declined','cancelled'].includes(t.status) && t.due_on < today;
         const hint = {pending:'Kabul et',accepted:'Sonucu teslim et',returned:'Düzelterek teslim et',submitted:'Teslimi incele'}[t.status];
         const actionable = (t.actions || []).some(a=>['accept','submit','close','return'].includes(a));
         return `<button type="button" data-org-action="detail" data-id="${esc(t.id)}" class="dispatch-row">
           <span class="dispatch-icon">${ic(branchOnly?'map-pin':'building-2',18)}</span>
           <span class="dispatch-copy"><strong>${esc(t.target_name || t.target_path)}</strong>
           <small>${esc(t.owner_name || 'Sorumlu bekleniyor')}${late?' · Termin geçti':''}</small>
           ${note?`<small class="dispatch-proof">${esc(historyActions[note.action])} · ${esc(note.note)}</small>`:''}</span>
           <span class="dispatch-state"><b class="ds-${esc(t.status)}">${esc(statuses[t.status])}</b>
           <small>${esc(actionable && hint || 'Ayrıntılar')}</small></span>${ic('chevron-right',15)}
           </button>`;
       }).join('')}</section>
       <div class="dispatch-tip">${ic('info',14)}Yalnızca erişebildiğiniz işler gösterilir. Bir hedefin teslimi veya onayı diğerlerini kapatmaz.</div>
       ${!jobs[0].batch_id ? '<div class="dispatch-tip">Sunucu bu dağıtıma grup kimliği vermedi. Birlikte izleme bu pencere açıkken kullanılabilir.</div>':''}`;
  }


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
      if (errorBox.hidden) dialog.scrollTop = 0;
      else errorBox.scrollIntoView({block:'nearest'});
    }
  }

  async function list(next = {}, announcement = '') {
    currentBatchId = null;
    const rows = await orgTaskAction('list', { direction, filter, search, ...next });
    cursor = rows.length === 30
      ? { before_at: rows.at(-1).updated_at, before_id: rows.at(-1).id }
      : {};
    body.innerHTML = `
      ${announcement ? `<p role="status">${esc(announcement)}</p>` : ''}
      ${options.branch ? `<div class="dispatch-toolbar"><strong>Birimler arası işler</strong>${newDispatch()}</div>` : ''}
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
        ${!options.branch && directory.some(u => u.targets.length) ? button('Yeni iş ata', 'new') : ''}
        ${!options.branch ? newDispatch() : ''}
      </form>
      ${options.branch && !canDispatch() ? '<p>Şu anda görev gönderebileceğiniz bir şube yok. Yetkili olduğunuz işler aşağıda listelenir.</p>' : ''}
      ${directory.length === 0 ? '<p>ERP hesabınıza henüz bir görev birimi tanımlanmadı.</p>' : ''}
      ${configAllowed ? button('Birimleri ve yetkileri yönet', 'settings') : ''}
      ${directory.some(unit => unit.permission === 'manage') ? button('Birim iş yükü', 'report') : ''}
      ${rows.length === 0 ? '<p>Bu görünümde görev yok.</p>' : ''}
      <ul class="org-list">${rows.map(row => `
        <li><button type="button" data-org-action="detail" data-id="${esc(row.id)}">
          <strong>${esc(row.title)}</strong>
          <span>${esc(row.source_name)} → ${esc(row.target_name)}</span>
          <span>${esc(statuses[row.status])} · ${esc(priorities[row.priority])} · ${date(row.due_on)}${row.overdue ? ' · Termin geçti' : ''}</span>
        </button>${batchLink(row)}</li>`).join('')}</ul>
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

  async function detail(job) {
    const escalations = demo ? [] : await taskCorrectionQueue(job.id);
    const events = [...job.events, ...escalations.map(item => ({
      action: 'correction_overdue', actor_name: 'TASK2 Ajanı', occurred_at: item.occurred_at,
      note: 'Düzeltme teslimi gecikti. Görev Koordinatör kuyruğuna alındı.',
    }))].sort((left, right) => Date.parse(left.occurred_at) - Date.parse(right.occurred_at));
    const intervention = job.status === 'returned' && escalations.length ? await taskCorrectionIntervene(job.id) : null;
    selected = { ...job, intervention };
    body.innerHTML = `
      <div class="dispatch-toolbar">${button('Listeye dön', 'refresh')}${batchLink(job)}</div>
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
        ${intervention ? button(actions.extend_correction, 'transition', 'extend_correction') : ''}
        ${intervention?.eligible_owners.length ? button(actions.reassign_correction, 'transition', 'reassign_correction') : ''}
        ${job.actions.map(action => button(actions[action], 'transition', action)).join('')}
        ${job.can_delegate ? button('Alt iş ata', 'delegate') : ''}
        ${demo ? '' : button('Kanıt dosyaları', 'proof')}
      </div>
      <ol class="org-history" aria-label="İşlem geçmişi">${events.map(event =>
        `<li>${esc(historyActions[event.action])} · ${esc(event.actor_name)} · ${date(event.occurred_at)}
          ${event.owner_name ? `<p>Sorumlu · ${esc(event.owner_name)}</p>` : ''}
          ${event.note ? `<p class="org-text">${esc(event.note)}</p>` : ''}</li>`).join('')}</ol>`;
  }

  function creation(parent, branches = false) {
    const candidates = branches ? directory.map(u=>({...u,targets:u.targets.filter(t=>t.kind==='branch')})) : directory;
    const sources = candidates.filter(unit => unit.targets.length && (!parent || parent.target_id === unit.id));
    body.innerHTML = `
      ${button('Geri', parent ? 'current' : currentBatchId ? 'batch' : 'refresh', currentBatchId || '')}
      <h3>${parent ? 'Alt iş ata' : branches ? 'Şubelere görev ata' : 'Birimler arası iş ata'}</h3>
      <form class="org-form ${branches?'dispatch-form':''}" data-kind="create">
        <label>Gönderen birim<select name="source_id" required>${unitOptions(sources)}</select></label>
        <fieldset class="org-targets"><legend>${branches?'Şubeler':'Alıcı birimler'}</legend>
        ${branches?`<div class="dispatch-toolbar"><button class="btn btn-secondary" type="button" data-select-all>Tümünü seç</button>
          <span role="status" data-selected></span></div>`:''}
        <div data-targets></div></fieldset>
        <label>Görev başlığı<input name="title" maxlength="160" required></label>
        <label>Beklenen sonuç ve açıklama<textarea name="description" rows="3" maxlength="5000"></textarea></label>
        <label class="term-field">Termin<input name="due_on" type="date" required ${parent ? `max="${esc(parent.due_on)}"` : ''}></label>
        <label class="priority-field">Öncelik<select name="priority">${Object.entries(priorities).map(([k,v]) =>
          `<option value="${k}" ${k === 'normal' ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
        <label class="org-check" ${demo?'hidden style="display:none"':''}><input name="restricted" type="checkbox" value="true" ${parent?.restricted ? 'checked disabled' : ''}>
          <span>Erişimi gönderen, sorumlu ve ilgili birim yöneticileriyle sınırla</span></label>
        ${parent ? `<input type="hidden" name="parent_id" value="${esc(parent.id)}">` : ''}
        ${branches ? '<div class="dispatch-tip">Her şube için ayrı kabul, teslim, düzeltme ve onay kaydı açılır.</div>' : ''}
        <button class="btn btn-primary" type="submit" ${sources.length ? '' : 'disabled'}>Görevi ata</button>
      </form>`;
    const form = body.querySelector('form');
    const controls = () => [...form.querySelectorAll('input[name=target]')];
    function updateCount() {
      if (!branches) return;
      const boxes = controls();
      const n = boxes.filter(b=>b.checked).length;
      form.querySelector('[data-selected]').textContent = `${n} / ${boxes.length} şube seçildi · En fazla 20`;
      form.querySelector('[data-select-all]').textContent = n===boxes.length || n===20 ? 'Seçimi temizle' : boxes.length>20?'İlk 20 şubeyi seç':'Tümünü seç';
      for(const box of boxes) box.disabled = !box.checked && n>=20;
      const submit = form.querySelector('button[type=submit]');
      submit.disabled = !n;
      submit.textContent = n ? `${n} şubeye ata` : 'Şube seçin';
    }
    if (branches) {
      form.querySelector('[data-select-all]').addEventListener('click',()=>{
        const boxes = controls();
        const select = boxes.some(b=>!b.checked) && boxes.filter(b=>b.checked).length!==20;
        boxes.forEach((b,i)=>{b.checked=select && i<20;});
        updateCount();
      });
      form.addEventListener('change', updateCount);
    }
    const updateTargets = () => {
      const units = sources.find(unit => unit.id === form.elements.source_id.value)?.targets ?? [];
      form.querySelector('[data-targets]').innerHTML = units.map(unit =>
        `<label><input type="checkbox" name="target" value="${esc(unit.id)}" data-request="${crypto.randomUUID()}">
          <span>${esc(unit.path)} · ${esc(unitKinds[unit.kind])}</span></label>`).join('');
      updateCount();
    };
    form.elements.source_id.addEventListener('change', updateTargets);
    updateTargets();
  }

  function transition(action) {
    const required = ['decline', 'submit', 'return', 'cancel', 'reassign', 'note', 'extend_correction', 'reassign_correction'].includes(action);
    const owners = action === 'reassign_correction' ? selected.intervention.eligible_owners : selected.eligible_owners;
    body.innerHTML = `
      ${button('Geri', 'current')}
      <h3>${esc(actions[action])}</h3>
      <p>${esc(selected.title)} · ${esc(selected.target_name)}</p>
      <form class="org-form" data-kind="${esc(action)}">
        ${action === 'extend_correction' ? '<label>Ek süre (saat)<input type="number" name="hours" min="1" max="168" value="24" required></label>' : ''}
        ${['accept', 'reassign', 'reassign_correction'].includes(action) ? `<label>Sorumlu<select name="owner_id" ${action !== 'accept' ? 'required' : ''}>
          <option value="">${action === 'accept' ? 'Kendim' : 'Sorumluyu seçin'}</option>
          ${owners.map(person => `<option value="${esc(person.id)}">${esc(person.name)}</option>`).join('')}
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
      if (orgAction === 'detail') await detail(await orgTaskAction('read', { id }));
      if (orgAction === 'new') creation();
      if (orgAction === 'dispatch') creation(null,true);
      if (orgAction === 'batch') await track(id);
      if (orgAction === 'delegate') creation(selected);
      if (orgAction === 'current') await detail(await orgTaskAction('read', { id: selected.id }));
      if (orgAction === 'transition') transition(id);
      if (orgAction === 'proof') await openTaskProof('unit', selected.id);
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
        if (options.branch || jobs.length>1) showBatch(jobs);
        else await detail(jobs[0]);
        return;
      }
      if (kind === 'extend_correction' || kind === 'reassign_correction') {
        await detail(await taskCorrectionIntervene(selected.id, kind === 'extend_correction' ? 'extend' : 'reassign',
          { ...payload, version: selected.version }));
        return;
      }
      await detail(await orgTaskAction(kind, { id: selected.id, version: selected.version, ...payload }));
    });
  });

  await run(async () => {
    await loadDirectory();
    if (initialId) await detail(await orgTaskAction('read', { id: initialId }));
    else if (options.branch && demo) {
      const jobs = await orgTaskAction('list',{direction:'outgoing',filter:'all',search:''});
      if (jobs.length) await track(jobs[0].id);
      else creation(null,true);
    } else await list();
  });
  if (!errorBox.hidden) body.innerHTML = button('Tekrar dene', 'refresh');
}
