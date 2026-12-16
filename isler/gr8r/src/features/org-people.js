import { ic } from '../core/icons.js';
import { esc } from '../core/utils.js';
import { orgKey } from './org-model.js';
import './org-people.css';

const storageKey = 'ototr.isler.org-people.v1';
const labels = {
  name: 'Çalışan',
  position: 'Pozisyon',
  unit: 'Departman',
  manager: 'Yönetici',
  role: 'Rol',
  tasks: 'Açık görev',
  contact: 'İletişim',
};
const roles = {
  Admin: 'Yönetici',
  Owner: 'Hesap sahibi',
  Guest: 'İzleyici',
  Member: 'Üye',
  GENERAL_MANAGER: 'Genel müdür',
  BRANCH_MANAGER: 'Şube müdürü',
  HR: 'İnsan kaynakları',
  FRANCHISE_SALES: 'Franchise satış',
  FINANCE: 'Finans',
  CRM_AGENT: 'CRM',
  OPERATIONS: 'Operasyon',
  INSPECTION_TECHNICIAN: 'Ekspertiz uzmanı',
  RECEPTION_STAFF: 'Karşılama',
};
const fields = Object.keys(labels);
const optional = fields.slice(1);
const compare = new Intl.Collator('tr-TR', { sensitivity: 'base', numeric: true }).compare;
const searchKey = (value) => orgKey(value).replaceAll('ç', 'c').replaceAll('ş', 's').replace(/\s+/g, ' ');
const initial = () => ({ mode: 'list', order: [...optional], hidden: ['contact'], sort: 'name', descending: false });

function preferences() {
  const d = initial();
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (saved?.mode === 'grid') d.mode = 'grid';
    if (Array.isArray(saved?.order))
      d.order = [...new Set([...saved.order.filter((k) => optional.includes(k)), ...optional])];
    if (Array.isArray(saved?.hidden)) d.hidden = optional.filter((k) => saved.hidden.includes(k));
    if (fields.includes(saved?.sort)) d.sort = saved.sort;
    d.descending = saved?.descending === true;
  } catch {
    /* Use default layout when local storage is unavailable. */
  }
  return d;
}

function persist({ mode, order, hidden, sort, descending }) {
  // Never store a name, search string, department, person ID or contact detail.
  try {
    localStorage.setItem(storageKey, JSON.stringify({ mode, order, hidden, sort, descending }));
  } catch {
    /* The current session remains usable without device storage. */
  }
}

