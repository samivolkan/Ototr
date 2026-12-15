// Run after npm ci in isler/gr8r and tests/isler. No build, ERP session or production data needed.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('TASK2 • filtreli pano ve iş akışı durumu', async t => {
  const root = new URL('../../isler/gr8r/', import.meta.url);
  const { createServer } = createRequire(new URL('package.json', root))('vite');
  const previous = process.cwd();
  process.chdir(fileURLToPath(root)); // Vite's Lucide plugin resolves src/ from cwd.
  t.after(() => process.chdir(previous));
  const server = await createServer({
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, fs: { allow: [fileURLToPath(new URL('../../', root))] } },
  });
  t.after(() => server.close());
  await server.listen();
  const url = server.resolvedUrls.local[0];
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
  page.setDefaultTimeout(6000);
  await page.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.goto(url + '?demo=task');
  await page.locator('.sitem[data-r="tasks"]').first().click();
  await page.locator('[data-a=setViewMode][data-v=board]').click();
  await page.evaluate(async () => {
    const { S } = await import('/src/core/store.js');
    const { render } = await import('/src/shell/render.js');
    const template = S.data.tasks[0];
    S.data.tasks = Array.from({ length: 8 }, (_, i) => ({
      ...structuredClone(template), id: 'case-' + i, key: 'CASE-' + i, title: 'Kart ' + i,
      status: i >= 6 ? 'done' : 'todo', priority: i % 2 === 0 ? 'high' : 'low',
      project: S.data.projects[i === 5 ? 1 : 0].id, order: i,
      demoSla: i === 4 || i === 7 ? { firstDue: Date.now(), closeDue: Date.now() } : undefined,
    }));
    render();
  });
  const menu = status => page.locator('.bcol[data-drop-col="' + status + '"] [data-ctx=column]').click();
  const query = page.locator('#vq-tasks');
  const complete = page.locator('[data-a=colDoneAll]');
  const archive = page.locator('[data-a=colArchive]');
  const state = () => page.evaluate(async () => {
    const { S } = await import('/src/core/store.js');
    return S.data.tasks.map(t => t.archived ? 'archived' : t.status);
  });
  const before = await state();
  await query.fill('CASE-0');
  await menu('todo');
  assert.match(await complete.innerText(), /1 görevi tamamla/);
  await complete.click();
  const expected = [...before];
  expected[0] = 'done';
  assert.deepEqual(await state(), expected);
  await menu('done');
  assert.match(await archive.innerText(), /1 görevi arşivle/);
  await archive.click();
  expected[0] = 'archived';
  assert.deepEqual(await state(), expected);

  await query.fill('');
  await menu('todo');
  assert.match(await complete.innerText(), /4 görevi tamamla/);
  // A changed filter during preview must not silently change the affected task IDs.
  await page.evaluate(async () => { (await import('/src/core/store.js')).S.views.tasks.q = 'CASE-1'; });
  await complete.click();
  assert.deepEqual(await state(), expected);
  await query.fill('CASE-4');
  await menu('todo');
  assert.equal(await complete.count(), 0);
  await page.keyboard.press('Escape');
  await page.locator('[data-drag-card="case-4"]').hover();
  await page.locator('[data-a=toggleDone][data-id="case-4"]').first().click();
  assert.deepEqual(await state(), expected);
  assert.match(await page.locator('#toasts').innerText(), /Modül iş akışları/);

  const card = page.locator('[data-drag-card="case-4"]');
  const drop = page.locator('.bcol[data-drop-col=done]');
  const transfer = await page.evaluateHandle(() => new DataTransfer());
  await card.dispatchEvent('dragstart', { dataTransfer: transfer });
  await drop.dispatchEvent('dragover', { dataTransfer: transfer });
  await drop.dispatchEvent('drop', { dataTransfer: transfer });
  await card.dispatchEvent('dragend', { dataTransfer: transfer });
  await transfer.dispose();
  assert.deepEqual(await state(), expected);
  assert.equal(await page.evaluate(async () => (await import('/src/core/store.js')).S.data.tasks[4].order), 4);

  await card.locator('.title').click();
  await page.locator('.drawer [data-a=toggleDone]').click();
  await page.locator('.drawer [data-pop=status]').click();
  await page.locator('[data-pop-root] [data-a=popPick][data-v=done]').click();
  assert.deepEqual(await state(), expected);
  await page.locator('.drawer [data-a=closeDrawer]').click();
  const scopes = await page.evaluate(async () => {
    const { S } = await import('/src/core/store.js');
    const { colTasks, A, applyPatch } = await import('/src/actions/actions.js');
    const t = S.data.tasks[4];
    applyPatch(t, { status: 'done' });
    S.ui.sel = new Set(['case-1', 'case-4']);
    A.bulkSet({ dataset: { f: 'status', v: 'done' } });
    const project = S.data.projects[0].id;
    const view = { ...S.views.tasks, q: '', filters: [{ f: 'priority', op: 'is', v: ['low'] }] };
    S.views['p:' + project] = view;
    S.views['sv:sample'] = view;
    S.data.savedViews = [{ id: 'sample', project }];
    const ids = key => colTasks(key, 'todo').map(item => item.id);
    const byProject = ids('p:' + project);
    const saved = ids('sv:sample');
    S.data.savedViews = [];
    return [byProject, saved, ids('sv:sample'), colTasks('p:' + project, 'done').length];
  });
  assert.deepEqual(scopes, [['case-1', 'case-3'], ['case-1', 'case-3'], [], 0]);
  assert.deepEqual(await state(), expected);
  assert.deepEqual(errors, []);
});
