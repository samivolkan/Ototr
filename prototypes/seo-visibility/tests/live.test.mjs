import test from 'node:test';
import assert from 'node:assert/strict';
import {inventory,verdict,inspections,performanceReport} from '../../../supabase/functions/seo-search/report.mjs';
import {combine,counts,filterPages} from '../src/searchModel.mjs';
const url='https://ototr.com/bursa/inegol/oto-ekspertiz';
const list=inventory('<urlset><loc>https://ototr.com/</loc><loc>https://ototr.com/</loc><loc>https://elsewhere.example/</loc></urlset>', '<a href="/bursa/oto-ekspertiz"></a><a href="'+url+'"></a>');
test('branch discovery excludes cities, includes missing branch, rejects empty sources',()=>{
 assert.equal(list.urls.length,2);assert.equal(list.branches[0].inSitemap,false);assert.equal(list.branches[0].name,'Bursa İnegöl');
 assert.throws(()=>inventory('',''));assert.throws(()=>inventory('<urlset></urlset>',''));
});
test('unknown is never counted as excluded; matching is by exact URL',()=>{
 assert.deepEqual(['PASS','FAIL','NEUTRAL','PARTIAL',null].map(verdict),['indexed','excluded','excluded','unknown','unknown']);
 const rows=combine({inventory:list,inspections:{rows:[{url,state:'indexed'}]},performance:{pages:[{key:'https://ototr.com/',clicks:8}]}});
 assert.deepEqual(counts(rows),{indexed:1,excluded:0,unknown:1});assert.equal(rows[1].metric,undefined);
 assert.equal(filterPages(rows,'indexed','Şube','inegöl').length,1);assert.equal(filterPages(rows,'excluded','','').length,0);
});
test('partial inspection failure preserves history without assigning a false verdict',async t=>{
 t.mock.method(globalThis,'fetch',async(_u,p)=>JSON.parse(p.body).inspectionUrl===url?Response.json({},{status:429}):Response.json({inspectionResult:{indexStatusResult:{verdict:'PASS'}}}));
 const {rows}=await inspections('test',list.urls,[{url,state:'excluded',checked:'earlier'}]);
 assert.equal(rows[1].state,'unknown');assert.equal(rows[1].lastKnown.state,'excluded');
 await assert.rejects(()=>inspections('test',[url]),/GOOGLE_429/);
});
test('performance uses exact branch page, final dates, independent property totals and previous window',async t=>{
 const requests=[];
 t.mock.method(globalThis,'fetch',async(_u,p)=>{const body=JSON.parse(p.body);requests.push(body);
 return Response.json({rows:[{keys:body.dimensions[0]==='date'?['2026-02-28']:[],clicks:body.dimensionFilterGroups?1:5,impressions:9}]})});
 const report=await performanceReport('test',list.branches);
 assert.equal(report.site.total.clicks,5);assert.equal(report.byBranch[url].total.clicks,1);
 assert.equal(report.start,'2026-02-01');assert.equal(report.prevEnd,'2026-01-31');
 assert.ok(requests.every(r=>r.dataState==='final'&&r.type==='web'));
 assert.equal(requests.filter(r=>r.dimensionFilterGroups?.[0].filters[0].expression===url).length,4);
});