function contact(p) {
  const email = String(p.email || '').trim();
  const phone = String(p.phone || '').trim();
  return {
    email: /^[^\s@?&#:]+@[^\s@?&#:]+\.[^\s@?&#:]+$/.test(email) ? email : '',
    phone: /^\+?[\d ()-]{7,24}$/.test(phone) && phone.replace(/\D/g, '').length >= 7 ? phone : '',
  };
}

function columnMenu(d) {
  return `<div class="od-config" role="group" aria-label="Görünür sütunlar" hidden>
    <div class="od-config-top"><b>Sütunları düzenle</b><button data-od="close" aria-label="Kapat">${ic('x', 16)}</button></div>
    <p>Sıralamak için sürükleyin veya okları kullanın.</p>
    ${d.order
      .map(
        (key, i) => `<div class="od-order" draggable="true" data-od-drag="${key}">
      ${ic('grip-vertical', 15)}
      <label><input type="checkbox" data-od-column="${key}" ${d.hidden.includes(key) ? '' : 'checked'}>${labels[key]}</label>
      ${[
        ['up', 'Yukarı taşı', !i],
        ['down', 'Aşağı taşı', i === d.order.length - 1],
      ]
        .map(
          ([action, hint, disabled]) =>
            `<button data-od="${action}" data-key="${key}" aria-label="${labels[key]} · ${hint}" title="${hint}" ${disabled ? 'disabled' : ''}>${ic('arrow-' + action, 14)}</button>`,
        )
        .join('')}
    </div>`,
      )
      .join('')}
    <div class="od-config-top"><button data-od="reset">Varsayılana dön</button><button data-od="close">Bitti</button></div>
  </div>`;
}

// Turkish Excel expects a semicolon delimiter and a UTF-8 BOM. Quote every
// cell and neutralize formula prefixes even behind whitespace or controls.
function exportDirectory(rows, fields) {
  const quoted = (value) => {
    const raw = String(value ?? '').replaceAll('\0', '');
    const protect = /^[\s\p{Cf}\p{Cc}]*[=+@-]|^[\t\r\n]/u.test(raw);
    return '"' + (protect ? "'" : '') + raw.replaceAll('"', '""') + '"';
  };
  const data = [
    fields.map((key) => labels[key]),
    ...rows.map((r) =>
      fields.map((key) => {
        if (key === 'contact') return [r.email, r.phone].filter(Boolean).join(' · ');
        if (key === 'unit') return r.departments.map((u) => u.name).join(' · ');
        return r[key];
      }),
    ),
  ];
  const text = data.map((row) => row.map(quoted).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['\uFEFF', text, '\r\n'], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.download = 'OTOTR-calisanlar.csv';
  link.href = url;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

let instance = 0;
export function peopleDirectory(m, s, { onPerson, onUnit, onMove, onTask, mayEdit, mayAssign, avatar }) {
  const d = (s.directory = { ...preferences(), q: '', unit: '', position: '', ...s.directory });
  const serial = ++instance;
  // Only the current results are selectable. Never include a hidden row in a download.
  const selected = d.selected instanceof Set ? d.selected : (d.selected = new Set());
  let visibleIds = new Set();
  const checkbox = (row) => `<input type="checkbox" data-od-select="${esc(row.p.id)}"
    aria-label="${esc(row.name)} kişisini seç" ${selected.has(row.p.id) ? 'checked' : ''}>`;
  const employees = [...m.people.values()].map((p) => {
    const departments = p.units.map((id) => m.nodes.get(id)).filter(Boolean);
    const manager = m.people.get(p.managerId);
    const { email, phone } = contact(p);
    const row = {
      p,
      departments,
      name: p.name,
      position: p.position || '',
      unit: departments.map((u) => u.name).join(' '),
      manager: manager?.name || '',
      role: roles[p.role] || p.role || '',
      tasks: p.inScope ? p.tasks.length : null,
      contact: email || phone,
      email,
      phone,
    };
    row.search = searchKey([row.name, row.position, row.unit, row.role, email, phone].join(' '));
    return row;
  });
  const positions = [...new Set(employees.map((r) => r.position).filter(Boolean))].sort(compare);
  if (!positions.includes(d.position)) d.position = '';
  if (!m.nodes.has(d.unit)) d.unit = '';

  const option = (value, label, current) =>
    `<option value="${esc(value)}" ${value === current ? 'selected' : ''}>${esc(label)}</option>`;
  const personButton = (p, manager = false) =>
    `<button class="od-person ${manager ? 'od-manager' : ''}" data-od="person" data-id="${esc(p.id)}" title="${esc(p.name)}">
      ${avatar(p)}<span>${esc(p.name)}</span>
    </button>`;
  const iconAction = (p, action, icon, title, disabled = false) =>
    `<button data-od="${action}" data-id="${esc(p.id)}" aria-label="${esc(title)} · ${esc(p.name)}" title="${esc(title)}" ${disabled ? 'disabled' : ''}>
      ${ic(icon, 16)}</button>`;

  function actions(row) {
    const { p, email, phone } = row;
    const assignable = mayAssign(p);
    return `<div class="od-actions">
      ${iconAction(p, 'person', 'contact-round', 'Profili aç')}
      ${email ? `<a href="mailto:${esc(email)}" title="${esc(email)}" aria-label="${esc(p.name)} kişisine e-posta yaz">${ic('mail', 15)}</a>` : ''}
      ${phone ? `<a href="tel:${phone.replace(/[^+\d]/g, '')}" title="${esc(phone)}" aria-label="${esc(p.name)} kişisini ara">${ic('phone', 15)}</a>` : ''}
      ${iconAction(p, 'task', 'list-plus', assignable ? 'Görev ata' : 'Görev atamak için yetki ve ortak proje gerekir', !assignable)}
      ${mayEdit ? iconAction(p, 'move', 'arrow-right-left', 'Birim değiştir') : ''}
    </div>`;
  }

  function cell(row, field) {
    if (field === 'unit') {
      return (
        row.departments.map((u) => `<button data-od="unit" data-id="${esc(u.id)}">${esc(u.name)}</button>`).join('') || '—'
      );
    }
    if (field === 'manager' && row.manager) return personButton(m.people.get(row.p.managerId), true);
    if (field === 'role' && row.role) return `<span class="od-role">${esc(row.role)}</span>`;
    if (field === 'tasks')
      return row.p.inScope
        ? `<button class="od-total" data-od="person" data-id="${esc(row.p.id)}" aria-label="${row.tasks} açık görev · ${esc(row.name)}">${row.tasks}</button>`
        : '<span title="Çalışma alanı dışında">—</span>';
    if (field === 'contact') return [row.email, row.phone].filter(Boolean).map(esc).join('<br>') || '—';
    return esc(row[field] || '—');
  }

  function table(rows, columns) {
    return `<table aria-label="Çalışan listesi"><thead><tr>
      ${['name', ...columns]
        .map(
          (key) => `<th scope="col" ${key !== 'name' ? `draggable="true" data-od-drag="${key}"` : ''}
        ${d.sort === key ? `aria-sort="${d.descending ? 'descending' : 'ascending'}"` : ''}>
        <button data-od="sort" data-key="${key}">${labels[key]}${d.sort === key ? ic(d.descending ? 'arrow-down' : 'arrow-up', 13) : ''}</button>
      </th>`,
        )
        .join('')}<th scope="col">İşlemler</th>
    </tr></thead><tbody>${rows
      .map(
        (row) => `<tr>
      <th scope="row"><div class="od-row-name">${checkbox(row)}${personButton(row.p)}</div></th>
      ${columns.map((key) => `<td data-field="${key}" data-label="${labels[key]}">${cell(row, key)}</td>`).join('')}
      <td data-field="actions">${actions(row)}</td></tr>`,
      )
      .join('')}</tbody></table>`;
  }

  function cards(rows, columns) {
    return `<div class="od-cards">${rows
      .map(
        (row) => `<article class="od-card">
      ${checkbox(row)}${personButton(row.p)}
      ${columns.includes('position') ? `<p>${esc(row.position || 'Pozisyon belirtilmemiş')}</p>` : ''}
      <dl>${columns
        .filter((k) => k !== 'position')
        .map((key) => `<div><dt>${labels[key]}</dt><dd>${cell(row, key)}</dd></div>`)
        .join('')}</dl>
      ${actions(row)}</article>`,
      )
      .join('')}</div>`;
  }

  function results(download = false) {
    const terms = searchKey(d.q).split(' ').filter(Boolean);
    const unit = m.nodes.get(d.unit);
    const rows = employees.filter(
      (row) =>
        (!unit || unit.staff.has(row.p.id)) &&
        (!d.position || row.position === d.position) &&
        terms.every((term) => row.search.includes(term)),
    );
    rows.sort((a, b) => {
      const x = a[d.sort],
        y = b[d.sort];
      if ((x == null || x === '') !== (y == null || y === '')) return x == null || x === '' ? 1 : -1;
      const order = d.sort === 'tasks' ? (x || 0) - (y || 0) : compare(x, y);
      return order ? order * (d.descending ? -1 : 1) : compare(a.name, b.name);
    });
    const columns = d.order.filter((k) => !d.hidden.includes(k));
    visibleIds = new Set(rows.map((row) => row.p.id));
    const hadSelection = selected.size > 0;
    for (const id of selected) if (!visibleIds.has(id)) selected.delete(id);
    if (download) {
      const subset = hadSelection ? rows.filter((row) => selected.has(row.p.id)) : rows;
      if (subset.length) exportDirectory(subset, ['name', ...columns]);
      return;
    }
    const empty = `<div class="od-empty">${ic('search-x', 28)}
      <strong>${employees.length ? 'Eşleşen çalışan yok' : 'Görüntülenebilir çalışan yok'}</strong>
      ${employees.length ? '<button data-od="clear">Filtreleri temizle</button>' : '<p>Birim ve çalışan erişiminizi kontrol edin.</p>'}</div>`;
    return {
      length: rows.length,
      count: `${rows.length}${rows.length !== employees.length ? ' / ' + employees.length : ''} çalışan`,
      html: rows.length ? (d.mode === 'grid' ? cards(rows, columns) : table(rows, columns)) : empty,
    };
  }

  function bind() {
    const root = document.querySelector(`[data-od-root="${serial}"]`);
    if (!root) return;
    const find = (selector) => root.querySelector(selector);
    const scroll = find('.od-results');
    const config = () => find('.od-config');
    const trigger = find('[data-od="columns"]');
    const query = find('#od-query');
    let drag;
    function updateSelection() {
      const count = selected.size;
      const all = find('[data-od-all]');
      all.checked = count > 0 && count === visibleIds.size;
      all.indeterminate = count > 0 && count < visibleIds.size;
      all.disabled = !visibleIds.size;
      find('.od-picked').textContent = count ? count + ' kişi seçildi' : '';
      find('[data-od="unselect"]').hidden = !count;
      const download = find('[data-od="export"]');
      download.title = count ? 'Seçilen ' + count + ' kişiyi CSV olarak indir' : 'Görünen sütunları CSV olarak indir';
      download.setAttribute('aria-label', download.title);
      download.querySelector('span').textContent = count ? 'Seçimi indir (' + count + ')' : 'CSV indir';
    }
    function selectAll(checked) {
      selected.clear();
      if (checked) for (const id of visibleIds) selected.add(id);
      scroll.querySelectorAll('[data-od-select]').forEach((el) => {
        el.checked = checked;
      });
      updateSelection();
    }
    updateSelection();
    function refresh(resetScroll = false) {
      const data = results();
      const previous = document.activeElement;
      const key = scroll.contains(previous) ? previous.dataset.key : null;
      const top = resetScroll ? 0 : scroll.scrollTop;
      scroll.innerHTML = data.html;
      updateSelection();
      scroll.scrollTop = top;
      if (key && fields.includes(key)) find(`[data-od="sort"][data-key="${key}"]`)?.focus({ preventScroll: true });
      find('.od-count').textContent = data.count;
      find('[data-od="export"]').disabled = !data.length;
      find('[data-od="clear"]').hidden = !(d.q || d.unit || d.position);
      find('[data-od-filter="sort"]').value = d.sort;
      find('[data-od="direction"]').innerHTML = ic(d.descending ? 'arrow-down' : 'arrow-up', 15);
      for (const mode of ['list', 'grid']) find(`[data-od="${mode}"]`).setAttribute('aria-pressed', d.mode === mode);
    }
    function toggle(open) {
      config().hidden = !open;
      trigger.setAttribute('aria-expanded', open);
    }
    function shift(key, to) {
      const from = d.order.indexOf(key);
      if (from < 0 || to < 0 || to >= d.order.length || from === to) return;
      d.order.splice(from, 1);
      d.order.splice(to, 0, key);
      const open = !config().hidden;
      config().outerHTML = columnMenu(d);
      toggle(open);
      if (open) find(`[data-od-column="${key}"]`).focus();
      persist(d);
      refresh();
    }
    root.addEventListener('input', (e) => {
      if (e.target !== query) return;
      d.q = query.value;
      refresh(true);
    });
    root.addEventListener('change', (e) => {
      const { odFilter, odColumn, odSelect } = e.target.dataset;
      if (e.target.hasAttribute('data-od-all')) return selectAll(e.target.checked);
      if (visibleIds.has(odSelect)) {
        if (e.target.checked) selected.add(odSelect);
        else selected.delete(odSelect);
        return updateSelection();
      }
      if (odFilter) {
        d[odFilter] = e.target.value;
        if (odFilter === 'sort') {
          d.descending = false;
          persist(d);
        }
        refresh(true);
      }
      if (odColumn) {
        d.hidden = optional.filter((k) => !find(`[data-od-column="${k}"]`).checked);
        persist(d);
        refresh();
      }
    });
    root.addEventListener('click', (e) => {
      e.stopPropagation();
      const button = e.target.closest('button[data-od]');
      if (!button?.closest('.od-config') && button !== trigger && !e.target.closest('.od-config')) toggle(false);
      if (!button || button.disabled) return;
      const { od, id, key } = button.dataset;
      if (od === 'export') return results(true);
      if (od === 'unselect') {
        selectAll(false);
        return find('[data-od-all]').focus();
      }
      if (od === 'person') return onPerson(id);
      if (od === 'unit') return onUnit(id);
      if (od === 'move' && mayEdit) return onMove(id);
      if (od === 'task' && m.people.has(id) && mayAssign(m.people.get(id))) return onTask(id);
      if (od === 'columns') return toggle(config().hidden);
      if (od === 'close') {
        toggle(false);
        return trigger.focus();
      }
      if (od === 'up' || od === 'down') return shift(key, d.order.indexOf(key) + (od === 'up' ? -1 : 1));
      if (od === 'reset') {
        const { order, hidden } = initial();
        Object.assign(d, { order, hidden });
        config().outerHTML = columnMenu(d);
        toggle(false);
        trigger.focus();
      }
      if (od === 'list' || od === 'grid') d.mode = od;
      if (od === 'direction') d.descending = !d.descending;
      if (od === 'sort') {
        d.descending = d.sort === key && !d.descending;
        d.sort = key;
      }
      if (od === 'clear') {
        query.value = d.q = '';
        find('[data-od-filter="unit"]').value = d.unit = '';
        find('[data-od-filter="position"]').value = d.position = '';
        query.focus();
      }
      persist(d);
      refresh(true);
    });
    root.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !config().hidden) {
        e.preventDefault();
        e.stopPropagation();
        toggle(false);
        trigger.focus();
      }
    });
    const clearDrag = () => {
      drag = null;
      root.querySelectorAll('.od-target').forEach((el) => el.classList.remove('od-target'));
    };
    root.addEventListener('dragstart', (e) => {
      const item = e.target.closest('[data-od-drag]');
      if (!item) return;
      e.stopPropagation();
      drag = item.dataset.odDrag;
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', labels[drag]);
    });
    root.addEventListener('dragover', (e) => {
      const item = e.target.closest('[data-od-drag]');
      if (!drag || !item) return;
      e.preventDefault();
      e.stopPropagation();
      root.querySelectorAll('.od-target').forEach((el) => el.classList.remove('od-target'));
      item.classList.add('od-target');
      e.dataTransfer.dropEffect = 'move';
    });
    root.addEventListener('drop', (e) => {
      const item = e.target.closest('[data-od-drag]');
      if (!drag || !item) return;
      e.preventDefault();
      e.stopPropagation();
      const key = drag;
      clearDrag();
      shift(key, d.order.indexOf(item.dataset.odDrag));
    });
    root.addEventListener('dragend', clearDrag);
  }

  const data = results();
  queueMicrotask(bind);
  return `<section class="od-root" data-od-root="${serial}" translate="no" aria-label="Çalışan rehberi">
    <div class="od-bar">
      <div class="od-heading"><h2>Personel rehberi</h2><span class="od-count" role="status">${data.count}</span></div>
      <div class="od-display">
        <div class="od-mode">${[
          ['list', 'list', 'Liste'],
          ['grid', 'layout-grid', 'Kartlar'],
        ]
          .map(
            ([mode, icon, title]) =>
              `<button data-od="${mode}" aria-label="${title}" title="${title}" aria-pressed="${d.mode === mode}">${ic(icon, 17)}</button>`,
          )
          .join('')}</div>
        <button data-od="export" title="Görünen sütunları CSV olarak indir" aria-label="Görünen sütunları CSV olarak indir" ${data.length ? '' : 'disabled'}>${ic('download', 16)}<span>CSV indir</span></button>
        <button data-od="columns" title="Sütunları düzenle" aria-label="Sütunları düzenle" aria-expanded="false">${ic('columns-3', 16)}<span>Sütunlar</span></button>
        ${columnMenu(d)}
      </div>
    </div>
    <div class="od-filters">
      <label class="od-search">${ic('search', 16)}<input id="od-query" type="search" placeholder="Ad, pozisyon veya birim ara" aria-label="Çalışan ara" value="${esc(d.q)}"></label>
      <select data-od-filter="unit" aria-label="Departman ve alt birimleri">
        <option value="">Tüm departmanlar</option>
        ${m.order
          .filter((u) => u.kind !== 'root')
          .map((u) => option(u.id, '　'.repeat(Math.min(4, u.depth)) + u.name + ' (' + u.staff.size + ')', d.unit))
          .join('')}
      </select>
      <select data-od-filter="position" aria-label="Pozisyon"><option value="">Tüm pozisyonlar</option>
        ${positions.map((title) => option(title, title, d.position)).join('')}</select>
      <div class="od-sort">${ic('arrow-up-down', 14)}<select data-od-filter="sort" aria-label="Sıralama">
        ${fields.map((key) => option(key, labels[key], d.sort)).join('')}</select>
        <button type="button" data-od="direction" aria-label="Sıralama yönünü değiştir">${ic(d.descending ? 'arrow-down' : 'arrow-up', 15)}</button></div>
      <button data-od="clear" title="Filtreleri temizle" aria-label="Filtreleri temizle" ${d.q || d.unit || d.position ? '' : 'hidden'}>${ic('filter-x', 16)}</button>
    </div>
    <div class="od-selection">
      <label><input type="checkbox" data-od-all>Görünenleri seç</label>
      <span class="od-picked" role="status"></span>
      <button data-od="unselect" hidden>Seçimi temizle</button>
    </div>
    <div class="od-results" data-keep="org-people">${data.html}</div>
  </section>`;
}
