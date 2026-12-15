// Exercise the same demo entry point as the published TASK2 bundle.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

test('Organizasyon → kişi → görev → tablo, rol değişimi ve mobil gezinme', async (t) => {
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
  const click = (action, id) =>
    page
      .locator('[data-a="' + action + '"]' + (id ? '[data-id="' + id + '"]' : ''))
      .first()
      .click();
  const panel = page.locator('#org-details');
  const cards = page.locator('.og-card[data-id]');
  const branch = page.locator('.og-card[data-id="branch"]');
  const zoom = async () => {
    const value = await page.locator('.og-pct').innerText();
    assert.match(value, /%/);
    return Number(value.replace(/[^0-9.]/g, ''));
  };
  const view = async (name) => {
    const tab = page.locator(`.og-head [data-a=orgView][data-id="${name}"]`);
    await tab.click();
    assert.equal(await tab.getAttribute('aria-pressed'), 'true');
  };
  const theme = () =>
    page.locator('.th-head').evaluate((el) => {
      const style = (node) => getComputedStyle(node);
      return [
        style(el).backgroundImage,
        style(el.querySelector('h1')).fontSize,
        style(el.querySelector('.th-create')).backgroundColor,
        style(document.querySelector('.side')).width,
        style(document.querySelector('.topbar')).height,
        style(document.querySelector('.demo-persona')).height,
      ];
    });
  const orgTheme = await theme();
  assert.ok(await page.locator('.topbar').isVisible());
  const normalWidth = (await page.locator('.og-board').boundingBox()).width;
  await click('toggleSide');
  const collapsedWidth = (await page.locator('.og-board').boundingBox()).width;
  assert.ok(collapsedWidth > normalWidth);
  await click('orgExpand');
  assert.equal(await page.locator('.side').isVisible(), false);
  assert.ok((await page.locator('.og-board').boundingBox()).width > collapsedWidth);
  await page.keyboard.press('Escape');
  assert.equal((await page.locator('.og-board').boundingBox()).width, collapsedWidth);
  await click('toggleSide');
  assert.deepEqual(await theme(), orgTheme);
  const box = await page.locator('.og-board').boundingBox();
  assert.ok((await page.locator('.og-dock').boundingBox()).y >= box.y + box.height - 1);
  const search = page.locator('#org-search');
  assert.equal(await cards.count(), 9);
  assert.equal(await panel.isVisible(), false);
  assert.equal(await search.isVisible(), false);
  await branch.waitFor();
  await click('orgFold', 'franchise');
  await branch.waitFor({ state: 'hidden' });
  await click('orgFold', 'franchise');
  await branch.waitFor();
  assert.equal(await cards.count(), 9);
  const originalZoom = await zoom();
  await click('orgZoom', 'in');
  const enlarged = await zoom();
  assert.ok(enlarged > originalZoom);
  await click('orgZoom', 'out');
  assert.ok((await zoom()) < enlarged);
  await click('orgZoom', 'out');
  assert.ok((await zoom()) < originalZoom);
  await click('orgHome');
  assert.equal(await zoom(), originalZoom);
  await click('orgSelect', 'hq');
  await panel.waitFor();
  assert.equal(await panel.locator('.og-person').count(), 13);
  await page.keyboard.press('Control+k');
  await page.locator('.palette').waitFor();
  await page.keyboard.press('Escape');
  assert.ok(await panel.isVisible());
  await click('orgTop');
  await panel.waitFor({ state: 'hidden' });
  // The local chart editor cannot grant team or project access.
  await click('orgMore', 'franchise');
  await click('orgEdit', 'franchise');
  const editor = page.locator('#org-edit');
  assert.equal(await editor.locator('[name=parentId] option[value=branch]').count(), 0);
  await editor.locator('[name=name]').fill('Saha ve Franchise');
  await editor.locator('.oe-save').click();
  assert.equal(await panel.locator('h2').innerText(), 'Saha ve Franchise');
  await page.reload();
  await page.locator('.og-card[data-id=franchise]').getByText('Saha ve Franchise').waitFor();
  await click('orgSelect', 'franchise');
  await panel.locator('[data-a=orgEdit]').click();
  await editor.locator('[data-reset]').click();
  assert.equal(await panel.locator('h2').innerText(), 'Franchise');
  await panel.locator('.og-add-sub').click();
  await editor.locator('[name=name]').fill('Örnek Şube');
  await editor.locator('.oe-save').click();
  assert.match(await editor.locator('[role=alert]').innerText(), /aynı ad/);
  await editor.locator('[name=name]').fill('Satış ve Eğitim');
  await editor.locator('[name=leadId]').selectOption('demo-hr');
  await editor.locator('.oe-save').click();
  assert.equal(await cards.count(), 10);
  assert.match(await panel.innerText(), /Demo İK Sorumlusu/);
  assert.match(await page.locator('.og-main').innerText(), /13 çalışan/);
  await page.evaluate(() => localStorage.removeItem('ototr.isler.org-edits.v1'));
  await page.reload();
  await page.locator('.og-main').waitFor();
  assert.equal(await cards.count(), 9);
  await click('orgMenu');
  await click('branchDispatch');
  const dialog = page.locator('#org-routing');
  await dialog.locator('.dispatch-row').first().waitFor();
  assert.equal(await dialog.locator('.dispatch-row').count(), 3);
  await dialog.locator('.dispatch-row').filter({ hasText: 'Osmangazi' }).click();
  await dialog.locator('[data-id=close]').click();
  await dialog.locator('[name=note]').fill('Teslim incelendi');
  await dialog.getByText('İşlemi kaydet').click();
  await dialog.locator('[data-org-action=batch]').click();
  assert.equal(await dialog.locator('.dispatch-progress b').innerText(), '1 / 3');
  assert.equal(await dialog.locator('.ds-pending,.ds-accepted').count(), 2);
  await dialog.locator('[data-org-action=dispatch]').click();
  await dialog.locator('[data-select-all]').click();
  await dialog.locator('[name=title]').fill('Aylık teslim kontrolü');
  await dialog.locator('[name=due_on]').fill('2029-11-10');
  await dialog.locator('[type=submit]').click();
  await dialog.locator('.dispatch-row').first().waitFor();
  assert.equal(await dialog.locator('.ds-pending').count(), 3);
  await page.setViewportSize({ width: 320, height: 710 });
  assert.ok(await dialog.evaluate((e) => e.scrollWidth === e.clientWidth));
  await page.setViewportSize({ width: 1440, height: 960 });
  await dialog.locator('[data-org-action=dismiss]').click();
  await click('orgSelect', 'hq');
  await click('orgTab', 'tasks');
  // The headquarters view can also include the coordinator's own task.
  assert.ok((await panel.locator('[data-a=openTask]').count()) >= 7);
  await click('orgTab', 'review');
  assert.equal(await panel.locator('[data-a=openTask]').count(), 2);
  await click('orgTop');
  await panel.waitFor({ state: 'hidden' });
  await view('managers');
  const managers = page.locator('.og-report');
  assert.equal(await managers.count(), 6);
  assert.equal(await page.locator('.og-reports .og-person').count(), 12);
  const sizes = await managers.evaluateAll((nodes) =>
    nodes.map((node) => node.querySelectorAll('.og-reports .og-person').length),
  );
  assert.deepEqual(
    sizes.sort((a, b) => b - a),
    [4, 3, 2, 1, 1, 1],
  );
  const summaries = await page.locator('.og-report-meta').allInnerTexts();
  assert.equal(summaries.length, 6);
  assert.equal(
    summaries.reduce((sum, text) => sum + Number(text.match(/(\d+)\s+açık/)?.[1]), 0),
    7,
  );
  const financeManager = await managers
    .filter({ has: page.locator('.og-reports [data-id="demo-finance"]') })
    .locator(':scope > .og-person')
    .getAttribute('data-id');
  assert.ok(financeManager);
  await view('list');
  assert.equal(await page.locator('.og-unit').count(), 9);
  await view('chart');
  assert.equal(await cards.count(), 9);
  await click('orgFind');
  await search.fill('sikayet');
  assert.equal(await page.locator('.og-list .og-person').count(), 1);
  await search.fill('Finans');
  await page.locator('.og-list .og-person[data-id=demo-finance]').click();
  const employee = page.locator('#employee-card');
  assert.equal(await employee.locator('h2').innerText(), 'Demo Finans Sorumlusu');
  assert.equal(await employee.locator('.ep-person[data-id="' + financeManager + '"]').count(), 1);
  await employee.locator('.ep-person[data-id="' + financeManager + '"]').click();
  assert.notEqual(await employee.locator('h2').innerText(), 'Demo Finans Sorumlusu');
  await employee.locator('.ep-back').click();
  assert.equal(await employee.locator('h2').innerText(), 'Demo Finans Sorumlusu');
  await click('epNewTask');
  assert.match(await page.locator('.task-form [data-pop=assignee]').innerText(), /Demo Finans/);
  assert.match(await page.locator('.task-form [data-pop=project]').innerText(), /Finans/);
  await page.fill('#f-title', 'Finans kontrolü');
  await page.click('.task-form [data-field=due]');
  await page.locator('.task-date-presets button').filter({ hasText: 'Yarın' }).click();
  await page.click('#f-submit');
  await employee.getByText('Finans kontrolü', { exact: true }).waitFor();
  await employee.locator('.ep-unit-tag').click();
  await panel.waitFor();
  await click('orgTab', 'tasks');
  assert.equal(await panel.locator('[data-a=openTask]').count(), 2);
  await page.locator('.sitem[data-r=tasks]').first().click();
  await page.locator('[data-a=setViewMode][data-v=table]').click();
  assert.deepEqual(await theme(), orgTheme, 'Görevler ve Organizasyon aynı başlığı ve menü ölçülerini kullanmalı.');
  assert.deepEqual(await page.locator('.task-table th').allTextContents(), [
    'Görev',
    'Etkinlik',
    'Son tarih',
    'Oluşturan',
    'Sorumlu',
    'Durum',
    'Proje',
  ]);
  const row = page.locator('.task-table tr').filter({ hasText: 'Finans kontrolü' });
  assert.match(await row.innerText(), /Demo Yöneticisi/);
  assert.match(await row.innerText(), /Demo Finans/);
  assert.match(await row.innerText(), /Yarın/);
  await page.locator('[data-pop=cols]').click();
  await page.locator('[data-a=toggleCol2][data-v=priority]').click();
  await click('operationCols');
  assert.equal(await page.locator('.task-table th').count(), 7);
  await page.locator('[data-pop=cols]').click();
  await click('operationCols');
  assert.equal(await page.locator('.task-table th').count(), 8);
  await page.locator('.ph [data-r=organization]').click();
  await page.selectOption('#demo-persona', 'demo-viewer');
  await page.locator('.sitem[data-r=organization]').first().click();
  assert.equal(await page.locator('[data-a=branchDispatch]').count(), 0);
  assert.equal(await page.locator('.og-add,.og-insert').count(), 0);
  await click('orgMe');
  assert.match(await employee.innerText(), /Demo İzleyici/);
  assert.equal(await employee.locator('[data-a=epNewTask]').count(), 0);
  await employee.locator('.ep-close').click();
  await panel.waitFor({ state: 'hidden' });
  await click('orgHome');
  assert.equal(
    await page
      .locator('[data-id=finance].og-card')
      .innerText()
      .then((s) => s.includes('0 açık')),
    true,
  );
  for (const width of [320, 390, 768, 1024, 1366]) {
    await page.setViewportSize({ width, height: 820 });
    assert.ok(await page.locator('#main-content').evaluate((e) => e.scrollWidth === e.clientWidth), 'Taşma ' + width);
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await click('orgFind');
  await search.fill('Örnek Şube');
  await page.locator('.og-list [data-a=orgSelect][data-id=branch]').click();
  await panel.waitFor();
  assert.match(await panel.innerText(), /Örnek Şube/);
  assert.ok((await panel.boundingBox()).y < 600);
  await click('openMnav');
  await page.keyboard.press('Escape');
  assert.ok(await panel.isVisible());
  await click('orgTop');
  await panel.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.getElementById('main-content').scrollTop < 5);
  const nav = await page.locator('.bottomnav').boundingBox();
  const zoomControl = await page.locator('.og-zoom').boundingBox();
  assert.ok(zoomControl.y + zoomControl.height <= nav.y);
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
});
