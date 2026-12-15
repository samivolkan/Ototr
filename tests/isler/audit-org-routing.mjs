let sn=0; async function snap(p,key){
 await p.waitForTimeout(210);let id='org-routing-'+String(++sn).padStart(2,'0')+'-'+key;
 await p.screenshot({path:'../../../captures/'+id+'.png'});
 console.log(id)
 }
 import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { actors } from './fixture.mjs';

const origin = 'http://127.0.0.1:43824';
const browser = await chromium.launch({ executablePath:'/usr/bin/chromium', headless: true });
const errors = [];
const title = 'Şube süreç kontrolü <img src=x onerror=alert(1)>';
const opsLabel = 'Test Genel Merkez / Test Operasyon · Departman';
const financeLabel = 'Test Genel Merkez / Finans · Departman';
const button = (dialog, name) => dialog.getByRole('button', { name, exact: true });
const dialogFor = page => page.getByRole('dialog', { name: 'Birimler arası işler' });

async function reopen(page) {
  const dialog = dialogFor(page);
  if (await dialog.isVisible()) await button(dialog, 'Kapat').click();
  const mobileMenu = page.locator('#mnav-btn');
  if (await mobileMenu.isVisible()) await mobileMenu.click();
  await page.getByRole('button', { name: 'Birimler arası işler' }).click();
  await dialog.getByLabel('Görev yönü').waitFor();
  return dialog;
}

async function openSettings(dialog, summary) {
  const section = dialog.locator('details').filter({ hasText: summary });
  await section.waitFor({ state: 'attached' });
  if (!(await section.evaluate(element => element.open))) await section.locator('summary').click();
  return section;
}

async function openTask(dialog, name) {
  await dialog.locator('[data-org-action="detail"]').filter({ hasText: name }).click();
await snap(dialog.page(),'org');
  await dialog.getByRole('heading', { name, exact: true }).waitFor();
}

async function createTask(dialog, name, days) {
  await button(dialog, 'Yeni iş ata').click();
await snap(dialog.page(),'org');
  await dialog.getByLabel('Gönderen birim').selectOption({ label: opsLabel });
  await dialog.getByRole('checkbox', { name: financeLabel, exact: true }).check();
  await dialog.getByLabel('Görev başlığı').fill(name);
  await dialog.getByLabel('Beklenen sonuç ve açıklama').fill('Test için evrak kontrolü.');
  await dialog.getByLabel('Termin').fill(new Date(Date.now() + days * 86400000).toISOString().slice(0, 10));
  await button(dialog, 'Görevi ata').click();
  await dialog.getByRole('heading', { name, exact: true }).waitFor();
}

async function transition(dialog, action, history, { note, owner } = {}) {
  await button(dialog, action).click();
await snap(dialog.page(),'org');
  if (owner) await dialog.locator('[name="owner_id"]').selectOption({ label: owner });
  if (note) await dialog.getByLabel(action === 'Sonucu teslim et' ? 'Sonuç ve kanıt açıklaması' : 'İşlem açıklaması').fill(note);
  await button(dialog, 'İşlemi kaydet').click();
await snap(dialog.page(),'org');
  await dialog.locator('.org-history li').last().filter({ hasText: history }).waitFor();
}

