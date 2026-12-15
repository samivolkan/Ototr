// Local TASK2 fixture only. Uses a fixed calendar date and no ERP account.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('TASK2 • tarih seçimi, takvim sınırları ve görev formu', async t => {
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 980 }, timezoneId: 'Europe/Istanbul' });
  page.setDefaultTimeout(6000);
  await page.route('**/*', r => r.request().url().startsWith(url) ? r.continue() : r.abort());
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  await page.clock.setFixedTime(new Date('2028-02-26T12:00:00+03:00'));
  await page.goto(url + '?demo=task');
  await page.locator('.sitem[data-r="tasks"]').first().waitFor();
  // The document observer must ignore both injected CSS and translated subtrees.
  const translated = await page.evaluate(async () => {
    const el = document.createElement('section');
    el.innerHTML = '<style>.task-check { display: grid; }</style><span translate="no"><b title="Task">Task</b></span><i>Task</i>';
    document.body.append(el);
    await Promise.resolve();
    el.querySelector('b').append(' Task');
    await Promise.resolve();
    const result = [el.querySelector('style').textContent, el.querySelector('b').title,
      el.querySelector('b').textContent, el.querySelector('i').textContent];
    el.remove();
    return result;
  });
  assert.deepEqual(translated, ['.task-check { display: grid; }', 'Task', 'Task Task', 'Görev']);
  await page.evaluate(async () => {
    const { S } = await import('/src/core/store.js');
    S.prefs.weekStart = 1;
    const { A } = await import('/src/actions/actions.js');
    A.newTask();
  });
  const popup = page.locator('.task-date-pop');
  const due = page.locator('.task-form [data-field="due"]');
  const start = page.locator('.task-form [data-field="start"]');
  const getDate = field => page.evaluate(async field => (await import('/src/core/store.js')).S.ui.form[field], field);
  const choice = label => popup.locator('.task-date-presets button').filter({ hasText: label });
  await page.fill('#f-title', 'Takvim denemesi');
  assert.equal(await page.locator('.task-form-main').evaluate(el => getComputedStyle(el).display), 'grid');
  await due.click();
  assert.equal(await popup.evaluate(el => getComputedStyle(el).display), 'grid');
  assert.deepEqual(await popup.locator('.task-date-grid span').allTextContents(), ['Pzt','Sal','Çar','Per','Cum','Cmt','Paz']);
  assert.equal(await popup.locator('.task-date-grid button').count(), 42);
  for (const [label, expected] of [
    ['Bugün','2028-02-26'], ['Yarın','2028-02-27'], ['Gelecek cuma','2028-03-03'],
    ['Gelecek pazartesi','2028-02-28'], ['Bir hafta sonra','2028-03-04'],
    ['İki hafta sonra','2028-03-11'], ['Ay sonu','2028-02-29'],
  ]) assert.equal(await choice(label).getAttribute('data-v'), expected);
  await choice('Bugün').focus();
  await page.keyboard.press('Tab');
  assert.ok(await choice('Yarın').evaluate(el => el === document.activeElement));
  await choice('Ay sonu').click();
  assert.equal(await getDate('due'), '2028-02-29');
  await due.click();
  assert.equal(await popup.locator('[aria-pressed="true"]').getAttribute('data-v'), '2028-02-29');
  await popup.locator('[data-d="1"]').click();
  assert.equal(await popup.locator('.task-date-calendar b').innerText(), 'Mart 2028');
  await popup.locator('[data-d="-1"]').click();
  await popup.locator('.task-date-grid [data-v="2028-02-28"]').click();
  assert.equal(await getDate('due'), '2028-02-28');
  await due.click();
  await choice('Tarihi kaldır').click();
  assert.equal(await getDate('due'), null);
  await due.click();
  await choice('Yarın').click();
  await start.click();
  await choice('Bir hafta sonra').click();
  assert.equal(await getDate('start'), '2028-03-04');
  for (const [width, height] of [[1440,980], [520,640], [390,820], [320,480]]) {
    await page.setViewportSize({width, height});
    await due.click();
    await popup.waitFor();
    await popup.evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));
    const rect = await popup.boundingBox();
    assert.ok(rect.x >= 0 && rect.y >= 0 && rect.x + rect.width <= width && rect.y + rect.height <= height, JSON.stringify(rect));
    assert.ok(await popup.evaluate(el => el.scrollWidth <= el.clientWidth));
    const columns = await popup.evaluate(el => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(columns, width > 490 ? 2 : 1);
    await page.keyboard.press('Escape');
    await popup.waitFor({ state: 'detached' });
    assert.equal(await getDate('due'), '2028-02-27');
  }
  await page.setViewportSize({width:1440,height:980});
  await page.click('#f-submit');
  const dates = await page.evaluate(async () => {
    const { S } = await import('/src/core/store.js');
    const { start, due } = S.data.tasks.find(x => x.title === 'Takvim denemesi');
    return [start, due];
  });
  assert.deepEqual(dates, ['2028-02-27', '2028-02-27']);
  assert.deepEqual(errors, []);
});
