import { findings, branches, series } from '../src/seoDesk.mjs';
import test from 'node:test';
import { choices, resolveProfile } from '../../../supabase/functions/seo-search/profiles.mjs';
test('profile picker verifies visible brand and prevents stale or reserved matches', () => {
  const b = { url: 'https://ototr.com/bursa/inegol/oto-ekspertiz' },
    loc = { title: 'OTOTR İnegöl', name: 'locations/123', websiteUri: b.url };
  const catalog = [
    loc,
    { ...loc, name: 'locations/456', title: 'Other' },
    { ...loc, name: 'locations/789', openInfo: { status: 'CLOSED_PERMANENTLY' } }
  ];
  assert.equal(choices(catalog).length, 1);
  assert.equal(resolveProfile(b, '', catalog, { [b.url]: { key: 'locations/456' } }), null);
  assert.equal(resolveProfile(b, '', catalog, { [b.url]: { key: loc.name } }), loc);
  assert.equal(resolveProfile(b, '', catalog, { other: { key: loc.name } }), null);
});
import assert from 'node:assert/strict';
const url = 'https://example.com/a';
const fixture = () => ({
  inventory: { branches: [{ url, name: 'Test', inSitemap: true }], urls: [url] },
  performance: {
    byBranch: { [url]: { total: { clicks: 1, impressions: 200, ctr: 0.005 }, previous: { clicks: 5 } } }
  },
  inspections: { rows: [{ url, state: 'excluded', reason: '403' }] },
  links: [{ id: 'test', property: 'sc-domain:other.com', url: 'https://other.com/', label: 'Other' }]
});
test('separate manual coverage and show real unknown when not inspected', () => {
  const data = fixture(),
    rows = branches(data);
  assert.equal(rows.length, 2);
  assert.equal(rows[1].state, 'unknown');
  assert.equal(rows[1].metric, undefined);
  assert.equal(data.inventory.urls.length, 1);
});
test('workflow stores by evidence and distinguishes unknown from issues', () => {
  const data = fixture(),
    items = findings(data);
  assert.equal(items.filter((i) => i.fingerprint.startsWith('index|')).length, 1);
  assert.equal(items.length, 4);
  data.work = [{ fingerprint: items[0].fingerprint, stage: 'done' }];
  assert.equal(findings(data).at(-1).stage, 'done');
  data.inspections.rows[0].state = 'indexed';
  assert.equal(findings(data).length, 3);
});
test('comparison is aligned to calendar including missing dates', () => {
  const days = series({
    start: '2026-04-01',
    end: '2026-04-05',
    prevStart: '2026-03-27',
    days: [{ key: '2026-04-03', clicks: 1 }],
    priorDays: [{ key: '2026-03-29', clicks: 0 }]
  });
  assert.equal(days.length, 5);
  assert.equal(days[0].current, undefined);
  assert.equal(days[2].current.clicks, 1);
  assert.equal(days[2].previous.clicks, 0);
});
