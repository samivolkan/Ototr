import test from 'node:test';import assert from 'node:assert/strict';import {pathToFileURL} from 'node:url';
import {inspectPage,comparePages} from '../ajan-ofisi/seo-audit-extended.mjs';
import {MEMORY_KEY,validateEntry,readMemory,saveEntry,recall} from '../ajan-ofisi/seo-research-memory-core.mjs';
import {coordinatorDecision,noEffects} from '../ajan-ofisi/seo-coordinator-policy.mjs';
const {parseHTML}=await import(pathToFileURL(process.env.OTOTR_LINKEDOM_MODULE).href);
const page=(html,url='https://ototr.com/a')=>inspectPage(parseHTML(html).document,url);
const now=Date.now(),stamp=new Date(now-86400000).toISOString();
const entry=(patch={})=>({id:'r-1',topic:'Nilüfer başlık',branch:'nilufer',summary:'Kaynakta tek bir başlık doğrulandı.',source:'https://ototr.com/a',observedAt:stamp,createdAt:stamp,status:'reviewed',...patch});
test('static checks distinguish missing schema, malformed JSON, decorative alt, mixed resources and fragments',()=>{
 const p=page('<html><head><meta name="viewport" content="width=device-width"><script type="application/ld+json">{bad}</script></head><body><img alt="" src="http://cdn.example/a.png"><img src="a.png"><a href="#missing">x</a></body></html>');const by=id=>p.checks.find(c=>c.rule===id);
 assert.equal(by('structured-data-json').result,'fail');assert.equal(by('image-alt').evidence.missingAlt,1);assert.equal(by('mobile-viewport').result,'pass');assert.equal(by('local-fragments').result,'fail');assert.equal(by('insecure-resources').result,'fail');
 assert.equal(page('<html></html>').checks[0].result,'not_measured');
});
test('duplicate comparison excludes noindex and alternate canonical and rejects duplicate capture URLs',()=>{
 const html='<html><title>Same</title><meta name="description" content="Same"><main>'+('Same body '.repeat(20))+'</main></html>';
 const a=page(html),b=page(html,'https://ototr.com/b');assert.equal(comparePages([a,b]).length,3);
 assert.equal(comparePages([a,{...b,indexable:false}]).length,0);assert.equal(comparePages([a,{...b,canonicalUrl:a.url}]).length,0);
 assert.throws(()=>comparePages([a,a]),/iki kez/);assert.equal(comparePages([page('<html></html>'),page('<html></html>','https://ototr.com/b')]).length,0);
});
test('memory isolates branches, never treats drafts as reviewed, expires at 30 days and surfaces conflicting evidence',()=>{
 assert.equal(recall([entry()],{topic:'  Nilüfer   başlık ',branch:'nilufer'},now).action,'reuse');
 for(const branch of ['gebze','all'])assert.equal(recall([entry()],{topic:'Nilüfer başlık',branch},now).action,'research');
 assert.equal(recall([entry({status:'draft'})],{topic:'Nilüfer başlık',branch:'nilufer'},now).action,'refresh');
 assert.equal(recall([entry({observedAt:new Date(now-31*86400000).toISOString()})],{topic:'Nilüfer başlık',branch:'nilufer'},now).action,'refresh');
 assert.equal(recall([entry(),entry({id:'r-2',summary:'Kaynakta iki farklı başlık var.'})],{topic:'Nilüfer başlık',branch:'nilufer'},now).action,'resolve_conflict');
});
test('storage rejects stale writers, corruption, future timestamps and secret URLs without losing old records',()=>{
 const map=new Map(),storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v)};
 assert.equal(saveEntry(storage,entry(),0).revision,1);assert.equal(saveEntry(storage,entry(),1).entries.length,1);
 assert.throws(()=>saveEntry(storage,entry({id:'r-2'}),0),/Başka sekmede/);assert.equal(readMemory(storage).entries.length,1);
 assert.throws(()=>validateEntry(entry({observedAt:new Date(now+86400000).toISOString()})),/gelecekte/);
 assert.throws(()=>validateEntry(entry({source:'https://example.com/?token=secret'})),/gizli/);
 map.set(MEMORY_KEY,'{bad');assert.throws(()=>readMemory(storage));assert.equal(map.get(MEMORY_KEY),'{bad');
});
test('memory advice cannot grant spending, publication or training approval',()=>{
 const p={action:'research',scope:'seo',cost:0,effects:noEffects(),sources:['https://ototr.com/a'],owner:'SEO-04',deliverable:'Rapor',evidenceStatus:'verified',conflict:false,researchTopic:'Nilüfer başlık',researchBranch:'nilufer'};
 assert.equal(coordinatorDecision(p,[entry()]).research.action,'reuse');assert.equal(coordinatorDecision({...p,action:'spend'},[entry()]).status,'sami_required');
 assert.equal(coordinatorDecision(p,[entry({status:'conflict'})]).status,'needs_revision');assert.equal(coordinatorDecision(p,[entry()]).executionGranted,false);
});
test('research calendar follows Turkey midnight and rejects impossible calendar dates',()=>{
 const at=Date.parse('2026-12-05T22:00:00Z');
 assert.doesNotThrow(()=>validateEntry(entry({observedAt:'2026-12-06',createdAt:'2026-12-05T21:30:00Z'}),at));
 assert.throws(()=>validateEntry(entry({observedAt:'2026-02-30'}),now),/geçersiz/);
});
