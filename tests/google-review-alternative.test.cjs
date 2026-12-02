const { test } = require('node:test');
const assert = require('node:assert/strict');
const { monthsFor, periodRows, monthKey, scopedRows, targetSeries, progress, resolveScopedGoal, BRANCH_IDS } = require('../assets/google-review-alternative.js');
const now = Date.parse('2026-11-16T20:00:00Z');

test('period boundaries use Istanbul months and include the current month', () => {
  assert.equal(monthKey('2026-10-31T22:00:00Z'), '2026-11');
  assert.deepEqual(monthsFor('quarter', now), ['2026-09', '2026-10', '2026-11']);
  assert.deepEqual(monthsFor('month', now), ['2026-11']);
  assert.equal(monthsFor('ytd', now).length, 11);
  assert.equal(monthsFor('year', now)[0], '2025-12');
});
test('period filter excludes invalid dates and future records', () => {
  const rows = ['2026-10-31T22:00:00Z', '2026-10-01', '2026-11-17', null, 'bad'].map(createdAt => ({ createdAt }));
  assert.equal(periodRows(rows, 'month', now).length, 1);
  assert.equal(periodRows(rows, 'quarter', now).length, 2);
});
test('Nilüfer live never includes demo or another branch', () => {
  const rows = [
    { id: 1, branchId: BRANCH_IDS[0], demo: false },
    { id: 2, branchId: BRANCH_IDS[0], demo: true },
    { id: 3, branchId: BRANCH_IDS[1], demo: true },
    { id: 4, branchId: BRANCH_IDS[1], demo: false },
    { id: 5, store: 'Bursa İnegöl', demo: true },
    { id: 6, store: 'Kocaeli Gebze', demo: true },
    // A display name must never override an explicit record identity.
    { id: 7, branch_id: 'unknown-branch', store: 'Bursa Nilüfer', demo: false },
    { id: 8, branch_id: 'unknown-branch', store: 'Kocaeli Gebze', demo: true }
  ];
  assert.deepEqual(scopedRows(rows, BRANCH_IDS[0]).map(r => r.id), [1]);
  assert.deepEqual(scopedRows(rows, BRANCH_IDS[1]).map(r => r.id), [3, 6]);
  assert.deepEqual(scopedRows(rows, BRANCH_IDS[2]).map(r => r.id), [5]);
  assert.deepEqual(scopedRows(rows, 'unrecognized'), []);
});
test('a current live target cannot be fabricated as historical target data', () => {
  const targets = [{ branch_id: BRANCH_IDS[0], month: '2026-11-01', target: 200 }, { branch_id: BRANCH_IDS[1], month: '2026-10-01', target: 99 }];
  assert.deepEqual(targetSeries(['2026-09', '2026-10', '2026-11'], targets, BRANCH_IDS[0], 999), [null, null, 200]);
  assert.deepEqual(targetSeries(['2026-11'], [], BRANCH_IDS[0], 200), [null]);
  assert.deepEqual(targetSeries(['2026-10', '2026-11'], [], BRANCH_IDS[1], 40), [40, 40]);
});
test('progress is honest for missing targets, zero actual and overachievement', () => {
  assert.equal(progress(14, 200), 7);
  assert.equal(progress(0, 200), 0);
  assert.equal(progress(15, null), null);
  assert.equal(progress(250, 200), 125);
});

test('each scope uses its own target or a complete sum of its branch targets', () => {
  const nilufer = {region:'Marmara',city:'Bursa',id:BRANCH_IDS[0]};
  const other = {region:'Marmara',city:'Bursa',id:'branch-custom-test-example'};
  const branches = [nilufer,other];
  const niluferPath = [nilufer.region,nilufer.city,nilufer.id];
  const goals = new Map([[JSON.stringify(niluferPath),{total:250}]]);
  const resolve = (path, units=branches, fallback=()=>null) => resolveScopedGoal(path,units,key=>goals.get(JSON.stringify(key)),fallback);
  assert.deepEqual(resolve([],[]),{target:null,source:null});
  assert.deepEqual(resolve([]),{target:null,source:null});
  for (const [index,path] of [[],['Marmara'],['Marmara','Bursa']].entries()) {
    assert.deepEqual(resolve(path,branches,()=>100),{target:350,source:'branches'});
    const total = 500-index*50;
    goals.set(JSON.stringify(path),{total});
    assert.deepEqual(resolve(path),{target:total,source:'scope'});
  }
  assert.deepEqual(resolve(niluferPath,[nilufer]),{target:250,source:'scope'});
});

 test('cumulative achievement compares only months with recorded targets', () => {
 const { cumulativeProgress } = require('../assets/google-review-alternative.js');
 assert.deepEqual(cumulativeProgress([76,42,27],[null,50,205]), {achieved:[null,42,69],planned:[null,50,255]});
 assert.deepEqual(cumulativeProgress([3,9,4],[0,null,2]), {achieved:[3,null,7],planned:[0,null,2]});
 });
