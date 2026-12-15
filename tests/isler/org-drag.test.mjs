// Exercise the same demo entry point as the published TASK2 bundle.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Şirket şeması • sürükleme, üst birim seçimi, geri alma ve klavye', async (t) => {
  const root = new URL('../../isler/gr8r/', import.meta.url);
  const { createServer } = createRequire(new URL('package.json', root))('vite');
  const previousCwd = process.cwd();
  process.chdir(fileURLToPath(root));
  t.after(() => process.chdir(previousCwd));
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
  page.setDefaultTimeout(6000);
  const errors = [],
    requests = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => {
    const path = route.request().url();
    if (/functions\/v1|rest\/v1|api\/workspace/.test(path)) requests.push(path);
    return path.startsWith(url) ? route.continue() : route.abort();
  });
  await page.goto(url + '?demo=task#organization');
  await page.waitForSelector('.og-card[data-id="hq"]');
  const card = (id) => page.locator(`.og-card[data-id="${id}"]`);
  const handle = (id) => card(id).locator('.og-handle');
  const dialog = page.locator('#og-place');
  const undo = page.locator('[data-a=orgUndo]');
  const redo = page.locator('[data-a=orgRedo]');
  const sequence = () =>
    page.locator('.og-card').evaluateAll(async (cards) => {
      await Promise.all(cards.flatMap((el) => el.getAnimations().map((a) => a.finished)));
      return cards
        .filter((el) => ['finance', 'franchise', 'reviews', 'hr'].includes(el.dataset.id))
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        .map((el) => el.dataset.id);
    });
  const childLabel = async (id) => (await card(id).locator('.og-children').innerText()).trim();
  const quiet = async () => {
    assert.equal(await dialog.count(), 0, 'Bırakma sonrasında tutamaç menüsü açılmamalı.');
    assert.equal(await page.locator('.og-drag-ghost,.og-drag-hint,[data-og-drop],.og-drag-source,.og-dragging').count(), 0);
    assert.equal(await page.locator('#org-details').isVisible(), false);
  };
  const drag = async (from, to, mode, cancel = false) => {
    const grip = await handle(from).boundingBox();
    const target = await card(to).boundingBox();
    assert.ok(grip && target, 'Kaynak ve hedef görünür olmalı');
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 12 });
    await page.locator(`.og-card[data-id="${to}"][data-og-drop="${mode}"]`).waitFor();
    await page.locator('.og-drag-ghost').waitFor();
    assert.ok(await page.locator('.og-drag-hint').innerText());
    if (cancel) {
      await page.keyboard.press('Escape');
      await page.locator('.og-drag-ghost').waitFor({ state: 'detached' });
    }
    await page.mouse.up();
  };

  await handle('finance').waitFor();
  assert.equal(await handle('hq').count(), 0);
  const original = await sequence();
  assert.ok(original.indexOf('finance') < original.indexOf('hr'));
  const reordered = original.filter((id) => id !== 'finance');
  reordered.splice(reordered.indexOf('hr') + 1, 0, 'finance');
  await drag('finance', 'hr', 'after');
  await undo.waitFor();
  await quiet();
  assert.deepEqual(await sequence(), reordered);
  await undo.click();
  assert.deepEqual(await sequence(), original);
  await redo.click();
  assert.deepEqual(await sequence(), reordered);
  await page.reload();
  await handle('finance').waitFor();
  assert.deepEqual(await sequence(), reordered);

  await drag('finance', 'hr', 'before', true);
  await quiet();
  assert.deepEqual(await sequence(), reordered);
  assert.equal(await undo.count(), 0);
  await drag('franchise', 'nilufer', 'blocked');
  await quiet();
  assert.equal(await undo.count(), 0);
  const previous = await Promise.all(['franchise', 'hr'].map(childLabel));
  assert.match(previous[0], /3 alt birim/);
  await drag('nilufer', 'hr', 'parent');
  await dialog.waitFor();
  assert.equal(await dialog.locator('[name=parentId]').inputValue(), 'hr');
  assert.deepEqual(await Promise.all(['franchise', 'hr'].map(childLabel)), previous, 'Üst birim onaydan önce değişmemeli.');
  await dialog.locator('[type=submit]').click();
  await dialog.waitFor({ state: 'detached' });
  await quiet();
  const changed = await Promise.all(['franchise', 'hr'].map(childLabel));
  assert.match(changed[0], /2 alt birim/);
  assert.match(changed[1], /1 alt birim/);
  await undo.click();
  assert.deepEqual(await Promise.all(['franchise', 'hr'].map(childLabel)), previous);
  await redo.click();
  assert.deepEqual(await Promise.all(['franchise', 'hr'].map(childLabel)), changed);
  await page.reload();
  await handle('nilufer').waitFor();
  assert.deepEqual(await Promise.all(['franchise', 'hr'].map(childLabel)), changed);

  await handle('finance').focus();
  await page.keyboard.press('Enter');
  await dialog.waitFor();
  assert.equal(await dialog.locator('#op-place-title').innerText(), 'Kartı taşı');
  await dialog.locator('[data-place=left]').press('Enter');
  await dialog.waitFor({ state: 'detached' });
  const byKeyboard = await sequence();
  assert.ok(byKeyboard.indexOf('finance') < byKeyboard.indexOf('hr'));
  await undo.click();
  assert.deepEqual(await sequence(), reordered);
  await handle('hr').press('Enter');
  await dialog.waitFor();
  assert.equal(await dialog.locator('[name=parentId] option[value=nilufer]').count(), 0);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await quiet();
  await card('nilufer').locator('.og-name').click();
  const row = page.locator('[data-og-staff][data-id=demo-tech-nilufer]');
  await row.dragTo(card('finance'));
  const assignment = page.locator('#org-assignment');
  await assignment.waitFor();
  assert.equal(await assignment.locator('[name=unitId]').inputValue(), 'finance');
  assert.equal(await assignment.locator('[name=personId]').inputValue(), 'demo-tech-nilufer');
  await assignment.locator('.oa-save').click();
  await row.waitFor();
  assert.match(await card('finance').innerText(), /2 çalışan/);
  await page.reload();
  await card('finance').waitFor();
  assert.match(await card('finance').innerText(), /2 çalışan/);
  await page.locator('.og-right .og-people').click();
  await page.locator('[data-od-filter=unit]').selectOption('finance');
  assert.equal(await page.locator('[data-od-select]').count(), 2);
  await page.locator('[data-od-all]').check();
  await page.locator('[data-od=grid]').click();
  assert.equal(await page.locator('[data-od-select]:checked').count(), 2);
  await page.locator('[data-od=unselect]').click();
  assert.equal(await page.locator('[data-od-select]:checked').count(), 0);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
});