async function verifyDepartmentOperations(manager, operationsPage, financePage, viewerPage) {
  const settings = dialogFor(manager);
  await button(settings, 'Listeye dön').click();
  await button(settings, 'Birimleri ve yetkileri yönet').click();
  const permissions = await openSettings(settings, 'ERP hesabına birim yetkisi ver veya kaldır');
  for (const [email, permission, expected] of [
    ['admin@example.invalid', 'dispatch', 'Finans · Yönetici · Atama ve yürütme'],
    ['viewer@example.invalid', 'view', 'Finans · İzleyici · İzleyici'],
  ]) {
    await permissions.locator('[name="unit_id"]').selectOption({ label: financeLabel });
    await permissions.getByLabel('ERP e-posta adresi').fill(email);
    await permissions.locator('[name="permission"]').selectOption(permission);
    await button(permissions, 'Yetkiyi kaydet').click();
    await permissions.getByText(expected, { exact: false }).waitFor();
  }
  const operations = await reopen(operationsPage);
  await button(operations, 'Yeni iş ata').click();
  await operations.getByLabel('Gönderen birim').selectOption({ label: opsLabel });
  assert.equal(await operations.getByRole('checkbox', { name: financeLabel, exact: true }).count(), 0);

  const routes = await openSettings(settings, 'Yönlü atama izni tanımla');
  await routes.getByLabel('Gönderen birim').selectOption({ label: opsLabel });
  await routes.getByLabel('Alıcı birim').selectOption({ label: financeLabel });
  await button(routes, 'Atama izni ver').click();
  const route = routes.getByText('Test Genel Merkez / Test Operasyon → Test Genel Merkez / Finans', { exact: true });
  await route.waitFor();

  const finance = await reopen(financePage);
  await button(finance, 'Yeni iş ata').click();
  await finance.getByLabel('Gönderen birim').selectOption({ label: financeLabel });
  assert.equal(await finance.getByRole('checkbox', { name: opsLabel, exact: true }).count(), 0, 'Tek yönlü izin ters yönde geçerli olmamalı');
  await button(finance, 'Geri').click();
  await finance.getByLabel('Görev yönü').waitFor();

  await reopen(operationsPage);
  const named = 'Operasyon → Finans · Evrak denetimi';
  await createTask(operations, named, -5);
  await button(operations, 'Listeye dön').click();
  await operations.locator('[name="filter"]').selectOption('overdue');
  await operations.locator('[data-org-action="detail"]').filter({ hasText: named }).getByText(/Termin geçti/).waitFor();
  await openTask(operations, named);
  await transition(operations, 'Not ekle', 'Not eklendi', { note: 'Gönderen birimden açıklama.' });

  await reopen(viewerPage);
  const viewer = dialogFor(viewerPage);
  await openTask(viewer, named);
  assert.equal(await viewer.locator('[data-org-action="transition"]').count(), 0);
  assert.equal(await operations.locator('[data-org-action="transition"][data-id="accept"]').count(), 0, 'Gönderen kendi işini kabul edememeli');

  await reopen(financePage);
  await finance.getByLabel('Görev yönü').selectOption('incoming');
  await openTask(finance, named);
  await transition(finance, 'Kabul et', 'Kabul edildi');
  await transition(finance, 'Sorumluyu değiştir', 'Sorumlu değişti',
    { owner: 'Yönetici', note: 'İş diğer yetkiliye aktarıldı.' });
  await finance.getByText('Sorumlu · Yönetici', { exact: true }).first().waitFor();
  await transition(finance, 'Sonucu teslim et', 'Teslim edildi', { note: 'İlk teslim yapılmıştır.' });
  assert.equal(await button(finance, 'Onayla ve kapat').count(), 0);

  await reopen(operationsPage);
  await openTask(operations, named);
  await transition(operations, 'Düzeltmeye gönder', 'Düzeltme istendi', { note: 'Eksik satırı tamamlayın.' });
  await reopen(financePage);
  await openTask(finance, named);
  await transition(finance, 'Sonucu teslim et', 'Teslim edildi', { note: 'Eksik satır tamamlandı.' });
  await reopen(operationsPage);
  await openTask(operations, named);
  await transition(operations, 'Onayla ve kapat', 'Onaylandı ve kapandı');
  assert.equal(await operations.locator('[data-org-action="transition"]').count(), 0);

  const rejected = 'Operasyon → Finans · Ret ve iptal';
  await button(operations, 'Listeye dön').click();
  await createTask(operations, rejected, 5);
  await reopen(financePage);
  await openTask(finance, rejected);
  await transition(finance, 'Reddet', 'Reddedildi', { note: 'İş Finans kapsamına girmiyor.' });
  assert.equal(await button(finance, 'İptal et').count(), 0);
  await reopen(operationsPage);
  await openTask(operations, rejected);
  assert.equal(await operations.getByRole('button', { name: /Sil/ }).count(), 0);
  await transition(operations, 'İptal et', 'İptal edildi', { note: 'Gönderen birim görevi geri çekti.' });
  await button(operations, 'Listeye dön').click();
  await operations.locator('[name="filter"]').selectOption('cancelled');
  await openTask(operations, rejected);
  await operations.locator('.org-history').getByText('İş Finans kapsamına girmiyor.').waitFor();
  await operations.locator('.org-history').getByText('Gönderen birim görevi geri çekti.').waitFor();
  assert.equal(await operations.locator('[data-org-action="transition"]').count(), 0);

  const ended = 'Operasyon → Finans · Kabul öncesi iptal';
  await reopen(operationsPage);
  await createTask(operations, ended, 5);
  await transition(operations, 'İptal et', 'İptal edildi', { note: 'İş açıldıktan sonra ihtiyaç kalktı.' });
  await routes.getByLabel('Gönderen birim').selectOption({ label: opsLabel });
  await routes.getByLabel('Alıcı birim').selectOption({ label: financeLabel });
  await button(routes, 'Atama iznini kaldır').click();
  await route.waitFor({ state: 'detached' });

  const refreshed = await reopen(operationsPage);
  await button(refreshed, 'Yeni iş ata').click();
  await refreshed.getByLabel('Gönderen birim').selectOption({ label: opsLabel });
  assert.equal(await refreshed.getByRole('checkbox', { name: financeLabel, exact: true }).count(), 0);
}

