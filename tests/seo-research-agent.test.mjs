import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import management from '../ajan-ofisi/management-data.mjs';
import {agents,validateContent,selectKnowledge} from '../ajan-ofisi/seo-knowledge-core.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('SEO-04 is unique in both catalogs and remains outside automatic execution',()=>{
 const data=JSON.parse(read('ajan-ofisi/office-data.json'));const sandbox={window:{}};vm.runInNewContext(read('ajan-ofisi/office-data.js'),sandbox);
 assert.deepEqual(JSON.parse(JSON.stringify(sandbox.window.OFFICE_DATA)),data);
 assert.equal(data.departments.flatMap(d=>d.agents).filter(a=>a.id==='SEO-04').length,1);
 assert.equal(data.departments.find(d=>d.id==='SEO').active,false);
 assert.equal(management.modules.flatMap(m=>m.agents).filter(a=>a.id==='SEO-04').length,1);
 assert.match(read('ajan-ofisi/office.js'),/seo-workspace.html\?agent=SEO-04/);
});
test('SEO-04 education scope is accepted without leaking it to other agents',()=>{
 assert.ok(agents.includes('SEO-04'));
 const doc=validateContent({title:'Araştırma',body:'Kanıt kontrolü',category:'brand',branch:'all',agent:'SEO-04',change_note:'İlk sürüm'});
 const rows=[{...doc,document_id:'test',version:1,approved_revision:1}];
 assert.equal(selectKnowledge(rows,{agent:'SEO-04'}).sources.length,1);
 assert.equal(selectKnowledge(rows,{agent:'SEO-01'}).sources.length,0);
});
test('research template preserves existing drafts and no auto-execution is implied',()=>{
 const script=read('ajan-ofisi/seo-workspace.mjs'); assert.match(script,/Mevcut taslağın korunuyor/);assert.match(script,/otomatik araştırma başlatmaz/);
 const rules=read('ajan-ofisi/team/SEO/SEO-04/AGENTS.md');for(const required of ['birincil','geri alma','Ücretli API','kendi kendine onay verme','Erişilemeyen'])assert.ok(rules.includes(required));
});
