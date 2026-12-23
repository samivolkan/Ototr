import test from 'node:test';
import assert from 'node:assert/strict';
import {opportunities} from './opportunities.mjs';
test('groups qualifying queries by page and ranks by impressions',()=>{
 const result=opportunities([
  {keys:['a','/one'],position:35,impressions:10,clicks:0},
  {keys:['b','/one'],position:60,impressions:30,clicks:1},
  {keys:['c','/two'],position:12,impressions:500,clicks:2}
 ]);
 assert.equal(result.length,1);
 assert.equal(result[0].impressions,40);
 assert.equal(result[0].groups['51+'],1);
});
test('empty and invalid data do not create opportunities',()=>assert.deepEqual(opportunities([{}, {keys:['x','y'],position:NaN,impressions:1}]),[]));

import {searchIntent,suggest,contentEvidence} from './opportunities.mjs';
test('intent suggestions distinguish service and information',()=>{
 assert.equal(searchIntent('oto ekspertiz fiyatı'),'Hizmet / yerel');
 assert.equal(searchIntent('ekspertiz raporu nasıl okunur'),'Bilgi');
 assert.equal(searchIntent('xyz'),'Belirsiz');
 assert.match(suggest('randevu fiyatı').change,/fiyat/);
});
test('content evidence excludes scripts and marks missing words',()=>{
 const result=contentEvidence('<h1>Rapor</h1><script>fiyat</script>',[{query:'rapor fiyat'}]);
 assert.deepEqual(result.headings,['Rapor']);
 assert.equal(result.queries[0].possibleGap,true);
});

import {measureOpportunities} from './workspace.mjs';
test('measurement uses the requested page and preserves missing queries',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async(_url,options)=>{
   const body=JSON.parse(options.body);
   assert.equal(body.dimensionFilterGroups[0].filters[0].expression,'https://ototr.com/blog/test');
   return Response.json({rows:[{keys:['rapor'],clicks:2,impressions:20,ctr:0.1,position:40}]});
 };
 try{
   const result=await measureOpportunities('test','sc-domain:ototr.com',{
     start:'2026-10-01',end:'2026-10-28',
     cohort:[{page:'https://ototr.com/blog/test',queries:['rapor','eksik']}]
   });
   assert.equal(result.results[0].queries[0].metrics.impressions,20);
   assert.equal(result.results[0].queries[1].metrics,null);
 }finally{globalThis.fetch=original;}
});

import {fetchContentPage,safeContentUrl} from './opportunities.mjs';
test('follows same-origin redirects and rejects external destinations',async()=>{
 const seen=[];
 const result=await fetchContentPage('https://ototr.com/paketler',async url=>{
   seen.push(url);
   return seen.length===1?new Response(null,{status:301,headers:{location:'/paketler/'}}):new Response('ok');
 });
 assert.equal(await result.text(),'ok');
 assert.deepEqual(seen,['https://ototr.com/paketler','https://ototr.com/paketler/']);
 await assert.rejects(fetchContentPage('https://ototr.com/',async()=>new Response(null,{status:302,headers:{location:'https://example.org/'}})));
 assert.throws(()=>safeContentUrl('http://ototr.com/'));
});
