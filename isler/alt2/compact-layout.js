// Relocate existing controls so the demo's native events and state stay intact.
const app = document.querySelector('#app');

let previousData = null;
let cachedData = null;

function demoData() {
  try {
    const raw = localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1');
    if (raw !== previousData) {
      const parsed = JSON.parse(raw)?.data;
      previousData = raw;
      cachedData = parsed;
    }
    return cachedData;
  } catch { return null; }
}

function compactMobile(state) {
  const bar = app.querySelector('.mo-header .mo-brandbar');
  if (!bar || bar.querySelector('.alt2-mobile-persona')) return;

  const users = state?.members?.filter(person => person.status === 'active');
  if (!users?.length) return;
  const search = document.createElement('button');
  search.type = 'button';
  search.className = 'mo-icon alt2-mobile-search';
  search.dataset.a = 'openPalette';
  search.setAttribute('aria-label', 'Ara veya git');
  search.textContent = '⌕';
  const select = document.createElement('select');
  select.className = 'input alt2-mobile-persona';
  select.id = 'demo-persona';
  select.dataset.in = 'demoPersona';
  select.setAttribute('aria-label', 'Kullanıcı olarak dene');
  for (const person of users) {
    const option = document.createElement('option');
    option.value = person.id;
    option.textContent = person.title ? person.title + ' · ' + person.name : person.name;
    option.selected = person.id === state.me;
    select.append(option);
  }
  const anchor = bar.querySelector('.mo-spacer');
  if (anchor) anchor.before(search, select);
}

// Demo navigation uses the operating-role mapping, while native task permissions remain authoritative.
const operatingRoles = {
  'demo-yonetici': 'executive', 'demo-coord': 'executive', 'demo-volkan': 'coordinator',
  ...Object.fromEntries(['franchise','finance','hr','reviews','sales','marketing'].map(id => ['demo-'+id,'department'])),
  ...Object.fromEntries(['worker','nilufer','osmangazi','gebze'].map(id => ['demo-'+id,'branch']))
};
const labels = {coordination:'Birimler arası işler', 'agent-center':'Ajan ve koordinatör', approvals:'Onay merkezi', organization:'Üyeler', pilot:'Görev şablonları', settings:'Ayarlar', archive:'Arşiv'};
let pilotTab = 'templates';
function navigationPolicy(state, actor) {
  const role = state?.demoOperatingRoles?.[actor?.id]?.role || operatingRoles[actor?.id] || 'employee';
  const manager = actor?.role !== 'Guest' && role !== 'employee';
  const admin = actor?.role !== 'Guest' && ['Owner','Admin'].includes(actor?.role);
  const hidden = new Set(['reports','drafts','activity']);
  if (!manager) for (const route of ['overview','coordination','approvals','organization','agent-center','pilot','timeline','archive']) hidden.add(route);
  if (!admin) hidden.add('rules');
  return {manager, admin, hidden};
}
function labelRoute(button, route) {
  const label = button.querySelector('.trunc, span:not(.ct)');
  if (label && labels[route] && label.textContent !== labels[route]) label.textContent = labels[route];
  if (button.hasAttribute('data-tip') && labels[route]) button.dataset.tip = labels[route];
}
function navButton(route, text, tab) {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'btn btn-secondary';
  button.dataset.a = 'go'; button.dataset.r = route; button.textContent = text;
  if (tab) button.dataset.alt2Pilot = tab;
  return button;
}
function compactNavigation(state, actor) {
  if (!actor) return;
  const policy = navigationPolicy(state, actor);
  const side = app.querySelector('.side-scroll');
  if (side) {
    const group = side.querySelector('.sgroup');
    if (group && !side.querySelector('.alt2-management')) {
      const management = document.createElement('div'); management.className = 'sgroup alt2-management';
      const title = document.createElement('div'); title.className = 'sgroup-h'; title.textContent = 'Yönetim'; management.append(title);
      group.after(management);
      for (const route of ['rules','pilot','archive']) {
        const item = side.querySelector(`.sitem[data-r="${route}"]`);
        if (item) management.append(item);
      }
    }
    const management = side.querySelector('.alt2-management');
    if (management) management.hidden = !policy.manager;
    for (const button of side.querySelectorAll('.sitem[data-r]')) {
      const route = button.dataset.r;
      button.hidden = policy.hidden.has(route);
      labelRoute(button,route);
      if (route === 'pilot') button.dataset.alt2Pilot = 'templates';
    }
    const teams = [...side.querySelectorAll('.sgroup')].find(el => el.querySelector('[data-a="newTeam"]'));
    if (teams) teams.hidden = !policy.manager;
    if (side.querySelector('[data-a="newTeam"]')) side.querySelector('[data-a="newTeam"]').hidden = !policy.admin;
    if (actor.role === 'Guest') side.querySelector('#side-projects [data-a="newProject"]')?.setAttribute('hidden','');
  }
  const mobileMenu = app.querySelector('.mo-menu-items');
  if (mobileMenu && !mobileMenu.querySelector('[data-r="inbox"]')) {
    for (const [route, text] of [['inbox','Gelen kutusu'],['favorites','Favoriler'],['archive','Arşiv']]) {
      const item = document.createElement('button'); item.type = 'button';
      item.dataset.a = 'mobileNavigate'; item.dataset.r = route;
      const span = document.createElement('span'); span.textContent = text; item.append(span);
      if (route === 'archive') mobileMenu.append(item); else mobileMenu.prepend(item);
    }
  }
  for (const button of app.querySelectorAll('.side-bot [data-r], .mo-menu-items button[data-r]')) {
    const route = button.dataset.r;
    button.hidden = policy.hidden.has(route);
    labelRoute(button,route);
    if (route === 'pilot') button.dataset.alt2Pilot = 'templates';
  }
  const mobileReport = app.querySelector('.mo-nav [data-r="reports"], .mo-nav [data-alt2-overview]');
  if (mobileReport) {
    mobileReport.dataset.alt2Overview = '';
    mobileReport.dataset.r = policy.manager ? 'overview' : 'mytasks';
    const active = app.querySelector('#main-content')?.dataset.keep?.split(':')[1] === mobileReport.dataset.r;
    mobileReport.classList.toggle('active', active);
    if (active) mobileReport.setAttribute('aria-current','page');
    else mobileReport.removeAttribute('aria-current');
    const span = mobileReport.querySelector('span');
    const text = policy.manager ? 'Genel Bakış' : 'Görevlerim';
    if (span && span.textContent !== text) span.textContent = text;
  }
  const main = app.querySelector('#main-content');
  const route = main?.dataset.keep?.split(':')[1];
  const page = main?.querySelector('.page') || main;
  if (policy.manager && ['overview','reports','pilot'].includes(route) && page && !page.querySelector('.alt2-section-nav')) {
    const tabs = document.createElement('div'); tabs.className = 'alt2-section-nav';
    tabs.append(navButton('overview','Genel Bakış'),navButton('reports','İşleyiş raporları'),navButton('pilot','İş yükü','workload'));
    if (route === 'pilot') tabs.append(navButton('pilot','Görev şablonları','templates'));
    page.prepend(tabs);
  }
  if (route === 'pilot' && page) {
    const workload = page.querySelector('[data-submit="saveTaskCapacity"]')?.closest('.panel');
    const templates = page.querySelector('[data-submit="createBranchRoutine"]')?.closest('.panel');
    const knowledge = page.querySelector(':scope > .panel');
    if (workload) workload.hidden = pilotTab !== 'workload';
    if (templates) templates.hidden = pilotTab === 'workload';
    if (knowledge) knowledge.hidden = pilotTab === 'workload';
    const panels = workload?.parentElement;
    if (panels) panels.classList.add('alt2-single-panel');
    const heading = page.querySelector('h1');
    const title = pilotTab === 'workload' ? 'İş yükü' : 'Görev şablonları';
    if (heading && heading.textContent !== title) heading.textContent = title;
  }
}
// Route actions remain native, including opening and restoring saved drafts.
document.addEventListener('click', event => {
  const item = event.target.closest('[data-alt2-pilot]');
  if (item) pilotTab = item.dataset.alt2Pilot;
  if (event.target.closest('[data-alt2-drafts]')) {
    event.preventDefault();
    document.querySelector('.task-form-actions [data-a="closeModal"], .mo-wizard [data-a="closeModal"]')?.click();
    location.hash = 'drafts';
  }
}, true);
function compactDraftEntry() {
  const actions = document.querySelector('.task-form-actions, .mo-wizard .mo-brandbar');
  if (!actions || actions.querySelector('[data-alt2-drafts]')) return;
  const button = document.createElement('button'); button.type = 'button'; button.className = 'btn btn-secondary';
  button.dataset.alt2Drafts = ''; button.textContent = 'Taslaklar'; actions.append(button);
}

