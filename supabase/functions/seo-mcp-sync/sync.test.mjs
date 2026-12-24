import test from 'node:test';
import assert from 'node:assert/strict';
import {periodsAt,analyze,measure} from './analysis.mjs';
import {fetchPeriods,PROPERTY} from './mcp.mjs';
test('two nonoverlapping 28-day periods',()=>{
 const [a,b]=periodsAt(Date.parse('2026-12-24T12:00:00Z'));
 assert.equal((Date.parse(a.endDate)-Date.parse(a.startDate))/86400000,27);
 assert.equal((Date.parse(a.startDate)-Date.parse(b.endDate))/86400000,1);
});
test('analysis uses observed evidence and detects overlap',()=>{
 const rows=[{keys:['test','https://ototr.com/a'],clicks:1,impressions:120,position:5},
 {keys:['test','https://ototr.com/b'],clicks:1,impressions:50,position:40}];
 const found=analyze(rows,[{...rows[0],clicks:10}]);
 assert(found.some(f=>f.kind==='overlap'));assert(found.some(f=>f.kind==='loss'));
 assert.equal(measure(rows,'https://ototr.com/a').clicks,1);
 assert.equal(measure(rows,'https://ototr.com/missing'),null);
});
test('MCP fetches property and both periods',async()=>{
 const seen=[];
 const fake=async(url,opt)=>{
  const q=JSON.parse(opt.body);seen.push(q);
  const result=q.method==='initialize'?{serverInfo:{name:'test'}}:
   q.params.name==='sites_list'?{content:[{text:JSON.stringify({siteUrl:PROPERTY})}]}:
   {content:[{text:JSON.stringify({rows:[{keys:['test','https://ototr.com/'],clicks:1,impressions:2,position:3}]})}]};
  return Response.json({jsonrpc:'2.0',id:q.id,result});
 };
 const result=await fetchPeriods('test',periodsAt(),fake);
 assert.equal(result.length,2);assert.equal(seen.length,4);assert.equal(result[0].rows.length,1);
});
