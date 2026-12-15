// Exercise the same demo entry point as the published TASK2 bundle.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Şirket şeması • mobil dokunma, alt birim, dikey sıralama ve geri alma', async (t) => {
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
  const page = await browser.newPage({
    viewport: { width: 430, height: 932 },
    isMobile: true,
    hasTouch: true,
  });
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
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, point) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: point ? [{ ...point, id: 1 }] : [] });
  const drop = async () => {
    // Hold in the target zone before lifting so Chromium registers a drop without a fling.
    await page.waitForTimeout(330);
    await touch('touchEnd');
  };
  const card = (id) => page.locator(`.og-vertical .og-card[data-id="${id}"]`);
  const finance = card('finance');
  const franchise = card('franchise');
  const dialog = page.locator('#og-place');
  const undo = page.locator('[data-a=orgUndo]');
  const staff = async (id) => Number.parseInt(await card(id).locator('.og-meta > span').first().innerText(), 10);
  const children = async (id) => (await card(id).locator('.og-children').innerText()).trim();
  const order = () =>
    page.locator('.og-vertical .og-card').evaluateAll(async (cards) => {
      await Promise.all(cards.flatMap((el) => el.getAnimations().map((a) => a.finished)));
      return cards
        .filter((el) => ['finance', 'franchise', 'hr', 'reviews'].includes(el.dataset.id))
        .sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
        .map((el) => el.dataset.id);
    });

  await finance.locator('.og-handle').waitFor();
  const initial = await order();
  const staffTotal = await staff('hq');
  const staffBranch = await staff('franchise');
  assert.ok(initial.indexOf('finance') < initial.indexOf('franchise'));
  const checkCounts = async (nested = false) => {
    assert.equal(await children('hq'), nested ? '3 alt birim' : '4 alt birim');
    assert.equal(await children('franchise'), nested ? '4 alt birim' : '3 alt birim');
    assert.equal(await staff('franchise'), staffBranch + Number(nested));
    assert.equal(await staff('hq'), staffTotal);
  };
  const checkReset = async () => {
    assert.deepEqual(await order(), initial);
    await checkCounts();
    assert.equal(await undo.count(), 0);
    assert.equal(await dialog.count(), 0);
    assert.equal(await page.locator('#org-details').isVisible(), false);
    assert.equal(await page.locator('.og-dragging,.og-drag-hint,.og-drag-ghost,.og-drop-rail,[data-og-drop]').count(), 0);
  };

  // Keep x fixed over the middle of the target. Only the vertical position
  // should determine whether this touch nests the card or changes its order.
  const dragToCenter = async () => {
    const grip = await finance.locator('.og-handle').boundingBox();
    const target = await franchise.boundingBox();
    assert.ok(grip && target);
    const start = { x: grip.x + grip.width / 2, y: grip.y + grip.height / 2 };
    const x = target.x + target.width / 2;
    const y = target.y + target.height / 2;
    await touch('touchStart', start);
    for (let step = 1; step <= 8; step++) {
      await touch('touchMove', { x: start.x + (x - start.x) * step / 8, y: start.y + (y - start.y) * step / 8 });
    }
    const rail = page.locator('.og-vertical .og-drop-rail[data-zone=parent]');
    await rail.waitFor();
    const bounds = await rail.boundingBox();
    assert.ok(bounds.width < bounds.height && Math.abs(bounds.height - target.height) < 1);
    assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= page.viewportSize().width);
    assert.equal(await franchise.getAttribute('data-og-drop'), 'parent');
    assert.equal(await page.locator('.og-drag-hint').textContent(), 'Franchise · Alt birim yap');
    assert.equal(await page.locator('.og-drag-ghost').isVisible(), false);
    assert.equal(await dialog.count(), 0);
    return { x, y: target.y + target.height * 0.9 };
  };

  await checkReset();
  await dragToCenter();
  await touch('touchCancel');
  await checkReset();

  await dragToCenter();
  await drop();
  await dialog.waitFor();
  assert.equal(await dialog.locator('[name=parentId]').inputValue(), 'franchise');
  await checkCounts();
  await dialog.locator('[type=submit]').tap();
  await dialog.waitFor({ state: 'detached' });
  await order();
  await checkCounts(true);
  assert.ok((await finance.boundingBox()).x > (await franchise.boundingBox()).x, 'Alt birim sağa girintili olmalı.');
  await undo.tap();
  await checkReset();

  const lowerEdge = await dragToCenter();
  await touch('touchMove', lowerEdge);
  await page.locator('.og-vertical .og-drop-rail[data-zone=after]').waitFor();
  assert.equal(await franchise.getAttribute('data-og-drop'), 'after');
  assert.equal(await page.locator('.og-drag-hint').textContent(), 'Franchise · Arkasına taşı');
  await drop();
  await undo.waitFor();
  assert.equal(await dialog.count(), 0);
  const expected = initial.filter((id) => id !== 'finance');
  expected.splice(expected.indexOf('franchise') + 1, 0, 'finance');
  assert.deepEqual(await order(), expected);
  await checkCounts();
  assert.equal((await finance.boundingBox()).x, (await franchise.boundingBox()).x);
  await undo.tap();
  await checkReset();
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
});
