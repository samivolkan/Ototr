import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {officeStations,overallProgress,validOperationSnapshot,stageOrder} from '../ajan-ofisi/office-stations-model.mjs';
import {createOperationSource} from '../ajan-ofisi/office-operation-source.mjs';
import {goalActual} from '../ajan-ofisi/reporter-model.mjs';
test('performance reuses scoped reporter actuals; incomplete network and stale rows stay unknown',()=>{
 const section={rows:[{branch:'b1',fresh:true,values:{count:0}}]};
 assert.equal(goalActual(section,{dimension:'branch',scope:'b1',metric:'count'}),0);
 assert.equal(goalActual(section,{dimension:'network',scope:'*',metric:'count'}),null);
 assert.equal(goalActual({rows:[{branch:'b1',fresh:false,values:{count:99}}]},{dimension:'branch',scope:'b1',metric:'count'}),null);
});
test('13 stations retain legacy identities and resolve existing detail pages',()=>{
 assert.equal(new Set(officeStations.map(s=>s.id)).size,13);
 assert.equal(officeStations.find(s=>s.id==='GUARD').name,'Raportör');
 assert.equal(officeStations.find(s=>s.id==='LEGAL').name,'Hukuk Ajanı');
 assert.deepEqual(['Merkez birimleri','Koordinasyon','Günlük icra'].map(row=>officeStations.filter(s=>s.row===row).length),[4,4,5]);
 for(const s of officeStations)assert.ok(existsSync(new URL('../ajan-ofisi/'+s.href.split('?')[0],import.meta.url)),s.href);
 assert.deepEqual(stageOrder.slice(-2),['presentation','delivery']);
});
test('overall percent uses ERP only, preserving zero and rejecting invented averages',()=>{
 assert.equal(overallProgress({erpProgress:{pct:0}}),0);
 assert.equal(overallProgress({erpProgress:{pct:25}}),25);
 assert.equal(overallProgress({tasks:[{pct:85},{pct:15},{pct:55}]}),null);
 for(const pct of [null,undefined,'0',NaN,101,-1])assert.equal(overallProgress({erpProgress:{pct}}),null);
});
test('snapshot rejects stale, invalid or absent operation data',()=>{
 const now=Date.now(),base={ok:true,cases:[{id:'a',plate:'TEST',tasks:[]}],observedAt:new Date(now).toISOString()};
 assert.equal(validOperationSnapshot(base,now),true);
 assert.equal(validOperationSnapshot({...base,observedAt:new Date(now-90001).toISOString()},now),false);
 assert.equal(validOperationSnapshot({...base,cases:[{}]},now),false);
 assert.equal(validOperationSnapshot({...base,ok:false},now),false);
});
test('source accepts only requested same-origin messages from the opened ERP window',()=>{
 const events={},timers=[],sent=[],changes=[];let next=0;
 const popup={closed:false,postMessage:(data,origin)=>sent.push({data,origin})};
 const win={document:{hidden:false,addEventListener(){}},location:{origin:'https://example.test',href:'https://example.test/ajan-ofisi/'},crypto:{randomUUID:()=>String(++next)},open:()=>popup,addEventListener:(name,fn)=>events[name]=fn,setInterval:(fn)=>timers.push(fn)};
 const source=createOperationSource(d=>changes.push(d),win);source.connect();
 const data={type:'ototr-operation-snapshot',requestId:'1',ok:true,cases:[{id:'a',plate:'TEST',tasks:[],erpProgress:{pct:0}}],observedAt:new Date().toISOString()};
 events.message({origin:'https://evil.test',source:popup,data});assert.equal(changes.length,1);
 events.message({origin:win.location.origin,source:{},data});assert.equal(changes.length,1);
 events.message({origin:win.location.origin,source:popup,data});assert.equal(changes.at(-1).cases[0].erpProgress.pct,0);
 source.request();source.request();
 events.message({origin:win.location.origin,source:popup,data:{...data,requestId:'3',cases:[]}});
 events.message({origin:win.location.origin,source:popup,data:{...data,requestId:'2'}});assert.deepEqual(changes.at(-1).cases,[]);
 popup.closed=true;timers[1]();assert.equal(changes.at(-1).observedAt,null);
 assert.ok(sent.every(x=>x.data.type==='ototr-operation-read'));
});

import {renderPerformance} from '../ajan-ofisi/kpi-performance-view.mjs';
test('KPI display preserves reporting ownership and missing source states',()=>{
 const perf=officeStations.find(s=>s.id==='PERF'),reporter=officeStations.find(s=>s.id==='GUARD');
 assert.equal(perf.name,'KPI ve Performans');assert.equal(perf.href,'kpi-performance.html');assert.equal(perf.source,undefined);assert.equal(reporter.href,'reporter.html');
 assert.match(renderPerformance([],false),/Rapor kaynağı doğrulanmadı/);
 const reports=[{period:'daily',period_start:'2026-11-30',snapshot:{sections:[{name:'<script>test</script>',rows:[{branch:'b1',fresh:false,values:{count:99}}],metrics:[{id:'count',label:'İşlem'}],config:{goals:[{metric:'count',period:'daily',dimension:'branch',scope:'b1',value:10,direction:'min'}]}}]}}];
 const html=renderPerformance(reports,true);assert.match(html,/Gerçekleşen Veri yok/);assert(!html.includes('<script>'));assert(!html.includes('<form'));assert(!html.includes('Gerçekleşen 99'));
});
