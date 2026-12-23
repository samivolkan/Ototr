import test from 'node:test';
import assert from 'node:assert/strict';
import {timingCells,wedge} from '../ajan-ofisi/social-timing-model.mjs';
import {readFile} from 'node:fs/promises';
const now=Date.parse('2026-12-24T12:00:00Z');
const post=(time,reach=100,interactions=5)=>({published_at:time,reach,interactions});
test('groups in Istanbul time and weights by reach',()=>{
 const r=timingCells([post('2026-12-23T21:30:00Z',100,10),post('2026-12-23T21:40:00Z',300,15)],7,now);
 const c=r.cells[3*24];assert.equal(c.count,2);assert.equal(c.rate,6.25);assert.equal(r.recommendations.length,0);
});
test('ignores future, stale and incomplete observations',()=>{
 const r=timingCells([post('2026-12-25T00:00:00Z'),post('2026-10-01T00:00:00Z'),post('2026-12-23T12:00:00Z',0),post('bad')],7,now);
 assert.equal(r.count,0);assert.ok(r.cells.every(c=>c.rate===null));
});
test('only recommends sufficiently sampled time slots',()=>{
 const rows=Array.from({length:10},()=>post('2026-12-23T12:00:00Z'));
 const r=timingCells(rows,7,now);assert.equal(r.recommendations.length,1);assert.equal(r.recommendations[0].rate,5);
});
test('all 168 wedges have valid paths',()=>{
 for(let d=0;d<7;d++)for(let h=0;h<24;h++)assert.match(wedge(d,h),/^M .* Z$/);
});
test('motion controls and reduced-motion styles are wired',async()=>{
 const [html,css,js]=await Promise.all(['social-review.html','social-timing.css','social-timing.mjs'].map(f=>readFile(new URL('../ajan-ofisi/'+f,import.meta.url),'utf8')));
 assert.match(html,/data-motion/);assert.match(css,/prefers-reduced-motion/);
 assert.match(css,/@keyframes timing-sweep/);assert.match(css,/motion-paused/);
 assert.match(js,/matchMedia/);assert.match(js,/aria-pressed/);
});
