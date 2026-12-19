// Relocate existing controls so the demo's native events and state stay intact.
const app = document.querySelector('#app');

function compactMobile() {
  const bar = app.querySelector('.mo-header .mo-brandbar');
  if (!bar || bar.querySelector('.alt2-mobile-persona')) return;
  let state;
  try {
    state = JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1'))?.data;
  } catch { return; }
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
    option.textContent = person.name + (person.title ? ' · ' + person.title : '');
    option.selected = person.id === state.me;
    select.append(option);
  }
  const anchor = bar.querySelector('.mo-spacer');
  if (anchor) anchor.before(search, select);
}

function compactShell() {
  compactMobile();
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
  compactShell();
}
