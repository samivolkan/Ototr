// Test only the isolated demo. Persist changes via the regular task save path.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Görev saati • takvim, düzenleme, gecikme, kaydetme ve saati kaldırma', async (t) => {
  const root = new URL('../../isler/gr8r/', import.meta.url);
  const { createServer } = createRequire(new URL('package.json', root))('vite');
  const previous = process.cwd();
  process.chdir(fileURLToPath(root));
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
  const page = await browser.newPage({
    viewport: { width: 1440, height: 980 },
    timezoneId: 'Europe/Istanbul',
    locale: 'tr-TR',
  });
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  await page.route('**/*', (r) => {
    if (!r.request().url().startsWith(url)) return r.abort();
    if (/functions\/v1|api\/workspace|rest\/v1/.test(r.request().url())) {
      errors.push('Unexpected API request');
      return r.abort();
    }
    return r.continue();
  });
  await page.clock.setFixedTime(new Date('2028-02-26T12:00:00+03:00'));
  await page.goto(url + '?demo=task#tasks');
  await page.locator('.sitem[data-r=tasks]').first().waitFor();
  await page.evaluate(async () => {
    const { A } = await import('/src/actions/actions.js');
    A.setViewMode({ dataset: { key: 'tasks', v: 'table' } });
    A.newTask();
  });
  const due = page.locator('.task-form [data-field=due]');
  const clock = page.locator('#task-due-time');
  const preset = (label) => page.locator('.task-date-presets button').filter({ hasText: label });
  const title = 'Saatli görev kontrolü';
  const row = page.locator('.task-table tr').filter({ hasText: title });
  const cell = row.locator('[data-field=due]');
  const saved = () =>
    page.evaluate(async (title) => {
      const { D, isOver } = await import('/src/core/store.js');
      const task = D().tasks.find((t) => t.title === title);
      return [task.due, task.dueTime, !!isOver(task)];
    }, title);
  await page.fill('#f-title', title);
  await page.locator('.task-form [data-field=start]').click();
  assert.equal(await clock.count(), 0);
  await page.keyboard.press('Escape');
  await due.click();
  assert.equal(await clock.inputValue(), '');
  await clock.fill('18:30');
  await page.locator('[data-a=popMonth][data-d="1"]').click();
  assert.equal(await clock.inputValue(), '18:30');
  await preset('Bugün').click();
  assert.match(await due.innerText(), /18:30/);
  await page.click('#f-submit');
  await cell.waitFor();
  assert.match(await cell.innerText(), /18:30/);
  assert.deepEqual(await saved(), ['2028-02-26', '18:30', false]);

  await cell.click();
  await clock.fill('10:01');
  await page.keyboard.press('Escape');
  assert.deepEqual(await saved(), ['2028-02-26', '18:30', false]);
  await cell.click();
  await clock.fill('11:59');
  await page.locator('[data-a=applyDueClock]').click();
  assert.deepEqual(await saved(), ['2028-02-26', '11:59', true]);
  await page.waitForFunction((title) => {
    const snap = JSON.parse(localStorage.getItem('ototr.isler.public-task-demo.v1'));
    return snap?.data?.tasks.find((t) => t.title === title)?.dueTime === '11:59';
  }, title);
  await page.reload();
  await cell.waitFor();
  assert.match(await cell.innerText(), /11:59/);
  assert.equal(await cell.locator('.task-due.late').count(), 1);
  assert.deepEqual(await saved(), ['2028-02-26', '11:59', true]);

  const id = await row.getAttribute('data-id');
  await page.evaluate(async (id) => {
    const { A } = await import('/src/actions/actions.js');
    A.editTask({ dataset: { id } });
  }, id);
  assert.match(await due.innerText(), /11:59/);
  await due.click();
  await clock.fill('12:01');
  await clock.press('Enter');
  await page.click('#f-submit');
  assert.deepEqual(await saved(), ['2028-02-26', '12:01', false]);
  await cell.click();
  await page.locator('[data-a=clearDueClock]').click();
  assert.deepEqual(await saved(), ['2028-02-26', null, false]);
  await cell.click();
  await clock.fill('00:00');
  await preset('Yarın').click();
  assert.deepEqual(await saved(), ['2028-02-27', '00:00', false]);
  await cell.click();
  await preset('Tarihi kaldır').click();
  assert.deepEqual(await saved(), [null, null, false]);
  assert.deepEqual(errors, []);
});
