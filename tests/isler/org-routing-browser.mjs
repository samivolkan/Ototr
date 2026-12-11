import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { actors } from './fixture.mjs';

const origin = 'http://127.0.0.1:43824';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const errors = [];
const title = 'Şube süreç kontrolü <img src=x onerror=alert(1)>';
try {
  async function login(name, viewport) {
    const page = await browser.newPage({ viewport });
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
  console.log('TASK2 birim akışı: masaüstü ve mobil, atama → kabul → teslim → bağımsız kapanış');
} finally { await browser.close(); }
