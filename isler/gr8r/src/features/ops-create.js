import { esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import './ops-create.css';

const presets = {
  cash: {
    label: 'Kasa mutabakatı',
    icon: 'wallet',
    title: 'Gün sonu kasa mutabakatını tamamla',
    description: 'İşlem toplamlarını karşılaştır. Fark varsa tutarı, nedenini ve izlenecek adımı sonuç notuna ekle.',
    priority: 'high',
    require_evidence: true,
    checklist: [
      'Kasa sayımını yap ve nakit toplamını kaydet.',
      'POS gün sonunu ERP kart tahsilatlarıyla karşılaştır.',
      'İade ve iptalleri kontrol et, farkları açıkla.',
      'Kişisel verileri kapatarak mutabakat özetini ekle.',
    ],
  },
  equipment: {
    label: 'Ekipman bakımı',
    icon: 'wrench',
    title: 'Ekspertiz ekipmanlarının bakım kayıtlarını doğrula',
    description: 'İstasyon bazında bakım ve kalibrasyon tarihlerini kontrol et. Eksik kayıtları şube müdürüne bildir.',
    priority: 'normal',
    require_evidence: true,
    checklist: [
      'Cihaz kodlarını şube envanteriyle karşılaştır.',
      'Son bakım ve kalibrasyon belgelerini doğrula.',
      'Süresi yaklaşan cihazlar için servis tarihi planla.',
      'Kontrol formunu ve servis referanslarını ekle.',
    ],
  },
  customer: {
    label: 'Müşteri geri dönüşü',
    icon: 'phone',
    title: 'Açık müşteri taleplerini takip et',
    description: 'Bekleyen talepleri öncelik sırasıyla incele. Müşteri bilgilerini yalnızca ilgili ERP kaydında tut.',
    priority: 'high',
    require_evidence: false,
    checklist: [
      'Açık talepleri ve son görüşme notlarını incele.',
      'İzinli kanaldan geri dönüş yap, sonucu ERP’ye kaydet.',
      'Ulaşılamayan müşteriler için yeni takip tarihi belirle.',
      'Açık kalan talepleri ve sorumlu ekibi özetle.',
    ],
  },
};
const dateInTurkey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' });
const day = (offset = 0) => dateInTurkey.format(Date.now() + offset * 86400000);
const quickDates = [
  [0, 'Bugün'],
  [1, 'Yarın'],
  [3, '3 gün sonra'],
  [7, '1 hafta sonra'],
];

function branchRow(branch, selected) {
  const people = branch.people || [];
  const lead = people.find((person) => person.id === branch.leadId);
  return `<div class="oc-branch">
    <label><input type="checkbox" name="target_id" value="${esc(branch.id)}" ${selected && people.length ? 'checked' : ''} ${people.length ? '' : 'disabled'}>
      <span>${esc(branch.name)}</span></label>
    <select name="owner_id" aria-label="${esc(branch.name)} sorumlusu" disabled>
      <option value="">${people.length ? 'Sorumlu seçin' : 'Uygun kişi yok'}</option>
      ${people.map((p) => `<option value="${esc(p.id)}" ${p === lead ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
    </select>
  </div>`;
}

function itemRow(text, i, count) {
  return `<li><span>${i + 1}</span>
    <input type="text" name="checklist" maxlength="500" aria-label="${i + 1}. kontrol maddesi" value="${esc(text)}" placeholder="Kontrol maddesi yazın">
    ${[
      ['up', 'Yukarı taşı', 'arrow-up', !i],
      ['down', 'Aşağı taşı', 'arrow-down', i === count - 1],
      ['delete', 'Sil', 'trash-2', false],
    ]
      .map(
        ([action, label, icon, disabled]) =>
          `<button type="button" class="oc-icon" data-action="${action}" title="${label}" aria-label="${i + 1}. madde · ${label}" ${disabled ? 'disabled' : ''}>${ic(icon, 14)}</button>`,
      )
      .join('')}
  </li>`;
}

export function openOpsCreate({ branches, sourceId, call, onCreated, preselect, template }) {
  const current = document.getElementById('ops-create');
  if (current?.open) return current;
  current?.remove();
  const dialog = document.createElement('dialog');
  dialog.id = 'ops-create';
  dialog.lang = 'tr';
  dialog.translate = false;
  dialog.setAttribute('aria-labelledby', 'oc-title');
  dialog.innerHTML = `<form novalidate>
    <header>
      <div class="oc-symbol">${ic('clipboard-list', 22)}</div>
      <div><h2 id="oc-title">${template ? 'Görevi yeniden ata' : 'Şubelere görev ata'}</h2>
        <p>Genel Merkez <span>·</span> Örnek çalışma alanı</p></div>
      <button type="button" data-action="close" class="oc-icon" aria-label="Kapat">${ic('x', 20)}</button>
    </header>
    <div class="oc-main">
      <section aria-label="Görev bilgileri">
        <div class="oc-heading">Görev şablonları</div>
        <div class="oc-options">${Object.entries(presets)
          .map(
            ([id, p]) =>
              `<button type="button" data-preset="${id}" aria-pressed="false">${ic(p.icon, 15)}${p.label}</button>`,
          )
          .join('')}</div>
        <div class="oc-replace" hidden>
          <p>Başlık, açıklama, öncelik ve kontrol adımlarını şablondan alalım mı?</p>
          <button type="button" data-action="keep">Vazgeç</button>
          <button type="button" data-action="replace">Şablonu uygula</button>
        </div>
        <label class="oc-field">Görev başlığı<input type="text" name="title" maxlength="160" required autofocus placeholder="Örn. Gün sonu kasa kontrolü"></label>
        <label class="oc-field">Açıklama<textarea name="description" rows="3" maxlength="5000" placeholder="Beklenen sonucu ve teslim koşullarını yazın."></textarea></label>
        <div class="oc-section-title"><h3>Kontrol listesi <span data-count></span></h3>
          <button type="button" data-action="add">${ic('plus', 15)} Madde ekle</button>
        </div>
        <ol></ol>
        <label class="oc-evidence"><input type="checkbox" name="require_evidence"><span>Teslimde kanıt iste<small>Şube, sonuçla birlikte bir kanıt referansı ekler.</small></span></label>
      </section>
      <section aria-label="Atama ve planlama">
        <div class="oc-plan">
          <label class="oc-field">Son tarih<input type="date" name="due_on" min="${day()}" required></label>
          <label class="oc-field">Öncelik<select name="priority">
            <option value="low">Düşük</option><option value="normal" selected>Normal</option><option value="high">Yüksek</option><option value="urgent">Acil</option>
          </select></label>
        </div>
        <div class="oc-options oc-dates">${quickDates.map(([offset, label]) => `<button type="button" data-days="${offset}" aria-pressed="false">${label}</button>`).join('')}</div>
        <div class="oc-section-title"><h3>Şubeler ve sorumlular</h3><span data-selected></span></div>
        <div class="oc-links"><button type="button" data-action="all">Tümünü seç</button><button type="button" data-action="clear">Seçimi kaldır</button></div>
        <div class="oc-branches">${branches.map((b) => branchRow(b, b.id === preselect || (!preselect && branches.length === 1))).join('') || '<p>Görev atanabilecek şube bulunamadı.</p>'}</div>
        <div class="oc-note">${ic('info', 15)}<span>Her şube için ayrı bir görev açılır. Kabul ve teslim süreçleri bağımsız ilerler.</span></div>
      </section>
    </div>
    <div class="oc-error" role="alert" tabindex="-1" hidden></div>
    <footer>
      <output aria-live="polite"></output>
      <button type="button" class="oc-cancel" data-action="close">Vazgeç</button>
      <button type="submit">${ic('send', 16)}<span></span></button>
    </footer>
  </form>`;
  const find = (selector) => dialog.querySelector(selector);
  const all = (selector) => [...dialog.querySelectorAll(selector)];
  const form = find('form');
  const field = (name) => form.elements.namedItem(name);
  const branchInputs = all('[name="target_id"]');
  const owners = all('[name="owner_id"]');
  const selected = () => branchInputs.filter((input) => input.checked);
  const items = () => all('[name="checklist"]');
  const values = () => items().map((input) => input.value);
  const title = field('title'),
    due = field('due_on'),
    error = find('.oc-error');
  const add = find('[data-action="add"]');
  const submit = find('[type="submit"]');
  const replace = find('.oc-replace');
  let busy = false,
    changed = false,
    pendingPreset,
    previous;
  const renderItems = (texts, focusIndex) => {
    find('ol').innerHTML = texts.map((text, i) => itemRow(text, i, texts.length)).join('');
    find('[data-count]').textContent = texts.length;
    add.disabled = texts.length >= 100;
    if (focusIndex != null) (items()[focusIndex] || add).focus();
  };
  const refresh = () => {
    const count = selected().length;
    owners.forEach((owner, i) => {
      owner.disabled = !branchInputs[i].checked;
    });
    find('[data-selected]').textContent = `${count} / ${branches.length}`;
    find('[data-action="all"]').disabled = branchInputs.every((i) => i.disabled || i.checked);
    find('[data-action="clear"]').disabled = !count;
    all('[data-days]').forEach((btn) => btn.setAttribute('aria-pressed', String(due.value === day(+btn.dataset.days))));
    const checks = values().filter((v) => v.trim()).length;
    find('output').textContent = `${count} şube · ${count} görev${checks ? ' · ' + count * checks + ' kontrol adımı' : ''}`;
    submit.disabled = busy || !count;
    submit.querySelector('span').textContent = busy ? 'Atanıyor…' : count ? `${count} görev ata` : 'Görev ata';
  };
  function applyTemplate(model, key) {
    title.value = model?.title || '';
    field('description').value = model?.description || '';
    field('priority').value = model?.priority || 'normal';
    field('require_evidence').checked = Boolean(model?.require_evidence);
    const texts = (model?.checklist || []).map((item) => (typeof item === 'string' ? item : item.text));
    renderItems(texts.length ? texts : ['']);
    all('[data-preset]').forEach((btn) => btn.setAttribute('aria-pressed', String(key === btn.dataset.preset)));
    changed = Boolean(template && !key);
    replace.hidden = true;
    refresh();
  }
  function showError(message, input = error) {
    error.hidden = false;
    error.textContent = message;
    if (input !== error) input.setAttribute('aria-invalid', 'true');
    input.focus();
  }
  function clearError() {
    error.hidden = true;
    all('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
  }

  dialog.addEventListener('cancel', (e) => {
    if (busy) e.preventDefault();
  });
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter' && e.target.name === 'checklist') {
      e.preventDefault();
      const next = items()[items().indexOf(e.target) + 1];
      if (next) next.focus();
      else if (e.target.value.trim()) add.click();
    }
  });
  dialog.addEventListener('input', (e) => {
    clearError();
    if (['title', 'description', 'checklist', 'priority', 'require_evidence'].includes(e.target.name)) changed = true;
    refresh();
  });
  dialog.addEventListener('click', (e) => {
    e.stopPropagation();
    const button = e.target.closest('button');
    if (!button || button.disabled || busy) return;
    clearError();
    const { action, days, preset } = button.dataset;
    if (action === 'close') return dialog.close();
    if (preset) {
      pendingPreset = preset;
      if (changed) {
        replace.hidden = false;
        find('[data-action="replace"]').focus();
        return;
      }
      applyTemplate(presets[preset], preset);
    }
    if (action === 'replace') applyTemplate(presets[pendingPreset], pendingPreset);
    if (action === 'keep') replace.hidden = true;
    if (days !== undefined) due.value = day(Number(days));
    if (action === 'all' || action === 'clear') {
      branchInputs.forEach((el) => {
        el.checked = action === 'all' && !el.disabled;
      });
    }
    if (['up', 'down', 'add', 'delete'].includes(action)) {
      const texts = values();
      const index = all('ol li').indexOf(button.closest('li'));
      if (action === 'add') {
        if (texts.at(-1)?.trim() === '') items().at(-1).focus();
        else renderItems([...texts, ''], texts.length);
      } else if (action === 'delete') {
        texts.splice(index, 1);
        renderItems(texts, Math.min(index, texts.length - 1));
      } else {
        const to = index + (action === 'up' ? -1 : 1);
        [texts[index], texts[to]] = [texts[to], texts[index]];
        renderItems(texts, to);
      }
      changed = true;
    }
    refresh();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (busy) return;
    clearError();
    due.min = day();
    if (!title.value.trim()) return showError('Görev başlığını yazın.', title);
    if (!due.value || !due.validity.valid)
      return showError('İstanbul saatine göre bugünü veya sonraki bir günü seçin.', due);
    if (!selected().length) return showError('En az bir şube seçin.');
    const targets = [];
    for (const input of selected()) {
      const i = branchInputs.indexOf(input);
      const branch = branches[i];
      const owner = branch.people.find((p) => p.id === owners[i].value);
      if (!owner) return showError(`${branch.name} için sorumlu seçin.`, owners[i]);
      targets.push({ target_id: branch.id, owner_id: owner.id, owner_name: owner.name });
    }
    const payload = {
      source_id: sourceId,
      title: title.value.trim(),
      description: field('description').value.trim(),
      priority: field('priority').value,
      due_on: due.value,
      targets,
      checklist: values()
        .map((s) => s.trim())
        .filter(Boolean),
      require_evidence: field('require_evidence').checked,
    };
    // Preserve request IDs when resubmitting unchanged input after an ambiguous failure.
    const fingerprint = JSON.stringify(payload);
    let jobs;
    busy = true;
    form.inert = true;
    refresh();
    try {
      if (previous?.fingerprint !== fingerprint)
        previous = {
          fingerprint,
          body: {
            ...payload,
            batch_id: crypto.randomUUID(),
            targets: targets.map((target) => ({ ...target, id: crypto.randomUUID() })),
          },
        };
      jobs = await call('create_batch', previous.body);
      if (!Array.isArray(jobs) || jobs.length !== targets.length)
        throw Error('Tüm şubelerin ataması doğrulanamadı. Tekrar deneyin.');
    } catch (reason) {
      busy = false;
      form.inert = false;
      refresh();
      showError(reason.message || 'Görevler atanamadı. Tekrar deneyin.');
      return;
    }
    dialog.close();
    onCreated(jobs);
  });
  applyTemplate(template);
  document.body.append(dialog);
  dialog.showModal();
  if (template) due.focus();
  return dialog;
}
