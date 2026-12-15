// Run with tests/isler/local-server.mjs. All four cases use local synthetic sessions.
// HR responses and headquarters scope are simulated here. org-data.test.mjs verifies the SQL contract.
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { actors } from './fixture.mjs';
const home = 'http://127.0.0.1:43824/';
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const mode of ['worker', 'HQ', 'denied', 'error']) {
    const page = await b.newPage({ viewport: { width: 1500, height: 980 } });
    const errors = [],
      seen = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.setDefaultTimeout(8000);
    await page.route('**/*', async (r) => {
      const u = r.request().url();
      if (!u.startsWith(home)) return r.abort();
      if (u.endsWith('api/workspace') && r.request().method() === 'GET' && mode !== 'worker') {
        const response = await r.fetch(),
          json = await response.json();
        json.identity.scope = 'hq';
        return r.fulfill({ response, json });
      }
      if (u.endsWith('functions/v1/hr-account-management')) {
        seen.push('HR');
        assert.equal(r.request().postDataJSON().action, 'organization');
        if (mode !== 'HQ') return r.fulfill({ status: 403, json: { error: 'denied' } });
        return r.fulfill({
          json: {
            people: [
              {
                id: actors.admin,
                name: 'Yerel Yönetici',
                units: [{ path: ['Merkez', 'Operasyon'] }],
                role: 'GENERAL_MANAGER',
              },
              {
                id: actors.worker,
                name: 'Yerel Test Üyesi',
                units: [{ path: ['Merkez', 'Finans'] }],
                manager_id: actors.admin,
                role: 'FINANCE',
                email: 'personal@example.invalid',
                employee_profile: [
                  { accountId: actors.worker, source: 'directory', email: 'ofis@example.invalid', extension: '2424' },
                  { accountId: actors.worker, source: 'hr', title: 'Finans Uzmanı' },
                  { accountId: actors.other, source: 'operations', workHours: 'YANLIŞ KİŞİ' },
                ],
              },
              { id: actors.other, name: 'Örnek Şube Müdürü', units: [], branch_id: actors.other, role: 'BRANCH_MANAGER' },
            ],
            branches: [{ id: actors.other, name: 'Kapsam dışı şube', active: true, manager_id: actors.other }],
          },
        });
      }
      if (u.endsWith('rpc/task2_org_action')) {
        seen.push('Directory');
        if (mode === 'error') return r.fulfill({ status: 403, json: { error: 'denied' } });
      }
      return r.continue();
    });
    await page.goto(home);
    const token = mode === 'worker' ? 'worker' : 'admin';
    const access =
      'eyJhbGciOiJub25lIn0.' +
      Buffer.from(JSON.stringify({ sub: actors[token], exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url') +
      '.test';
    await page.evaluate(
      ([token, access]) =>
        localStorage.setItem(
          'ototr-dealer-supabase-session-v1',
          JSON.stringify({
            access_token: access,
            refresh_token: token,
            email: token + '@example.invalid',
            expires_at: Date.now() + 3600000,
          }),
        ),
      [token, access],
    );
    await page.goto(home + 'isler/app/#organization');
    await page.waitForSelector('.org-page');
    const txt = await page.locator('.org-page').innerText();
    console.log('Organizasyon erişim testi', mode, seen);
    if (mode === 'worker' || mode === 'denied') {
      assert.equal(await page.locator('.og-stats,.og-person,.og-people,[data-od=move],[data-og-staff]').count(), 0);
      assert.ok(txt.includes('üyesi olduğunuz'));
      assert.deepEqual(seen, mode === 'worker' ? ['Directory'] : ['HR', 'Directory']);
    }
    if (mode === 'error') assert.match(txt, /alınamadı/);
    if (mode === 'HQ') {
      assert.deepEqual(seen, ['HR']);
      assert.match(txt, /Kapsam dışı/);
      await page.locator('.og-card').filter({ hasText: 'Kapsam dışı şube' }).locator('.og-name').click();
      assert.equal(await page.locator('.og-stats').count(), 0);
      assert.match(await page.locator('.og-panel').innerText(), /Şube müdürü/);
      assert.equal(await page.locator('[data-a=orgAssign], [data-a=orgEdit], [data-og-staff]').count(), 0);
      await page.locator('.og-person').first().click();
      const card = page.locator('#employee-card');
      assert.equal(await card.locator('[data-a=epNewTask]').count(), 0);
      assert.match(await card.innerText(), /Örnek Şube Müdürü/);
      await card.locator('.ep-close').click();
      await page.locator('[data-a=orgTop]').click();
      await page.locator('.og-right .og-people').click();
      assert.equal(await page.locator('[data-od=move]').count(), 0);
      await page
        .locator('[data-od=person][data-id="' + actors.worker + '"]')
        .first()
        .click();
      const profile = await card.innerText();
      for (const expected of ['Bağlı olduğu yönetici', 'ofis@example.invalid', '2424', 'Finans Uzmanı'])
        assert.ok(profile.includes(expected), expected);
      assert.doesNotMatch(profile, /YANLIŞ KİŞİ|personal@example.invalid/);
      assert.equal(await card.locator('[data-a=epNewTask]').count(), 1);
      assert.doesNotMatch(
        await page.evaluate(() => JSON.stringify(localStorage)),
        /Yerel Test Üyesi|ofis@example.invalid|personal@example.invalid/,
      );
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await b.close();
}