try {
  async function login(name, viewport) {
    const page = await browser.newPage({ viewport });
    page.setDefaultTimeout(10000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(origin);
    const token = `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({
      sub: actors[name], exp: Math.floor(Date.now() / 1000) + 3600,
    })).toString('base64url')}.test`;
    await page.evaluate(({ name, token }) => localStorage.setItem('ototr-dealer-supabase-session-v1', JSON.stringify({
      access_token: token, refresh_token: name, email: name + '@example.invalid', expires_at: Date.now() + 3600000,
    })), { name, token });
    await page.goto(origin + '/isler/');
    return page;
  }

  const manager = await login('admin', { width: 1280, height: 850 });
  await manager.getByRole('button', { name: 'Birimler arası işler' }).click();
  const outgoing = manager.getByRole('dialog', { name: 'Birimler arası işler' });
  await outgoing.getByRole('button', { name: 'Birimleri ve yetkileri yönet' }).click();
  await outgoing.getByLabel('Birim adı').fill('Test Operasyon');
  await outgoing.getByLabel('Birim türü').selectOption('department');
  await outgoing.getByLabel('Üst birim').selectOption({ label: 'Test Genel Merkez · Genel merkez' });
  await outgoing.getByRole('button', { name: 'Birim oluştur' }).click();
  await outgoing.getByRole('status').getByText('Yapılandırma kaydedildi.').waitFor();
  await outgoing.getByText('ERP hesabına birim yetkisi ver veya kaldır').click();
  const permissions = outgoing.locator('details').filter({ hasText: 'ERP hesabına birim yetkisi ver veya kaldır' });
  await permissions.locator('select[name="unit_id"]').selectOption({ label: 'Test Genel Merkez / Test Operasyon · Departman' });
  await permissions.getByLabel('ERP e-posta adresi').fill('worker@example.invalid');
  await permissions.getByLabel('Yetki').selectOption('manage');
  await permissions.getByRole('button', { name: 'Yetkiyi kaydet' }).click();
  await permissions.getByText(/Test Operasyon · Çalışan · Birim yöneticisi/).waitFor();
  await outgoing.getByRole('button', { name: 'Listeye dön' }).click();
  await outgoing.getByRole('button', { name: 'Yeni iş ata' }).click();
  await outgoing.getByLabel('Gönderen birim').selectOption({ label: 'Test Genel Merkez · Genel merkez' });
  await outgoing.getByRole('checkbox', { name: 'Test Genel Merkez / Test Bayi · Bayi', exact: true }).check();
  await outgoing.getByLabel('Görev başlığı').fill(title);
  await outgoing.getByLabel('Beklenen sonuç ve açıklama').fill('Tüm adımları doğrula.');
  await outgoing.getByLabel('Termin').fill('2029-01-10');
  await outgoing.getByRole('button', { name: 'Görevi ata' }).click();
  await outgoing.getByRole('heading', { name: title }).waitFor();
  assert.equal(await outgoing.locator('img').count(), 0);

  const worker = await login('worker', { width: 360, height: 780 });
  await worker.locator('#mnav-btn').click();
  await worker.getByRole('button', { name: 'Birimler arası işler' }).click();
  const incoming = worker.getByRole('dialog', { name: 'Birimler arası işler' });
  await incoming.getByLabel('Görev yönü').selectOption('incoming');
  await incoming.getByRole('button', { name: /Şube süreç kontrolü/ }).click();
  await incoming.getByRole('button', { name: 'Kabul et' }).click();
  await incoming.getByRole('button', { name: 'İşlemi kaydet' }).click();
  await incoming.getByRole('button', { name: 'Sonucu teslim et' }).click();
  await incoming.getByLabel('Sonuç ve kanıt açıklaması').fill('Kontrol tamamlandı.');
  await incoming.getByRole('button', { name: 'İşlemi kaydet' }).click();
  await incoming.getByText('Onay bekliyor', { exact: false }).first().waitFor();
  const geometry = await incoming.evaluate(node => ({ width: innerWidth, rendered: node.clientWidth, scroll: node.scrollWidth }));
  assert.ok(geometry.rendered <= geometry.width && geometry.rendered === geometry.scroll);

  await outgoing.getByRole('button', { name: 'Listeye dön' }).click();
  await outgoing.getByRole('button', { name: /Şube süreç kontrolü/ }).click();
  await outgoing.getByRole('button', { name: 'Onayla ve kapat' }).click();
  await outgoing.getByRole('button', { name: 'İşlemi kaydet' }).click();
  await outgoing.getByText('Onaylandı ve kapandı', { exact: false }).waitFor();
  await outgoing.getByRole('button', { name: 'Listeye dön' }).click();
  await outgoing.getByRole('button', { name: 'Birim iş yükü' }).click();
  await outgoing.getByText('Test Genel Merkez / Test Bayi', { exact: true }).waitFor();
  const dealerReport = outgoing.locator('.org-report li').filter({
    has: manager.getByText('Test Genel Merkez / Test Bayi', { exact: true }),
  });
  assert.match(await dealerReport.innerText(), /1 kapandı/);
  if (process.env.TASK2_ORG_PREVIEW_PATH) await manager.screenshot({ path: process.env.TASK2_ORG_PREVIEW_PATH });
  const operations = await login('worker', { width: 1280, height: 850 });
  const finance = await login('other', { width: 1280, height: 850 });
  const viewer = await login('viewer', { width: 1280, height: 850 });
  await verifyDepartmentOperations(manager, operations, finance, viewer);
  await outgoing.getByRole('button', { name: 'Kapat' }).click();
  await manager.getByRole('button', { name: 'Ajan ve koordinatör' }).click();
  const agent = manager.getByRole('dialog', { name: 'Ajan ve koordinatör' });
  await agent.getByRole('button', { name: 'Koordinatöre ilet' }).click();
  await agent.getByLabel('Gönderen birim').selectOption({ label: 'Test Genel Merkez' });
  await agent.getByLabel('Koordinatör birimi').selectOption({ label: 'Test Genel Merkez' });
  await agent.getByLabel('Konu').selectOption('finance');
  await agent.getByLabel('Kaynak kayıt numarası').fill('FIN-42');
  await agent.getByLabel('Talimat veya gerekli işlem').fill('Belge incelemesini takip et.');
  await agent.getByRole('button', { name: 'Koordinatör kuyruğuna ekle' }).click();
  await agent.getByRole('button', { name: /Finans.*Yönlendirme bekliyor/ }).click();
  const detailId = await agent.locator('form[data-action=route]').getAttribute('data-id');
  await manager.route('**/ajan-ofisi/task2-demo-harness.html', route => route.fulfill({
    contentType:'text/html; charset=utf-8',
    body:'<button data-coordinator-inbox>Bekleyen işler</button><script>window.OTOTRGetERPAuthSession=async()=>({access_token:"admin"})</script><script type="module" src="./coordinator-inbox.mjs"></script>',
  }));
  await manager.route('https://*.supabase.co/rest/v1/rpc/task2_agent_intake', async route => {
    const response = await manager.request.post(origin + '/rest/v1/rpc/task2_agent_intake', {
      headers:{ Authorization:'Bearer admin' }, data: route.request().postDataJSON(),
    });
    await route.fulfill({ json: await response.json() });
  });
  await manager.goto(origin + '/ajan-ofisi/task2-demo-harness.html');
  await manager.locator('[data-coordinator-inbox]').click();
  await manager.getByRole('button', { name: 'Finans işini incele' }).click();
  await manager.waitForURL(url => url.searchParams.get('agent_case') === detailId);
  await agent.getByRole('heading', { name: 'Finans · FIN-42' }).waitFor();
  await agent.getByLabel('Yönlendirilecek birim').selectOption({ label: 'Test Genel Merkez / Test Bayi' });
  await agent.getByRole('button', { name: 'Ekibe görev ata' }).click();
  await agent.getByRole('button', { name: 'TASK2 görevini aç' }).click();
  await outgoing.getByRole('heading', { name: 'Finans incelemesi · FIN-42' }).waitFor();
  assert.deepEqual(errors, []);
  console.log('TASK2 birim akışı: masaüstü ve mobil; yatay izin, atama, kabul, ret, devir, teslim, düzeltme, bağımsız onay, iptal geçmişi, gecikme ve izleyici yetkisi geçti.');
} finally { await browser.close(); }