import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Görevler • rol, durum, proje, sabitleme, kontrol listesi, oluşturma ve altı görünüm', async (t) => {
  const root = new URL('../../isler/gr8r/', import.meta.url);
  const { createServer } = createRequire(new URL('package.json', root))('vite');
  const cwd = process.cwd();
  process.chdir(fileURLToPath(root));
  t.after(() => process.chdir(cwd));
  const server = await createServer({
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, fs: { allow: [fileURLToPath(new URL('../../', root))] } },
  });
  t.after(() => server.close());
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
  const errors = [],
    requests = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const path = route.request().url();
    if (/functions\/v1|rest\/v1|api\/workspace/.test(path)) requests.push(path);
    return path.startsWith(url) ? route.continue() : route.abort();
  });

  const base = url + '?demo=task&senaryo=tablo';
  await page.goto(base + '&durum=acik#tasks');
  const rows = page.locator('.task-table tr[data-id]');
  const row = (n) => page.locator(`.task-table tr[data-id="ornek-gorev-${n}"]`);
  const open = (key) => page.locator(`.th-head [data-a=hubMenu][data-k="${key}"]`).click();
  const pick = async (key, id) => {
    await open(key);
    await page.locator(`.task-hub-pop [data-v="${id}"]`).click();
  };
  const mode = (id) => page.locator(`[data-a=setViewMode][data-v="${id}"]`).click();
  await rows.first().waitFor();
  assert.equal(await rows.count(), 6);
  assert.match(await row(1).innerText(), /18:30/);
  assert.match(await row(2).locator('.task-checklist').innerText(), /0\/6/);
  assert.match(await row(2).locator('.task-due').innerText(), /8 ay/);
  await page.locator('.th-state button[aria-label="Durum filtresini kaldır"]').click();
  assert.equal(await rows.count(), 8);
  for (const [role, count] of [
    ['assignee', 2],
    ['creator', 4],
    ['helper', 2],
    ['favorite', 1],
    ['all', 8],
  ]) {
    await pick('role', role);
    assert.equal(await rows.count(), count, role);
  }
  await page.locator('.task-project-filter').click();
  await page.fill('#pop-q', 'finans');
  const projects = page.locator('.task-hub-pop [data-a=hubPick]');
  assert.equal(await projects.count(), 1);
  await projects.click();
  assert.equal(await rows.count(), 1);
  assert.equal(await row(3).count(), 1);
  await page.locator('.th-create [data-a=newTask]').click();
  assert.match(await page.locator('.task-form [data-pop=project]').innerText(), /Finans/);
  await page.keyboard.press('Escape');
  await pick('project', '');
  await page.fill('#vq-tasks', 'ODEMELERIni');
  assert.equal(await rows.count(), 1);
  await page.fill('#vq-tasks', '');
  await row(2).locator('.task-pin').click();
  assert.equal(await rows.first().getAttribute('data-id'), 'ornek-gorev-2');
  await pick('status', 'pinned');
  assert.equal(await rows.count(), 1);
  await row(2).locator('.task-checklist').click();
  await page.locator('.drawer [data-a=toggleSub]').first().click();
  await page.locator('.drawer [data-a=closeDrawer]').first().click();
  assert.match(await row(2).locator('.task-checklist').innerText(), /1\/6/);
  await page.waitForTimeout(260);
  await page.goto(base + '#tasks');
  await page.reload();
  await rows.first().waitFor();
  assert.equal(await rows.first().getAttribute('data-id'), 'ornek-gorev-2');
  assert.match(await row(2).locator('.task-checklist').innerText(), /1\/6/);
  await pick('status', 'all');
  await row(2).locator('.task-pin').click();
  assert.equal(await rows.first().getAttribute('data-id'), 'ornek-gorev-1');
  await page.locator('.th-comments').click();
  assert.equal(await rows.count(), 3);
  await row(1).locator('.th-activity button').click();
  assert.match(await page.locator('.drawer').innerText(), /gündeme ekledim/);
  await page.locator('.drawer [data-a=closeDrawer]').first().click();
  await page.locator('.th-late').click();
  assert.equal(await rows.count(), 2);
  await page.locator('.th-late').click();
  await mode('due');
  assert.equal(await rows.count(), 8);
  assert.equal(new Set(await rows.evaluateAll((els) => els.map((x) => x.dataset.id))).size, 8);
  for (const [id, selector] of [
    ['list', '.tlist'],
    ['board', '.bcol'],
    ['calendar', '.cal'],
    ['gantt', '.tl'],
    ['table', '.task-table'],
  ]) {
    await mode(id);
    await page.locator(selector).first().waitFor();
  }
  await row(2).locator('.task-project').click();
  await page.fill('#pop-q', 'finans');
  await page.locator('.pop [data-a=popPick]').click();
  assert.match(await row(2).locator('.task-project').innerText(), /Finans/);
  await open('create');
  await page.locator('[data-a=hubTemplate]').click();
  assert.equal(await page.locator('.task-form .subt').count(), 6);
  await page.keyboard.press('Escape');
  await page.locator('.sitem[data-r=mytasks]').first().click();
  assert.equal(await rows.count(), 2);
  await pick('role', 'creator');
  assert.equal(await rows.count(), 4);
  await page.setViewportSize({ width: 390, height: 844 });
  await pick('status', 'review');
  assert.equal(await page.locator('.task-mobile-card').count(), 1);
  await page.goto(url + '?demo=task#tasks');
  await rows.first().waitFor({ state: 'attached' });
  assert.doesNotMatch(await row(2).textContent(), /ödemeleri/);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
});
