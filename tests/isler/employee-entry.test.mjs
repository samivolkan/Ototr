import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Çalışan kartı • görev, sorumlu seçimi, yorum, mobil ve üye listesi', async (t) => {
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
  const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, hasTouch: true });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const address = route.request().url();
    if (/functions\/v1|rest\/v1|api\/workspace/.test(address)) errors.push('Unexpected data request');
    return address.startsWith(url) ? route.continue() : route.abort();
  });

  const card = page.locator('#employee-card');
  const drawer = page.locator('.drawer');
  const picker = page.locator('.assignment-pop');
  const checkCard = async (button, input = 'click') => {
    const id = await button.getAttribute('data-id');
    assert.ok(id);
    assert.equal(await button.evaluate((el) => el.tagName === 'BUTTON' && !el.closest('button button')), true);
    if (input === 'tap') await button.tap();
    else if (input === 'click') await button.click();
    else await button.press(input);
    await card.locator('.ep-close:focus').waitFor();
    assert.equal(await card.getAttribute('data-person'), id);
    assert.equal(await picker.count(), 0);
    await page.keyboard.press('Escape');
    await card.waitFor({ state: 'detached' });
    assert.equal(await button.evaluate((el) => el === document.activeElement), true, 'Odak aynı kişi düğmesine dönmeli');
  };
  const checkPicker = async (button) => {
    await button.click();
    await picker.waitFor();
    assert.equal(await card.count(), 0);
    await page.keyboard.press('Escape');
    await picker.waitFor({ state: 'detached' });
    assert.equal(await button.evaluate((el) => el === document.activeElement), true);
  };

  await page.goto(url + '?demo=task#tasks');
  await page.locator('[data-a=setViewMode][data-v=table]').click();
  const row = page.locator('.task-table tr[data-id="ornek-gorev-1"]');
  const creator = row.locator('[data-key^="table:creator:"]');
  const assignee = row.locator('.task-assignee [data-a=employeeCard]');
  const edit = row.locator('[data-pop=assignee]');
  // The seed deliberately has the same person in both columns.
  const initial = await assignee.getAttribute('data-id');
  assert.equal(await creator.getAttribute('data-id'), initial);
  await checkCard(creator, 'Enter');
  await checkCard(assignee, 'Space');
  assert.equal(await drawer.count(), 0);
  await checkPicker(edit);
  await edit.click();
  await picker.locator('[data-a=popPick][data-v=""]').click();
  assert.equal(await assignee.count(), 0);
  assert.match(await edit.innerText(), /Atanmamış/);
  await edit.click();
  await picker.locator(`[data-a=popPick][data-v="${initial}"]`).click();
  assert.equal(await assignee.getAttribute('data-id'), initial);

  await row.locator('.task-title').click();
  await checkCard(drawer.locator('.kv .task-assignee [data-a=employeeCard]'));
  await checkCard(drawer.locator('[data-key^="drawer:creator:"]'));
  await checkPicker(drawer.locator('.kv [data-pop=assignee]'));
  await drawer.locator('#d-cmt').fill('Görev kontrolü');
  await drawer.locator('[data-a=postComment]').click();
  await drawer.locator('#d-cmt').fill('Kaydedilmemiş yorum');
  await checkCard(drawer.locator('.cmt [data-a=employeeCard]'));
  assert.equal(await drawer.locator('#d-cmt').inputValue(), 'Kaydedilmemiş yorum');
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'detached' });

  await page.setViewportSize({ width: 390, height: 844 });
  const mobile = page.locator('.task-mobile-card').first();
  await checkCard(mobile.locator('[data-key^="mobile:creator:"]'), 'tap');
  await checkCard(mobile.locator('.task-assignee [data-a=employeeCard]'), 'tap');
  await checkPicker(mobile.locator('[data-pop=assignee]'));
  assert.equal(await drawer.count(), 0);
  await mobile.locator('.task-mobile-open').tap();
  await drawer.waitFor();
  await page.keyboard.press('Escape');
  await drawer.waitFor({ state: 'detached' });

  await page.keyboard.press('g');
  await page.keyboard.press('m');
  const member = page.locator('.demo-roster .member-identity').first();
  const person = member.locator('[data-a=employeeCard]');
  const name = await person.locator('b').innerText();
  await checkCard(person, 'tap');
  await member.locator('[data-a=go][data-r=member]').tap();
  await page.locator('.stats').waitFor();
  assert.equal(await page.locator('#main-content h1').innerText(), name);
  assert.deepEqual(errors, []);
});
