import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';
const root=new URL('../../isler/alt2/',import.meta.url);
const snapshot=JSON.parse(await fs.readFile(new URL('snapshot.json',root),'utf8'));
test('Alt 2 assets stay pinned to the requested historical reference',async()=>{
 assert.equal(snapshot.sourceCommit,'feffb11e2040503b754164138f8d9a53d82557dd');
 for(const [file,entry] of Object.entries(snapshot.assets)){
  assert.equal(createHash('sha256').update(await fs.readFile(new URL(file,root))).digest('hex'),entry.sha256,file);
  if(!entry.adapted)assert.equal(entry.sha256,entry.sourceSha256,file);
 }
});
test('Alt 2 is an isolated demo with a dedicated encrypted room connection',async()=>{
 const html=await fs.readFile(new URL('index.html',root),'utf8');
 assert.match(html,/data-task2-alt2/);assert.match(html,/connect-src https:\/\/bsjkohwbtrfwrqcyhsfz\.supabase\.co;/);assert.doesNotMatch(html,/runtime-config\.js/);
 const boot=await fs.readFile(new URL('snapshot-boot.js',root),'utf8');assert.match(boot,/searchParams\.set\('demo','task'\)/);
 const code=await fs.readFile(new URL('assets/index-VCeMV535.js',root),'utf8');
 assert.ok(code.includes(snapshot.storagePrefix+'ototr.isler.public-task-demo.v1'));
 assert.ok(!code.includes('"ototr.isler.public-task-demo.v1"'));
 for(const file of ['manifest.webmanifest','demo-task.webmanifest','public-task-demo.webmanifest']){
  const manifest=JSON.parse(await fs.readFile(new URL(file,root),'utf8'));assert.equal(manifest.name,'OTOTR Alt 2');assert.equal(manifest.start_url,'./?demo=task#projects');
 }
});
test('ERP navigation exposes Alt 2 separately while actual TASK keeps its authenticated entry',async()=>{
 const core=await fs.readFile(new URL('../../assets/app-core.js',import.meta.url),'utf8');
 assert.match(core,/\["task-alt2", "Alt 2", "copy"\]/);assert.match(core,/location\.assign\('isler\/alt2\/\?demo=task#projects'\)/);
 assert.match(core,/location\.assign\('isler\/app\/#home'\)/);
 const gate=await fs.readFile(new URL('../../scripts/apply-erp-access-gate.cjs',import.meta.url),'utf8');assert.ok(gate.includes("'isler','alt2','index.html'"));assert.ok(gate.includes('connect-src https://bsjkohwbtrfwrqcyhsfz.supabase.co'));
});
