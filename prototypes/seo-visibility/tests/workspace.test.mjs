import test from 'node:test';
import { chooseModel, needsReview } from '../../../supabase/functions/seo-search/workspace.mjs';
test('daily AI is owner opt-in and runs for new final periods only', () => {
  const row = { performance: { end: '2026-12-12' } };
  assert.equal(needsReview(row), false);
  row.seo_auto_review = true;
  assert.equal(needsReview(row), true);
  row.seo_ai_note = { period: ['2026-11-15', '2026-12-12'] };
  assert.equal(needsReview(row), false);
  row.performance.end = '2026-12-13';
  row.errors = { performance: 'GOOGLE_429' };
  assert.equal(needsReview(row), false);
});
test('AI selects only an accessible compact model for SEO', async (t) => {
  t.mock.method(
    globalThis,
    'fetch',
    async () => new Response(JSON.stringify({ data: [{ id: 'gpt-5.4-mini' }, { id: 'unapproved' }] }))
  );
  assert.equal(await chooseModel('test', 'gpt-5-mini'), 'gpt-5.4-mini');
});

import assert from 'node:assert/strict';
import {
  target,
  params,
  linkInput,
  inspect,
  properties,
  payload,
  review,
  maps,
  explore,
  snapshot
} from '../../../supabase/functions/seo-search/workspace.mjs';
const site = 'sc-domain:example.org',
  url = 'https://example.org/branch',
  period = { start: '2026-11-01', end: '2026-11-07' };
const ok = (value) => new Response(JSON.stringify(value), { status: 200 });
test('scope and duplicate checks precede calls', () => {
  for (const s of [
    'https://example.org.test/',
    'https://xexample.org',
    'http://example.org',
    'https://u@example.org/',
    'https://example.org/?q=thing',
    'https://example.org/#f'
  ])
    assert.throws(() => target(s, site));
  assert.equal(target('https://a.example.org/', site), 'https://a.example.org/');
  assert.throws(() => target(url, 'https://example.org/other/'));
  assert.throws(() => linkInput({ url, property: site, label: 'Example' }, [{ url: url + '/' }]), /AUTOMATIC/);
});
test('disallow invalid dates and booleans masquerading as query parameters', () => {
  assert.throws(() => params({ ...period, start: '2026-02-30' }, site));
  assert.throws(() => params({ ...period, query: true }, site));
  assert.throws(() => params({ ...period, device: 'phone' }, site));
  assert.throws(() => params({ ...period, dimension: 'foo' }, site));
  assert.equal(params(period, site).prevStart, '2026-10-25');
});
test('read-only Google sites filter, maps, inspection and link checks', async (t) => {
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    assert.equal(new URL(u).protocol, 'https:');
    if (u.endsWith('/sites'))
      return ok({
        siteEntry: [
          { siteUrl: site, permissionLevel: 'siteOwner' },
          { siteUrl: 'sc-domain:other.org', permissionLevel: 'siteUnverifiedUser' }
        ]
      });
    if (u.endsWith('/sitemaps'))
      return ok({ sitemap: [{ path: 'x', contents: [{ type: 'web', submitted: '20' }] }] });
    if (u.endsWith(':inspect'))
      return ok({
        inspectionResult: {
          indexStatusResult: { verdict: 'NEUTRAL', pageFetchState: 'ACCESS_FORBIDDEN' },
          inspectionResultLink: 'https://other.example/'
        }
      });
    assert.equal(JSON.parse(o.body).dimensionFilterGroups[0].filters[0].expression, url);
    return ok({});
  });
  assert.equal((await properties('x')).length, 1);
  assert.equal((await maps('x', site))[0].pages, '20');
  const r = await snapshot('x', { property: site, url }, period);
  assert.equal(r.check.state, 'excluded');
  assert.equal(r.check.consoleLink, undefined);
  assert.equal(r.report.total, null);
  await assert.rejects(inspect('x', site, 'https://b.org'), /WRONG_SITE/);
});
test('Google API errors and missing values never become zeros', async (t) => {
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    const d = JSON.parse(o.body);
    calls.push(d);
    return ok({ rows: d.dimensions.includes('device') ? Array(1001).fill({ keys: ['MOBILE'], clicks: 7 }) : [] });
  });
  const r = await explore('x', site, { ...period, dimension: 'device', query: 'abc', page: url, exactPage: true });
  assert.equal(r.rows.length, 1000);
  assert.equal(r.more, true);
  assert.equal(r.total, null);
  assert(
    calls.every(
      (d) =>
        d.dimensionFilterGroups[0].filters[1].operator === 'equals' && d.type === 'web' && d.dataState === 'final'
    )
  );
  assert(calls.some((d) => d.startDate === '2026-10-25'));
});
test('AI uses only server totals under coded labels without queries, names or URLs', async (t) => {
  const at = new Date().toISOString(),
    total = { impressions: 150, clicks: 3, position: 8, ctr: 0.02 };
  const row = {
    inventory: { branches: [{ url, name: 'private' }], at },
    inspections: { rows: [{ url, state: 'indexed' }], at },
    performance: { site: { total, queries: [{ key: 'hide' }] }, byBranch: { [url]: { total } }, ...period, at }
  };
  t.mock.method(globalThis, 'fetch', async (u, o) => {
    assert.equal(u, 'https://api.openai.com/v1/responses');
    const b = JSON.parse(o.body);
    assert.equal(b.store, false);
    assert.doesNotMatch(b.input, /example|private|hide/);
    assert.equal(JSON.parse(b.input).branches[0].id, 'S1');
    assert.equal(b.text.format.type, 'json_schema');
    const answer = {
      cards: [
        {
          id: 'S1',
          title: 'Test',
          action: 'İncele',
          check: 'Kontrol',
          hypothesis: 'Olasılık',
          now: { clicks: 11111 }
        }
      ]
    };
    return ok({
      status: 'completed',
      output: [{ content: [{ type: 'output_text', text: JSON.stringify(answer) }] }]
    });
  });
  const note = await review(row, 'test', 'gpt-5-mini');
  assert.equal(note.cards[0].title, 'Test');
  assert.equal(note.cards[0].now.clicks, 3);
  assert.throws(() => payload({ ...row, errors: { inspections: 'FAIL' } }));
  await assert.rejects(review(row, '', ''), /AI_NOT_READY/);
});
