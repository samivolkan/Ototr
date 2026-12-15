import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Şirket şeması • kartın altındaki artı, açık ve kapalı panel, katlanmış birim ve mobil dokunma', async (t) => {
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
  const errors = [];
  const open = async (options) => {
    const page = await browser.newPage(options);
    page.setDefaultTimeout(6000);
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route('**/*', (route) => {
      const path = route.request().url();
      if (/functions\/v1|rest\/v1|api\/workspace/.test(path)) errors.push(path);
      return path.startsWith(url) ? route.continue() : route.abort();
    });
    await page.goto(url + '?demo=task&v=5#organization');
    return page;
  };
  const page = await open({ viewport: { width: 1920, height: 895 } });
  const panel = page.locator('#org-details');
  const edit = page.locator('#org-edit');
  const card = (id) => page.locator(`.og-card[data-id="${id}"]`);
  const add = async (parentId, name, managerId) => {
    await edit.waitFor();
    assert.equal(await edit.locator('[name=parentId]').inputValue(), parentId);
    await edit.locator('[name=name]').fill(name);
    await edit.locator('[name=leadId]').selectOption(managerId);
    await edit.locator('.oe-save').click();
    await edit.waitFor({ state: 'detached' });
    assert.equal(await panel.locator('h2').innerText(), name);
    const id = await panel.locator('.og-add-sub').getAttribute('data-id');
    assert.equal(await card(id).locator('.og-name b').innerText(), name);
    return id;
  };
  const clickPlus = async (id) => {
    const target = card(id);
    const plus = target.locator('.og-insert');
    // Traverse the gap below the card as a user would. A direct locator.click()
    // can skip the gap and falsely pass even if the button disappears on mouseleave.
    await target.locator('.og-children').hover();
    const box = await plus.boundingBox();
    assert.ok(box);
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y, { steps: 38 });
    assert.equal(
      await plus.evaluate((button) => {
        const r = button.getBoundingClientRect();
        return button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
      }),
      true,
      'İmleç karttan artıya geçerken düğme tıklanabilir kalmalı.',
    );
    await page.mouse.click(x, y);
    await edit.waitFor();
    assert.equal(await edit.locator('[name=parentId]').inputValue(), id);
  };
  await card('finance').locator('.og-name').click();
  await panel.locator('.og-add-sub').click();
  const campaign = await add('finance', 'Kampanya', 'demo-hr');
  await panel.locator('.og-add-sub').click();
  const linkedIn = await add(campaign, 'LinkedIn', 'demo-complaints');
  assert.ok(await panel.isVisible());
  await clickPlus(linkedIn);
  const events = await add(linkedIn, 'Etkinlikler', 'demo-finance');
  await page.reload();
  await card(events).waitFor();
  assert.equal(await card(linkedIn).locator('.og-children').innerText(), '1 alt birim');
  assert.ok(!(await panel.isVisible()));
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.locator('[data-a=orgHome]').click();
  await clickPlus('hr');
  const hiring = await add('hr', 'İşe Alım', 'demo-hr');
  await panel.locator('[data-a=orgTop]').click();
  await card('hr').locator('[data-a=orgFold]').click();
  await card(hiring).waitFor({ state: 'detached' });
  await clickPlus('hr');
  const training = await add('hr', 'Eğitim', 'demo-finance');
  assert.equal(await card('hr').locator('.og-children').innerText(), '2 alt birim');
  await page.reload();
  for (const id of [campaign, linkedIn, events, hiring, training]) await card(id).waitFor();
  await card(linkedIn).locator('[data-a=orgFold]').click();
  assert.equal(await card(events).count(), 0);
  assert.equal(await card(training).count(), 1);
  const mobile = await open({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const plus = mobile.locator('.og-vertical .og-card[data-id=finance] .og-insert');
  await plus.tap();
  const dialog = mobile.locator('#org-edit');
  await dialog.waitFor();
  assert.equal(await dialog.locator('[name=parentId]').inputValue(), 'finance');
  await dialog.locator('footer [data-close]').tap();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(await mobile.locator('.og-card').count(), 9);
  assert.deepEqual(errors, []);
});