function compactShell() {
  const state = demoData();
  const actor = state?.members?.find(person => person.id === state.me);
  document.documentElement.toggleAttribute('data-alt2-readonly', actor?.role === 'Guest');
  compactMobile(state);
  const coordinator = state?.members?.find(person => person.id === 'demo-volkan');
  if (coordinator) for (const option of app.querySelectorAll('#demo-persona option[value="demo-volkan"]')) {
    const label = 'Koordinatör · ' + coordinator.name;
    if (option.textContent !== label) option.textContent = label;
  }
  compactNavigation(state, actor);
  compactDraftEntry();
  const main = app.querySelector('main.main');
  if (!main) return;
  const bar = main.querySelector(':scope > .topbar');
  const search = bar?.querySelector('.topsearch');
  if (!bar || !search) return;

  const persona = main.querySelector(':scope > .demo-persona');
  const status = main.querySelector(':scope > .op-connection:not(.problem)');
  if (persona) search.after(persona);
  if (status) {
    status.title = status.textContent.trim().replace(/\s+/g, ' ');
    const anchor = bar.querySelector('.demo-persona') || search;
    anchor.after(status);
  }

  const heading = main.querySelector('#main-content .page > .ph');
  const title = heading?.querySelector('h1');
  if (title) {
    const normalize = value => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase('tr-TR');
    const crumbs = [...bar.querySelectorAll('.crumbs button')];
    const duplicate = crumbs.some(crumb => normalize(crumb.textContent) === normalize(title.textContent));
    title.classList.toggle('alt2-duplicate-heading', duplicate);
    const remaining = heading.querySelector('p, button, input, select, a, .acts');
    heading.classList.toggle('alt2-empty-heading', duplicate && !remaining);
  }
}

if (app) {
  new MutationObserver(compactShell).observe(app, { childList: true, subtree: true });
  const layer = document.querySelector('#layer');
  if (layer) new MutationObserver(compactDraftEntry).observe(layer, { childList: true, subtree: true });
  compactShell();
}
