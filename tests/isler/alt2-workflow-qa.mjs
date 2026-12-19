import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../isler/alt2/',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,'.'+name+(name.endsWith('/')?'index.html':''));
  if(!file.startsWith(root)){res.writeHead(403).end();return;}
  try{res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(await fs.readFile(file));}
  catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true});
const base='http://127.0.0.1:'+server.address().port+'/?demo=task';
const errors = [];
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
page.on('pageerror', (e) => errors.push(e.message));
const center = async () => {
  await page.locator('.sitem[data-r="agent-center"]').click();
  await page.getByRole('heading', { name: 'Ajan ve iş akışı merkezi' }).waitFor();
};
const persona = async (id) => { await page.locator('#demo-persona').selectOption(id); await center(); };
const detail = () => page.locator('.wf-detail');
const newFlow = async (ref, plan = 'franchise') => {
  await page.getByRole('button', { name: 'Yeni iş akışı', exact: true }).click();
  await page.locator('select[name="plan"]').selectOption(plan);
  await page.locator('input[name="sourceRef"]').fill(ref);
  await page.locator('textarea[name="summary"]').fill('Başvuru ve teslim kanıtlarını doğrula. İnsan onayı olmadan açılış yapma.');
  await page.locator('select[name="observers"]').selectOption('demo-volkan');
  const owners = await page.locator('select[name="owner"]').evaluateAll((els) => els.map((el) => el.value));
  assert.ok(owners.every(Boolean), 'Tüm adımların varsayılan sorumlusu olmalı');
  await page.getByRole('button', { name: 'Akışı başlat', exact: true }).click();
  await detail().waitFor();
  return owners;
};
const chooseCurrent = async (id) => {
  await page.locator(`.wf-row[data-id="${id}"]`).click();
  await detail().waitFor();
};
const rowId = async () => detail().getAttribute('data-flow-task');
const act = async (name, note = '') => {
  if (note) await detail().locator('[data-flow-note]').fill(note);
  await detail().getByRole('button', { name, exact: true }).click();
};

