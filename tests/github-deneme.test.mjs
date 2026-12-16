import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../assets/github-deneme.js', import.meta.url), 'utf8');

function load(saved = null, unavailable = false) {
  const context = {
    window: {},
    document: { addEventListener() {} },
    localStorage: { getItem() { if (unavailable) throw new Error('blocked'); return saved; } }
  };
  vm.runInNewContext(source, context);
  return context.window.OTOTR_GITHUB_LAB;
}

test('support brief uses the selected source, supplied context and human review boundaries', () => {
  const brief = load().buildBrief('knowledge', 'complaint', 'Örnek şube', 'Teslim zamanı teyit edilmedi.');
  assert.match(brief, /knowledge-work-plugins\/tree\/main\/customer-support/);
  assert.match(brief, /Şube \/ kapsam: Örnek şube/);
  assert.match(brief, /Teslim zamanı teyit edilmedi\./);
  assert.match(brief, /Teslim süresi veya tazminat sözü verme/);
  assert.match(brief, /müşteriye mesaj gönderme/);
  assert.match(brief, /ek ajan veya ücretli işlem başlatmadan önce onay iste/);
});

test('finance scenario keeps revenue distinct from profit and includes example data', () => {
  const brief = load().buildBrief('quickstarts', 'finance', '', '');
  assert.match(brief, /financial-data-analyst/);
  assert.match(brief, /360.000 TL/);
  assert.match(brief, /Maliyet verisi olmadan kâr/);
  assert.doesNotMatch(brief, /Şikâyeti konu/);
});

test('unknown repository or mismatched scenario fails explicitly', () => {
  const { buildBrief } = load();
  assert.throws(() => buildBrief('missing', 'support'), /Geçerli bir depo/);
  assert.throws(() => buildBrief('knowledge', 'finance'), /Geçerli bir depo/);
});

test('saved notes are escaped before HTML rendering', () => {
  const html = load(JSON.stringify({ knowledge: { status: 'Uygun', note: '<img src=x onerror=alert(1)>' } })).page();
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(!html.includes('<img src=x'));
  assert.ok(html.includes('>Uygun</span>'));
});

test('page remains usable when browser storage is malformed or blocked', () => {
  for (const app of [load('not json'), load('null'), load('[]'), load(null, true)]) {
    const html = app.page();
    assert.equal((html.match(/class="gh-source"/g) || []).length, 5);
    assert.match(html, /ajan çalıştırmaz ve API’ye bağlanmaz/);
    assert.match(html, /id="gh-copy" disabled/);
  }
});
