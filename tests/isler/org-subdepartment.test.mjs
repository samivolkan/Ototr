// Exercise the same demo entry point as the published TASK2 bundle.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Şirket şeması • alt birim denemesi, merkez ve kenar hedefleri, döngü ve aynı yönetici', async (t) => {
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
  await page.goto(url + '?demo=task&altBirim=dene#organization');
  const card = (id) => page.locator(`.og-card[data-id="${id}"]`);
  const handle = (id) => card(id).locator('.og-handle');
  const dialog = page.locator('#og-place');
  const undo = page.locator('[data-a=orgUndo]');
  const redo = page.locator('[data-a=orgRedo]');
  const rail = page.locator('.og-drop-rail');
  const hint = page.locator('.og-drag-hint');
  const staff = (id) => card(id).locator('.og-meta > span').first().innerText();
  const count = async (id) => (await card(id).locator('.og-children').innerText()).trim();
  const sequence = () =>
    page.locator('.og-card').evaluateAll(async (cards) => {
      await Promise.all(cards.flatMap((el) => el.getAnimations().map((a) => a.finished)));
      return cards
        .filter((el) => ['finance', 'franchise', 'hr', 'reviews'].includes(el.dataset.id))
        .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
        .map((el) => el.dataset.id);
    });
  const quiet = async () => {
    assert.equal(await dialog.count(), 0);
    assert.equal(await page.locator('#org-details').isVisible(), false);
    assert.equal(
      await page.locator('.og-drag-ghost,.og-drag-hint,.og-drop-rail,[data-og-drop],.og-drag-source,.og-dragging').count(),
      0,
      'Sürükleme bittiğinde tüm işaretler temizlenmeli.',
    );
  };
  const aim = async (from, to, mode, fraction = 0.5) => {
    const grip = await handle(from).boundingBox();
    const target = await card(to).boundingBox();
    assert.ok(grip && target);
    await page.mouse.move(grip.x + grip.width / 2, grip.y + grip.height / 2);
    await page.mouse.down();
    await page.mouse.move(target.x + target.width * fraction, target.y + target.height / 2, { steps: 12 });
    await page.locator(`.og-card[data-id="${to}"][data-og-drop="${mode}"]`).waitFor();
    assert.equal(await hint.getAttribute('data-mode'), ['before', 'after'].includes(mode) ? 'reorder' : mode);
    if (mode === 'blocked') {
      assert.equal(await rail.isVisible(), false);
      return;
    }
    assert.ok(await rail.isVisible());
    assert.equal(await rail.getAttribute('data-zone'), mode);
    assert.equal(await rail.locator('i').count(), 3);
    assert.equal(await page.locator('.og-drag-ghost').isVisible(), false, 'İpucu hedef kartı örtmemeli.');
    const label = { parent: 'Alt birim yap', before: 'Önüne taşı', after: 'Arkasına taşı' };
    assert.equal(await hint.textContent(), `İnsan Kaynakları · ${label[mode]}`);
  };
  const dropOnHR = async (id, hold = false) => {
    await aim(id, 'hr', 'parent');
    if (hold) {
      // Holding the pointer still must neither revert to sorting nor open a dialog.
      await page.waitForTimeout(650);
      assert.equal(await card('hr').getAttribute('data-og-drop'), 'parent');
      assert.equal(await rail.getAttribute('data-zone'), 'parent');
      assert.equal(await dialog.count(), 0);
    }
    await page.mouse.up();
    await dialog.waitFor();
    assert.equal(await dialog.locator('#op-place-title').innerText(), 'Üst birimi değiştir');
    assert.equal(await dialog.locator('.op-pair > span').innerText(), 'OTOTR Genel Merkez');
    assert.equal(await dialog.locator('[name=parentId]').inputValue(), 'hr');
  };
  const close = async (approve) => {
    await dialog.locator(approve ? '[type=submit]' : 'footer [data-place=close]').click();
    await dialog.waitFor({ state: 'detached' });
    await quiet();
  };
  await handle('finance').waitFor();
  const original = await sequence();
  const total = await staff('hq');
  const check = async (hq, hr, employees) => {
    assert.equal(await count('hq'), `${hq} alt birim`);
    assert.equal(await count('hr'), hr ? `${hr} alt birim` : 'Alt birim yok');
    assert.equal(await staff('hr'), `${employees} çalışan`);
    assert.equal(await staff('hq'), total, 'Aynı kişi iki birimde görevli olsa bile bir kez sayılmalı.');
  };
  await check(4, 0, 1);

  await aim('finance', 'hr', 'parent');
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await quiet();
  assert.deepEqual(await sequence(), original);
  assert.equal(await undo.count(), 0);

  await dropOnHR('finance');
  assert.equal(await dialog.locator('.op-impact b').innerText(), '1 birim · 1 çalışan · 1 açık görev');
  await check(4, 0, 1);
  await close(false);
  await check(4, 0, 1);
  assert.deepEqual(await sequence(), original);
  assert.equal(await undo.count(), 0);

  // The edges change the order only. All other siblings keep their relative positions.
  for (const [side, fraction] of [['after', 0.9], ['before', 0.1]]) {
    const expected = original.filter((id) => id !== 'finance');
    expected.splice(expected.indexOf('hr') + Number(side === 'after'), 0, 'finance');
    await aim('finance', 'hr', side, fraction);
    await page.mouse.up();
    await undo.waitFor();
    await quiet();
    assert.deepEqual(await sequence(), expected);
    await check(4, 0, 1);
    await undo.click();
    assert.deepEqual(await sequence(), original);
  }

  await dropOnHR('finance', true);
  await close(true);
  await check(3, 1, 2);
  assert.equal(await redo.count(), 0);
  await undo.click();
  await check(4, 0, 1);
  assert.deepEqual(await sequence(), original);
  await redo.click();
  await check(3, 1, 2);
  await page.reload();
  await handle('finance').waitFor();
  await check(3, 1, 2);

  for (const [from, to, message] of [
    ['hr', 'finance', 'Kendi alt birimine taşınamaz'],
    ['finance', 'hr', 'Zaten bu birime bağlı'],
  ]) {
    await aim(from, to, 'blocked');
    assert.equal(await hint.textContent(), message);
    await page.mouse.up();
    await quiet();
    assert.equal(await undo.count(), 0);
    await check(3, 1, 2);
  }
  await handle('hr').press('Enter');
  await dialog.waitFor();
  assert.equal(await dialog.locator('[name=parentId] option[value=finance]').count(), 0);
  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'detached' });

  // Employee identity can be shared. The dragged department is identified by its own ID.
  await page.locator('.og-add[data-a=orgAdd]').click();
  const edit = page.locator('#org-edit');
  await edit.locator('[name=name]').fill('Eğitim ve Gelişim');
  await edit.locator('[name=parentId]').selectOption('hq');
  await edit.locator('[name=leadId]').selectOption('demo-hr');
  await edit.locator('.oe-save').click();
  await page.locator('[data-a=orgTop]').click();
  await page.locator('[data-a=orgHome]').click();
  const created = await page.locator('.og-card[data-id^="demo-dept-"]').getAttribute('data-id');
  assert.ok(created);
  for (const id of ['hr', created]) assert.equal(await card(id).locator('.og-lead').getAttribute('data-id'), 'demo-hr');
  await check(4, 1, 2);
  await dropOnHR(created);
  await close(true);
  await check(3, 2, 2);
  await page.reload();
  await handle(created).waitFor();
  await check(3, 2, 2);
  await card('hr').locator('[data-a=orgFold]').click();
  assert.equal(await card(created).count(), 0);
  assert.equal(await card('finance').count(), 0);
  await card('hr').locator('[data-a=orgFold]').click();
  await handle(created).waitFor();
  await handle('finance').waitFor();
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
});
