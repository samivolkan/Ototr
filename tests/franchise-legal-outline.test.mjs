import test from 'node:test';
import assert from 'node:assert/strict';
import {buildLegalOutline} from '../gm-franchise/legal-outline.mjs';

test('all contract clauses appear exactly once in the outline',()=>{
  const clauses=Array.from({length:35},(_,i)=>({id:String(i+1),title:'Madde '+(i+1)}));
  const groups=buildLegalOutline(clauses);
  assert.equal(groups.length,7);
  assert.deepEqual(groups.flatMap(g=>g.items.map(c=>c.id)).sort(),clauses.map(c=>c.id).sort());
});

test('new clauses remain reachable without a predefined group',()=>{
  const extra={id:'36',title:'Yeni madde'};
  assert.deepEqual(buildLegalOutline([extra]),[{title:'Diğer maddeler',items:[extra]}]);
});