try {
  await page.goto(base + '#agent-center');
  await page.getByRole('heading', { name: 'Ajan ve iş akışı merkezi' }).waitFor();
  assert.equal(await page.locator('.sitem[data-r="members"]').count(), 0, 'Üyeler menüsü ayrı kalmamalı');
  const owners = await newFlow('FRA-E2E-001');
  let id = await rowId();
  const firstId = id;
  // A repeated source opens its existing task instead of creating a second chain.
  await newFlow('FRA-E2E-001');
  assert.equal(await page.locator('.wf-row').count(), 1);
  for (let index = 0; index < owners.length; index++) {
    await persona(owners[index]);
    await chooseCurrent(id);
    assert.equal(await detail().getByRole('button', { name: 'Onayla ve ilerlet', exact: true }).count(), 0);
    await act('Görevi kabul et');
    if (index === 0) {
      await act('Ajan hatası kaydet', 'Kaynak okuma zaman aşımı');
      await page.locator('select[data-in="flowTab"]').selectOption('error');
      assert.equal(await page.locator('.wf-row').count(), 1);
      await act('Yeniden dene');
      await page.locator('select[data-in="flowTab"]').selectOption('all');
      await chooseCurrent(id);
    }
    const submitName = index === 0 ? 'Demo ajan sonucunu gönder' : 'Teslimi onaya gönder';
    await act(submitName, `Adım ${index + 1} kanıtı doğrulandı.`);
    assert.ok((await detail().innerText()).includes('Onay bekliyor'));
    await persona('demo-yonetici'); await chooseCurrent(id);
    if (index === 0) {
      await act('Revizyon iste', 'Evrak tarihini de doğrulayın.');
      await persona(owners[index]); await chooseCurrent(id);
      await act(submitName, 'Evrak tarihi ve başvuru kanıtı doğrulandı.');
      await persona('demo-yonetici'); await chooseCurrent(id);
    }
    await act('Onayla ve ilerlet', 'Teslim kanıtı bağımsız kontrol edildi.');
    id = await rowId();
    assert.equal(await page.locator('.wf-row').count(), Math.min(index + 2, owners.length));
  }
  assert.equal(await page.locator('.wf-row .wf-done').count(), owners.length);
  await page.reload(); await page.getByRole('heading', { name: 'Ajan ve iş akışı merkezi' }).waitFor();
  assert.equal(await page.locator('.wf-row .wf-done').count(), owners.length, 'Kapanış yenilemeden sonra korunmalı');

  // People must see their task in the existing task module, not just the new screen.
  await persona('demo-franchise'); await chooseCurrent(firstId);
  await detail().getByRole('button', { name: 'Görev kartını aç', exact: true }).click();
  assert.equal(await page.locator('.task-audience-grid').count(), 1, 'Gözlemci alanı çift çizilmemeli');
  await page.locator('[data-a="closeDrawer"]').click();
  await page.locator('.sitem[data-r="inbox"]').click();
  const text = await page.locator('#main-content').innerText();
  assert.ok(!text.includes('Birimlere yeni işe giriş'), 'Başka çalışanın bildirimi görünmemeli');

  await persona('demo-yonetici');
  // Every department has a runnable template and a human owner selected.
  const created = {};
  for (const plan of ['hr', 'finance', 'sales', 'complaints', 'marketing']) { await newFlow(`ERP-${plan}-E2E`, plan); created[plan] = await rowId(); }
  await page.locator('.sitem[data-r="organization"]').click();
  await page.getByRole('button', { name: 'Yetkiler', exact: true }).click();
  await page.getByRole('heading', { name: 'Erişim ve Yetkiler' }).waitFor();
  const hrRow = page.locator('.demo-table tr').filter({ hasText: 'OTOTR İK Müdürü' });
  await hrRow.getByRole('button', { name: 'Pasife al', exact: true }).click();
  await page.locator('[data-a="confirmOk"]').click();
  await center();
  await chooseCurrent(created.hr);
  assert.ok((await detail().innerText()).includes('Sorumlu gerekli'));
  await page.locator('.wf-center summary').filter({ hasText: 'İK sorumluluk' }).click();
  await page.locator('select[name="from"]').selectOption('demo-hr');
  await page.locator('select[name="to"]').selectOption('demo-volkan');
  await page.getByRole('button', { name: 'Açık sorumlulukları devret', exact: true }).click();
  assert.ok(!(await detail().innerText()).includes('Sorumlu gerekli'));
  assert.ok((await detail().innerText()).includes('OTOTR Yönetim Uzmanı'));
  await page.locator('.wf-row').first().click();


  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.mo-header').waitFor();

  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2), true, 'Mobil sayfa yatay taşmamalı');
  await page.setViewportSize({ width: 1440, height: 1000 });

  // Guest persona cannot inspect or mutate a workflow, including a guessed task ID.
  await persona('demo-viewer');
  assert.equal(await page.locator('.wf-row').count(), 0);
  assert.equal(await page.getByRole('button', { name: 'Yeni iş akışı', exact: true }).count(), 0);
  const failedContext = await browser.newContext();
  await failedContext.addInitScript(() => { const original = Storage.prototype.setItem; Storage.prototype.setItem = function (key, value) {
    if (key === 'ototr.alt2.feffb11.ototr.isler.public-task-demo.v1') throw new DOMException('Quota', 'QuotaExceededError');
    return original.call(this, key, value);
  }; });
  const failedPage = await failedContext.newPage();
  failedPage.on('pageerror', (e) => errors.push(e.message));
  await failedPage.goto(base + '#agent-center');
  await failedPage.getByRole('button', { name: 'Yeni iş akışı', exact: true }).click();
  await failedPage.locator('input[name="sourceRef"]').fill('STORAGE-FAIL');
  await failedPage.locator('textarea[name="summary"]').fill('Depolama hatasında işlem geri alınmalı.');
  await failedPage.getByRole('button', { name: 'Akışı başlat', exact: true }).click();
  await failedPage.locator('.wf-create [role="alert"]').waitFor({ state: 'visible' });
  assert.match(await failedPage.locator('.wf-create [role="alert"]').innerText(), /geri alındı/);
  assert.equal(await failedPage.locator('.wf-row').count(), 0);
  await failedContext.close();
  assert.deepEqual(errors, [], 'Tarayıcı çalışma zamanı hatası olmamalı');
  console.log('PASS: Franchise 6 adım, ajan hatası/yeniden deneme, revizyon, bağımsız onay, mükerrer kaynak, kalıcı kayıt, 6 modül, gözlemci, mobil, izleyici yetkisi.');
} finally { await context.close(); await browser.close(); server.close(); }
