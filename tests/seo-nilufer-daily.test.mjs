import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingUrl, branchUrl, checkPage, getSearchConsole, searchQuery } from '../supabase/functions/seo-reporting/nilufer-daily.mjs';

test('Search Console filters both daily and query data to the exact Nilüfer URL', () => {
  for (const dimension of ['date', 'query']) {
    const query = searchQuery('2026-10-01', '2026-11-25', [dimension], 56);
    assert.equal(query.dataState, 'final');
    assert.deepEqual(query.dimensionFilterGroups[0].filters, [
      { dimension: 'page', operator: 'equals', expression: branchUrl },
    ]);
  }
});

test('absent service credentials are reported as unavailable', async () => {
  await assert.rejects(getSearchConsole(undefined), /GSC_NOT_CONFIGURED/);
  await assert.rejects(getSearchConsole('{}'), /GSC_CREDENTIAL_INVALID/);
});

test('branch health distinguishes transport, canonical, index and booking issues', () => {
  assert.deepEqual(checkPage(branchUrl, 200, '', `<link href="${branchUrl}" rel="canonical"><a href="/randevu?branch=2">Randevu</a>`).flags, []);
  assert.deepEqual(checkPage(branchUrl, 200, 'googlebot: noindex', '<link rel="canonical" href="https://ototr.com/">').flags, ['CANONICAL', 'NOINDEX', 'BOOKING_LINK']);
  assert.deepEqual(checkPage(bookingUrl, 301, '', '').flags, ['HTTP_301']);
});
