import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Verimlilik • görünür kapsam, gecikme, proje ve duruma göre listeye dönüş', async (t) => {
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

  await page.goto(url + '?demo=task#tasks');
  const query = page.locator('#vq-tasks');
  const trigger = page.locator('[data-a=hubEfficiency]');
  const report = page.locator('#task-efficiency');
  await query.waitFor();
  const [first, second] = await page.evaluate(async () => {
    const { D } = await import('/src/core/store.js');
    const { dOff } = await import('/src/core/utils.js');
    const projects = D().projects.slice(0, 2);
    const [first, second] = projects.map((p) => p.id);
    projects[0].name = 'Merkez <b>Ekibi</b>';
    const template = D().tasks[0];
    const add = (i, project, status, day, archived = false) =>
      D().tasks.push({
        ...template,
        project,
        id: 'te' + i,
        key: 'TE-' + i,
        title: 'Kapsamtest ' + i,
        status,
        due: dOff(day),
        archived,
      });
    add(1, first, 'review', -1);
    add(2, first, 'todo', -2);
    add(3, second, 'done', -1);
    add(4, second, 'progress', 2);
    add(5, first, 'done', -1, true);
    const archived = D().projects[2];
    archived.archived = true;
    add(6, archived.id, 'done', -1);
    return [first, second];
  });
  await query.fill('Kapsamtest');
  assert.equal(await trigger.locator('b').innerText(), '%25');
  await trigger.press('Enter');
  await report.locator('.te-close:focus').waitFor();
  assert.equal(await report.locator('.te-total b').innerText(), '%25');
  // Gecikmiş bir inceleme her iki sayaçta görünür. Tamamlanmış görev gecikmiş sayılmaz.
  assert.deepEqual(await report.locator('.te-counts b').allTextContents(), ['3', '2', '1', '1']);
  const rows = report.locator('.te-project');
  assert.equal(await rows.count(), 2);
  assert.equal(await rows.first().getAttribute('data-te-project'), first);
  assert.equal(await rows.first().locator('b').innerText(), 'Merkez <b>Ekibi</b>');
  await report.locator('select').selectOption('rate');
  assert.equal(await rows.first().getAttribute('data-te-project'), second);
  await page.keyboard.press('Escape');
  await report.waitFor({ state: 'detached' });
  assert.ok(await trigger.evaluate((el) => el === document.activeElement));
  await trigger.click();
  await report.locator('.te-counts [data-te-status=late]').click();
  await report.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.th-head [data-a=hubMenu][data-k=status]').getAttribute('data-id'), 'late');
  assert.equal(await query.inputValue(), 'Kapsamtest');
  assert.equal(await page.locator('.task-table tr[data-id]').count(), 2);
  // Hızlı durum süzgeci paydadan tamamlanan işleri çıkarmamalı.
  assert.equal(await trigger.locator('b').innerText(), '%25');
  await trigger.click();
  await report.locator(`[data-te-project="${second}"][data-te-status=done]`).click();
  await report.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.th-head [data-a=hubMenu][data-k=project]').getAttribute('data-id'), second);
  assert.equal(await page.locator('.th-head [data-a=hubMenu][data-k=status]').getAttribute('data-id'), 'done');
  assert.equal(await page.locator('.task-table tr[data-id]').getAttribute('data-id'), 'te3');
  assert.equal(await trigger.locator('b').innerText(), '%50');
  await page.setViewportSize({ width: 320, height: 670 });
  await trigger.click();
  assert.equal(await report.evaluate((el) => el.scrollWidth - el.clientWidth), 0);
  await report.locator('.te-counts [data-te-status=open]').click();
  await report.waitFor({ state: 'detached' });
  assert.equal(await page.locator('.th-head [data-a=hubMenu][data-k=project]').getAttribute('data-id'), second);
  assert.equal(await query.inputValue(), 'Kapsamtest');
  await query.fill('Kapsamtest99999');
  await trigger.click();
  assert.equal(await report.locator('.te-empty').count(), 1);
  assert.equal(await report.locator('.te-total, .te-counts, .te-project').count(), 0);
  await report.locator('.te-close').click();
  // Şube çalışanı kendi birimindeki görevini görür. Başka bir proje veya kişi toplama dahil edilmez.
  await report.waitFor({ state: 'detached' });
  await page.setViewportSize({ width: 1366, height: 768 });
  const branch = await page.evaluate(async () => {
    const { D } = await import('/src/core/store.js');
    const branch = D().projects.find((p) => p.members.includes('demo-worker')).id;
    const add = (key, project, assignee, status) =>
      D().tasks.push({ ...D().tasks[0], key, id: key, title: 'Birimtest ' + key, project, assignee, status });
    add('TE-7', branch, 'demo-worker', 'done');
    add('TE-8', branch, 'demo-viewer', 'todo');
    add('TE-9', D().projects[0].id, 'demo-worker', 'todo');
    return branch;
  });
  await page.selectOption('#demo-persona', 'demo-worker');
  await page.locator('#vq-mytasks').fill('Birimtest');
  await trigger.click();
  assert.equal(await report.locator('.te-total b').innerText(), '%100');
  assert.equal(await rows.getAttribute('data-te-project'), branch);
  assert.deepEqual(await report.locator('.te-counts b').allTextContents(), ['0', '0', '0', '1']);
  await report.locator('.te-close').click();
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
});
