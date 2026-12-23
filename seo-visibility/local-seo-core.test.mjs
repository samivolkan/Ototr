import test from 'node:test';
import assert from 'node:assert/strict';
import {parseGrid,compareGrid,risks,plan,selectGoogleSources} from './local-seo-core.mjs';
const header='branch,query,lat,lon,rank,date\n';
test('compares only matching branch, query and coordinates',()=>{
  const rows=parseGrid(header+'nilufer,"oto, ekspertiz",40,29,5,2026-12-01\nnilufer,"oto, ekspertiz",40,29,2,2026-12-20\nnilufer,"oto, ekspertiz",41,29,1,2026-12-20\ngebze,other,40,29,1,2026-12-20');
  const [g]=compareGrid(rows,'nilufer');
  assert.equal(g.points,2);assert.equal(g.matched,1);
  assert.equal(g.top3,1);assert.equal(g.previousMatchedTop3,0);assert.equal(g.matchedTop3,1);
  assert.deepEqual(compareGrid(rows,'inegol'),[]);
});
test('rejects invalid, duplicate and incomplete observations',()=>{
  for(const row of ['nilufer,x,40,29,0,2026-12-01','nilufer,x,40,29,,2026-12-01',
    'nilufer,x,91,29,1,2026-12-01','nilufer,x,40,29,1,2026-02-31',
    'other,x,40,29,1,2026-12-01','nilufer,x,40,29,1,2026-12-01\nnilufer,x,40,29,1,2026-12-01'])
    assert.throws(()=>parseGrid(header+row));
});
test('risk and plan guidance is available',()=>{assert.ok(risks.length>=8);assert.ok(plan.length>=6);});
test('explicit unranked observations count in the grid denominator',()=>{
  const rows=parseGrid(header+'nilufer,x,40,29,2,2026-12-01\nnilufer,x,41,29,NR,2026-12-01');
  assert.equal(compareGrid(rows,'nilufer')[0].top3,0.5);
});
test('Google data is isolated by exact branch URL',()=>{
  const url='https://ototr.com/bursa/inegol/oto-ekspertiz';
  const data={inventory:{branches:[{url}]},performance:{start:'2026-12-01',end:'2026-12-28',byBranch:{[url]:{total:{clicks:4}}}},
    profiles:{rows:[{url,checked:'2026-12-23',error:'FAILED'}]}};
  assert.equal(selectGoogleSources(data,url).performance.total.clicks,4);
  assert.equal(selectGoogleSources(data,url).profile,null);
  assert.equal(selectGoogleSources(data,'https://ototr.com/other').known,false);
});
