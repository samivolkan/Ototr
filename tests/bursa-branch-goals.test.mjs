import test from 'node:test';
import assert from 'node:assert/strict';
import {branchId,createGoalsApi,loadReviewCounts,monthKey,reviewActuals} from '../assets/bursa-branch-goals.mjs';

const december = () => new Date('2026-12-04T09:00:00Z');
const review = (reviewId,createTime) => ({reviewId,createTime});

test('uses Istanbul months, all pages and the current total', async () => {
  const requests = [];
  const snapshot = await loadReviewCounts(async (action,payload) => {
    requests.push({action,payload});
    return payload.page_token
      ? {totalReviewCount:3,reviews:[review('c','2026-10-05T15:00:00Z')]}
      : {totalReviewCount:3,nextPageToken:'p2',reviews:[
        review('a','2026-11-30T21:00:00Z'),review('b','2026-11-30T20:59:59Z')
      ]};
  },december);
  assert.equal(monthKey(new Date('2026-11-30T21:00:00Z')),'2026-12');
  assert.equal(requests[0].action,'reviews');
  assert.equal(requests[0].payload.branch_id,branchId);
  assert.equal(requests[1].payload.page_token,'p2');
  assert.deepEqual(reviewActuals(snapshot,'2026-12'),{reviewTotal:3,reviewNew:1});
  assert.deepEqual(reviewActuals(snapshot,'2026-11'),{reviewTotal:null,reviewNew:1});
  assert.deepEqual(reviewActuals(snapshot,'2026-09'),{reviewTotal:null,reviewNew:0});
  assert.deepEqual(reviewActuals(snapshot,'2027-01'),{reviewTotal:null,reviewNew:null});
});

test('rejects a truncated, duplicate or malformed feed and accepts verified zero', async () => {
  await assert.rejects(loadReviewCounts(async () => ({totalReviewCount:1,reviews:[]})),/eşleşmedi/);
  const duplicate = review('a','2026-12-02T10:00:00Z');
  await assert.rejects(loadReviewCounts(async () => ({totalReviewCount:2,reviews:[duplicate,duplicate]})),/kimlikleri/);
  await assert.rejects(loadReviewCounts(async () => ({totalReviewCount:1,reviews:[review('x','')]})),/tarihleri/);
  await assert.rejects(loadReviewCounts(async () => ({totalReviewCount:0,nextPageToken:'again'})),/sayfaları/);
  const empty = await loadReviewCounts(async () => ({totalReviewCount:0}),december);
  assert.deepEqual(reviewActuals(empty,'2026-12'),{reviewTotal:0,reviewNew:0});
  assert.deepEqual(reviewActuals(null,'2026-12'),{reviewTotal:null,reviewNew:null});
});

test('saves the explicit branch and month with a version and never writes Google actuals', async () => {
  const calls = [];
  const api = createGoalsApi({rpc:async (name,payload) => {
    calls.push({name,payload});
    return {data:{version:4}};
  }});
  await api.read('2026-11');
  await api.save('2026-12',3,[
    {id:'reviewNew',name:'Yeni yorum',unit:'adet',target:12,actual:7,google:true},
    {id:'cash',name:'Kasa',unit:'TL',target:100,actual:25}
  ]);
  assert.deepEqual(calls[0],{name:'branch_performance_read',payload:{p_branch:branchId,p_month:'2026-11-01'}});
  assert.equal(calls[1].payload.p_branch,branchId);
  assert.equal(calls[1].payload.p_month,'2026-12-01');
  assert.equal(calls[1].payload.p_expected_version,3);
  assert.equal(calls[1].payload.p_items[0].actual,null);
  assert.equal(calls[1].payload.p_items[1].actual,25);
});

test('Google requests use the ERP session and only CORS-allowed headers', async t => {
  const fakeClient = {
    supabaseKey:'public-test-key',
    auth:{getSession:async () => ({data:{session:{access_token:'synthetic-session'}}})}
  };
  const request = t.mock.method(globalThis,'fetch',async () => ({
    ok:true,json:async () => ({totalReviewCount:0})
  }));
  const api = createGoalsApi(fakeClient);
  assert.deepEqual(await api.reviewRequest('reviews',{branch_id:branchId}),{totalReviewCount:0});
  const [url, options] = request.mock.calls[0].arguments;
  assert.ok(url.endsWith('/google-business-oauth'));
  assert.deepEqual(Object.keys(options.headers).map(key=>key.toLowerCase()).sort(),[
    'apikey','authorization','content-type'
  ]);
  assert.equal(options.headers.Authorization,'Bearer synthetic-session');
});

