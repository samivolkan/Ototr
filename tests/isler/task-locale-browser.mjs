import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.TASK_TEST_URL || 'http://127.0.0.1:43824/isler/app/?demo=task';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [], leftovers = [];
page.on('pageerror', (e) => errors.push(e.message));
const english = /\b(?:everything|everyone|changes|across|assigned|search|workspace|today|tomorrow|week|month|all|days|nothing|your|you|the|unread|pending|person|people|invited|view|show|archived|delete|saved|activity|assignee|settings|owner|guest|member|description)\b/i;
async function check(label, selector = '#main-content') {
  const text = await page.locator(selector).innerText();
  for (const line of text.split('\n')) if (english.test(line)) leftovers.push(`${label}: ${line}`);
  const attributes = await page.locator(selector).evaluateAll(roots => roots.flatMap(root =>
    [...root.querySelectorAll('[placeholder],[title],[aria-label],[data-ph],[data-tip]')]
      .filter(el => !el.closest('[translate="no"],style,script'))
      .flatMap(el => ['placeholder','title','aria-label','data-ph','data-tip'].filter(attr => el.hasAttribute(attr)).map(attr => el.getAttribute(attr)))
  ));
  for (const value of attributes) if (english.test(value)) leftovers.push(`${label} alanı: ${value}`);
}
try {
  await page.goto(base + '#home');
  await page.locator('#demo-persona').waitFor();
  for (const route of ['home', 'overview', 'tasks', 'mytasks', 'projects', 'members', 'activity', 'inbox', 'notifications', 'favorites', 'calendar', 'timeline', 'settings', 'archive', 'agent-center','coordination','approvals','pilot','reports','rules','drafts']) {
    await page.evaluate((route) => { location.hash = route; }, route);
    await page.waitForFunction((route) => document.querySelector('.sitem.on')?.getAttribute('data-r') === route ||
      (route === 'members' && document.title.startsWith('Yetkiler')), route);
    await check(route);
  }
  for (const id of ['demo-franchise', 'demo-finance', 'demo-hr', 'demo-sales', 'demo-marketing', 'demo-complaints', 'demo-worker', 'demo-coord', 'demo-viewer']) {
    await page.locator('#demo-persona').selectOption(id);
    await check(`Çalışan görünümü ${id}`);
  }
  await page.locator('#demo-persona').selectOption('demo-yonetici');
  await page.locator('.sitem[data-r="tasks"]').click();
  await page.locator('[data-a="newTask"]').first().click();
  await page.getByRole('dialog').waitFor();
  await check('Görev oluşturma penceresi', '[role="dialog"]');
  await page.locator('button[data-a="closeModal"]').first().click();
  await page.locator('[data-a="openTask"]').first().click();
  await page.locator('.drawer').waitFor();
  await check('Görev ayrıntıları', '.drawer');
  assert.equal(await page.locator('#d-desc').getAttribute('data-ph'),'Açıklama ekle…');
  assert.equal(await page.locator('.task-audience-grid').count(), 1);
  await page.evaluate(() => {
    const field = document.createElement('input'); field.id='locale-root-probe'; field.placeholder='Search'; document.body.append(field);
    const hint = document.createElement('div'); hint.id='locale-hint-probe'; hint.setAttribute('data-ph','Add a description…'); hint.setAttribute('data-tip','Search'); document.body.append(hint);
    const skip = document.createElement('div'); skip.id='locale-skip-probe'; skip.setAttribute('translate','no'); skip.setAttribute('data-ph','Add a description…'); document.body.append(skip);
    const style = document.createElement('style'); style.id='locale-style-probe'; style.textContent='.locale-probe::before { content: "Search"; }'; document.head.append(style);
    const data = document.createElement('script'); data.id='locale-script-probe'; data.type='application/json'; data.textContent='{"label":"Search"}'; document.head.append(data);
  });
  await page.waitForFunction(()=>document.getElementById('locale-root-probe').placeholder==='Ara'&&document.getElementById('locale-hint-probe').getAttribute('data-ph')==='Açıklama ekle…');
  assert.equal(await page.locator('#locale-hint-probe').getAttribute('data-tip'),'Ara');
  await page.locator('#locale-root-probe').evaluate(el=>el.setAttribute('placeholder','Add a description…'));
  await page.waitForFunction(()=>document.getElementById('locale-root-probe').placeholder==='Açıklama ekle…');
  assert.equal(await page.locator('#locale-skip-probe').getAttribute('data-ph'),'Add a description…');
  assert.equal(await page.locator('#locale-style-probe').textContent(),'.locale-probe::before { content: "Search"; }');
  assert.equal(await page.locator('#locale-script-probe').textContent(),'{"label":"Search"}');
  assert.deepEqual(leftovers, [], 'Kontrol edilen ekranlarda İngilizce arayüz metni kaldı');
  assert.deepEqual(errors, [], 'Çalışma zamanı hatası');
  console.log('PASS: 21 sayfa, 9 çalışan görünümü, görev pencereleri, CSS yer tutucuları ve dinamik alanlar Türkçe; stil, betik ve çeviri dışı alanlar korunur.');
} finally { await context.close(); await browser.close(); }
