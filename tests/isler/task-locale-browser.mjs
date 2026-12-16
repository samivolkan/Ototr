import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const base = process.env.TASK_TEST_URL || 'http://127.0.0.1:43824/isler/app/?demo=task';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const errors = [], leftovers = [];
page.on('pageerror', (e) => errors.push(e.message));
const english = /\b(?:everything|everyone|changes|across|assigned|search|workspace|today|tomorrow|week|month|all|days|nothing|your|you|the|unread|pending|person|people|invited|view|show|archived|delete|saved|activity|assignee|settings|owner|guest|member)\b/i;
async function check(label, selector = '#main-content') {
  const text = await page.locator(selector).innerText();
  for (const line of text.split('\n')) if (english.test(line)) leftovers.push(`${label}: ${line}`);
}
try {
  await page.goto(base + '#home');
  await page.locator('#demo-persona').waitFor();
  for (const route of ['home', 'overview', 'tasks', 'mytasks', 'projects', 'members', 'activity', 'inbox', 'notifications', 'favorites', 'calendar', 'timeline', 'settings', 'archive', 'agent-center']) {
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
  assert.equal(await page.locator('.task-audience-grid').count(), 1);
  assert.deepEqual(leftovers, [], 'Kontrol edilen ekranlarda İngilizce arayüz metni kaldı');
  assert.deepEqual(errors, [], 'Çalışma zamanı hatası');
  console.log('PASS: 15 sayfa, 9 çalışan görünümü, görev oluşturma ve görev ayrıntıları Türkçe.');
} finally { await context.close(); await browser.close(); }
