const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const source = fs.readFileSync(require('node:path').join(__dirname, '../assets/app-core.js'), 'utf8');
const definitions = source.slice(source.indexOf('const pageNavGroups = ['), source.indexOf('const titles = {radar:'));
const renderer = source.slice(source.indexOf('function renderNav(){'), source.indexOf('function renderHero(){'));
const expected = ['actions','github-deneme','project-roadmap','kisa-film','intelligence','looker','ai','crisis','chronic-issues','gorsel-kontrol','erp-arge'];

function setup(initial) {
  const toggle = {setAttribute(name, value){this[name] = value;}, addEventListener(_, fn){this.click = fn;}};
  const items = {};
  const nav = {innerHTML:'', querySelector(s){return s === '.unused-nav-toggle' ? toggle : items;}, querySelectorAll(){return [];}};
  const context = vm.createContext({
    document:{getElementById(){return nav;}}, DB:{}, current:initial,
    ACADEMY_ROOMS:[], HR_CATEGORIES:[], window:{}, icon:name=>name
  });
  vm.runInContext(definitions + renderer + '\nrenderNav();', context);
  return {nav, toggle, items, context, render(){vm.runInContext('renderNav()', context);}};
}

test('all requested pages appear once under Gereksiz and retain their routes', () => {
  const app = setup('dashboard');
  const ids = [...app.nav.innerHTML.matchAll(/data-nav-route="([^"]+)"/g)].map(m=>m[1]);
  for (const id of expected) assert.equal(ids.filter(x=>x===id).length, 1, id);
  assert.match(app.nav.innerHTML, /Gereksiz/);
  const group = app.nav.innerHTML.split('id="unused-nav-items"')[1];
  assert.deepEqual([...group.matchAll(/data-nav-route="([^"]+)"/g)].map(m=>m[1]).slice(0,11), expected);
  assert.match(app.nav.innerHTML, /aria-expanded="false"/);
  assert.match(group, /class="unused-nav-items" hidden/);
});

test('toggle and active routes survive navigation renders', () => {
  const app = setup('dashboard');
  app.toggle.click({currentTarget:app.toggle});
  assert.equal(app.toggle['aria-expanded'], 'true');
  assert.equal(app.items.hidden, false);
  app.render();
  assert.match(app.nav.innerHTML, /aria-expanded="true"/);
  app.context.current = 'chronic-issues';
  app.render();
  assert.match(app.nav.innerHTML, /data-nav-route="chronic-issues" class="active"/);
  app.context.current = 'dashboard';
  app.render();
  assert.match(app.nav.innerHTML, /aria-expanded="false"/);
  app.context.current = 'erp-arge';
  app.render();
  assert.match(app.nav.innerHTML, /aria-expanded="true"/);
});
