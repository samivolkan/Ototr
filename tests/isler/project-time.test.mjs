import test from 'node:test';
import assert from 'node:assert/strict';
import {projectActivityTimestamp} from '../../isler/gr8r/src/core/project-time.mjs';
const now=Date.parse('2026-12-18T20:00:00Z');
test('project activity keeps ERP and new demo epoch timestamps unchanged',()=>{
 assert.equal(projectActivityTimestamp(now,now),now);assert.equal(projectActivityTimestamp(String(now),now),now);
 assert.equal(projectActivityTimestamp('2026-12-17T18:30:00Z',now),Date.parse('2026-12-17T18:30:00Z'));
});
test('legacy project activity in minutes still displays the correct elapsed time',()=>{
 assert.equal(projectActivityTimestamp(0,now),now);assert.equal(projectActivityTimestamp(30,now),now-30*60000);assert.equal(projectActivityTimestamp('120',now),now-120*60000);
});
test('missing or corrupt project activity cannot crash the entire project page',()=>{
 for(const value of [undefined,null,'','broken',NaN,Infinity,-1,1e100,{}])assert.equal(projectActivityTimestamp(value,now),null,String(value));
});
