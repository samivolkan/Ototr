import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { actors } from './fixture.mjs';

// This server uses an isolated PGlite fixture. Never point this at a live ERP.
const origin = 'http://127.0.0.1:43824';
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
const context = await browser.newContext();
const token = `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ sub: actors.admin, exp: Math.floor(Date.now() / 1000) + 3600 })).toString('base64url')}.test`;
await context.addInitScript((token) => localStorage.setItem('ototr-dealer-supabase-session-v1', JSON.stringify({ access_token: token, refresh_token: 'admin', email: 'admin@example.invalid', expires_at: Date.now() + 3600000 })), token);
const page = await context.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(e.message));
try {
  await page.goto(origin + '/isler/app/#agent-center');
  await page.getByRole('heading', { name: 'Canlı koordinatör bağlantısı' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Yeni iş akışı', exact: true }).count(), 0, 'Demo motoru gerçek ERP verisini değiştirmemeli');
  await page.getByRole('button', { name: 'Bağlantıyı doğrula', exact: true }).click();
  await page.getByText('Birim görev servisi · Bağlantı doğrulandı', { exact: true }).waitFor();
  await page.getByText('Ajan ve koordinatör servisi · Bağlantı doğrulandı', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Canlı ajan kuyruğunu aç', exact: true }).click();
  await page.getByRole('dialog', { name: 'Ajan ve koordinatör', exact: true }).waitFor();
  await page.getByRole('heading', { name: 'Açık TASK2 görevleri' }).waitFor();
  await page.locator('[data-agent-action="close"]').click();
  await page.getByRole('button', { name: 'Birimler arası görevleri aç', exact: true }).click();
  await page.getByRole('dialog', { name: 'Birimler arası işler', exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log('PASS: ERP oturumu, gerçek RPC sözleşmesi, bağlantı doğrulama, ajan kuyruğu ve birim görev ekranı (izole test veritabanı).');
} finally { await context.close(); await browser.close(); }
