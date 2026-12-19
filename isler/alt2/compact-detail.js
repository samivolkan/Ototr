// Reuse the reference demo's original controls when arranging task details and forms.
const primaryNames = ['Sorumlu', 'Durum', 'Öncelik', 'Son tarih'];

function field(label, value, className) {
  const group = document.createElement('div');
  group.className = className;
  group.append(label, value);
  return group;
}

function compactDesktopDetail(drawer) {
  const list = drawer.querySelector('.drawer-b > .kv');
  if (!list || list.classList.contains('alt2-task-fields')) return;
  const pairs = [...list.querySelectorAll(':scope > dt')].map(label => ({
    label, value: label.nextElementSibling, name: label.textContent.trim(),
  })).filter(pair => pair.value?.tagName === 'DD');
  if (!primaryNames.every(name => pairs.some(pair => pair.name === name))) return;
  const groups = new Map();
  const extras = [];
  for (const {label,value,name} of pairs) {
    const primary = primaryNames.includes(name);
    const group = field(label, value, primary ? 'alt2-primary-field' : 'alt2-secondary-field');
    if (primary) groups.set(name, group);
    else extras.push(group);
    if (value.textContent.trim()) value.title = value.textContent.trim();
  }
  list.replaceChildren(...primaryNames.map(name => groups.get(name)), ...extras);
  list.classList.add('alt2-task-fields');
  const description = drawer.querySelector('#d-desc-l')?.closest('.dsec');
  if (description) list.after(description);
}

function compactMobileDetail(drawer) {
  const list = drawer.querySelector('.mo-info');
  if (!list || list.classList.contains('alt2-mobile-fields')) return;
  const status = drawer.querySelector('.mo-detail-meta .mo-status');
  const groups = new Map([...list.querySelectorAll(':scope > div')].map(group => [group.querySelector('dt')?.textContent.trim(), group]));
  if (!status || !['Sorumlu','Öncelik','Son tarih'].every(name => groups.has(name))) return;
  const label = document.createElement('dt');
  label.textContent = 'Durum';
  const value = document.createElement('dd');
  value.append(status);
  groups.set('Durum', field(label, value, 'alt2-primary-field'));
  for (const group of groups.values()) {
    const dd = group.querySelector('dd');
    if (dd?.textContent.trim()) dd.title = dd.textContent.trim();
  }
  list.replaceChildren(...primaryNames.map(name => groups.get(name)));
  list.classList.add('alt2-mobile-fields');
  const title = drawer.querySelector('.mo-task-title');
  if (title) title.after(list);
  const header = drawer.querySelector('.mo-header');
  const bar = header?.querySelector('.mo-brandbar');
  const heading = header?.querySelector('.mo-screen-heading');
  const headingTitle = heading?.querySelector('h1');
  const spacer = bar?.querySelector('.mo-spacer');
  if (bar && headingTitle && spacer) {
    spacer.before(headingTitle);
    const menu = heading.querySelector('button');
    if (menu) bar.append(menu);
    heading.remove();
    header.classList.add('alt2-detail-header');
  }
}

function formLabel(label, value) {
  const heading = document.createElement('span');
  heading.className = 'label';
  heading.textContent = label;
  return field(heading, value, 'field alt2-form-field');
}

function compactTaskForm(form) {
  const main = form.querySelector('.task-form-main');
  const extra = form.querySelector('.task-form-extra');
  if (!main || !extra || main.classList.contains('alt2-form-fields')) return;
  const owner = main.querySelector('[data-pop="assignee"]')?.closest('.field');
  const project = main.querySelector('[data-pop="project"]')?.closest('.field');
  const due = main.querySelector('[data-pop="date"][data-field="due"]')?.closest('.field');
  const status = extra.querySelector(':scope > .badge, :scope > [data-pop="status"]');
  const priority = extra.querySelector(':scope > [data-pop="priority"]');
  if (![owner, project, due, status, priority].every(Boolean)) return;
  // The lifecycle status badge intentionally remains read-only.
  const statusField = formLabel('Durum', status);
  const priorityField = formLabel('Öncelik', priority);
  main.replaceChildren(owner, statusField, priorityField, due);
  main.classList.add('alt2-form-fields');
  extra.prepend(project);
  project.classList.add('alt2-form-project');
  extra.classList.add('alt2-form-extra');
}

function compactDetails() {
  for (const drawer of document.querySelectorAll('.drawer')) {
    if (drawer.classList.contains('mo-drawer')) compactMobileDetail(drawer);
    else compactDesktopDetail(drawer);
  }
  for (const form of document.querySelectorAll('.task-form')) compactTaskForm(form);
}

for (const root of [document.querySelector('#app'), document.querySelector('#layer')]) {
  if (root) new MutationObserver(compactDetails).observe(root, { childList: true, subtree: true });
}
compactDetails();
