import test from 'node:test';import assert from 'node:assert/strict';
import {sourceState,gscRequest,parseGsc,fetchPilot,auditDocument,pilotPages} from '../supabase/functions/seo-pipeline/core.mjs';
import {pathToFileURL} from 'node:url';
const {parseHTML}=await import(pathToFileURL(process.env.OTOTR_LINKEDOM_MODULE).href);
const m={id:'nilufer',domain:'ototr.com',page_url:pilotPages.nilufer,verified_at:'2026-12-06',gsc_property:'sc-domain:ototr.com'};
test('source contract excludes wrong branches, demo, and unavailable metrics',()=>{
 assert.equal(sourceState(m,'gsc',{mapping_id:'gebze',source:'gsc',payload:{mode:'api',metrics:{clicks:99}}}).metrics,null);
 assert.equal(sourceState(m,'gsc',{mapping_id:m.id,source:'gsc',payload:{mode:'demo',metrics:{clicks:99}}}).metrics,null);
 const row={mapping_id:m.id,source:'gsc',payload:{mode:'api',metrics:{clicks:4}},last_error:'TIMEOUT',last_success_at:'old'};
 assert.equal(sourceState(m,'gsc',row).integrity,'stale_error');assert.equal(sourceState(m,'gsc',row).lastSuccessAt,'old');
});
test('GSC binds exact page, refuses unverified property and malformed periods',()=>{
 const q=gscRequest(m,'2026-11-01','2026-11-30');assert.equal(q.body.dimensionFilterGroups[0].filters[0].expression,m.page_url);
 assert.throws(()=>gscRequest({...m,verified_at:null},'2026-11-01','2026-11-30'),/MAPPING/);
 assert.throws(()=>gscRequest({...m,gsc_property:'sc-domain:other.com'},'2026-11-01','2026-11-30'),/PROPERTY/);
 assert.throws(()=>gscRequest(m,'2026-02-30','2026-03-02'));
});
test('empty GSC is no rows, missing metrics are rejected, dates never invented',()=>{
 assert.equal(parseGsc({},'2026-11-01','2026-11-30').metrics,null);
 assert.throws(()=>parseGsc({rows:[{keys:['2026-11-01'],clicks:1}]},'2026-11-01','2026-11-30'),/INTEGRITY/);
 const r={keys:['2026-11-04'],clicks:1,impressions:20,ctr:.05,position:3};
 assert.equal(parseGsc({rows:[r]},'2026-11-01','2026-11-30').dataThrough,'2026-11-04');
 assert.throws(()=>parseGsc({rows:[r,r]},'2026-11-01','2026-11-30'),/INTEGRITY/);
});
test('provider produces six evidence checks and detects missing / noindex / wrong canonical',()=>{
 const {document}=parseHTML('<html><head><title>Nilüfer</title><meta name="description" content="Ekspertiz"><link rel="canonical" href="'+m.page_url+'"></head><body><h1>Nilüfer</h1></body></html>');
 const checks=auditDocument(document,m.page_url);assert.equal(checks.length,6);assert.ok(checks.every(c=>c.result==='pass'&&c.source&&c.verify&&c.evidence));
 const bad=auditDocument(parseHTML('<html><meta name="robots" content="NOINDEX"></html>').document,m.page_url,true);assert.equal(bad.filter(c=>c.result==='fail').length,6);
});
test('fetch does not follow redirects, external inputs, errors or huge pages',async()=>{
 let calls=0;const fetcher=async(url,opts)=>{calls++;assert.equal(opts.redirect,'manual');return new Response('',{status:302});};
 await assert.rejects(fetchPilot(m,fetcher),/HTTP_302/);
 await assert.rejects(fetchPilot({...m,page_url:'http://127.0.0.1'},fetcher),/MAPPING/);assert.equal(calls,1);
 await assert.rejects(fetchPilot(m,async()=>new Response('blocked',{status:403})),/HTTP_403/);
 await assert.rejects(fetchPilot(m,async()=>new Response('x'.repeat(2000001),{headers:{'Content-Type':'text/html'}})),/PAGE_TOO_LARGE/);
});
