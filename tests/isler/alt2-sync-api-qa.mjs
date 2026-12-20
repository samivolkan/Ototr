import assert from 'node:assert/strict';
import {createCode,roomKeys,seal,unseal,rpc,mergeShared} from '../../isler/alt2/demo-sync-core.mjs';
const one=await roomKeys(createCode()),two=await roomKeys(createCode());
const original={schema:1,data:{members:[],projects:[],tasks:[]},handoffs:{}};
try{
 const created=await rpc('create',one,{p_ciphertext:await seal(one,original)});assert.equal(created.version,1);assert.deepEqual(await unseal(one,created.ciphertext),original);
 const denied=await rpc('read',{...one,access:two.access},{p_known_version:-1});assert.equal(denied.found,false);
 const missing=await rpc('read',two,{p_known_version:-1});assert.equal(missing.found,false);
 const fresh=await rpc('read',one,{p_known_version:1});assert.equal(fresh.ciphertext,null);
 const next=structuredClone(original);next.data.tasks.push({id:'qa',title:'Geçici şifreli test'});
 const saved=await rpc('write',one,{p_expected_version:1,p_ciphertext:await seal(one,next)});assert.equal(saved.version,2);
 const rejected=await rpc('write',one,{p_expected_version:1,p_ciphertext:await seal(one,original)});assert.equal(rejected.conflict,true);
 assert.deepEqual(await unseal(one,(await rpc('read',one,{p_known_version:1})).ciphertext),next);
 await assert.rejects(()=>unseal(two,created.ciphertext));
 const base={...original,data:{...original.data,tasks:[{id:'one',title:'base'}]}};const l=structuredClone(base),r=structuredClone(base);l.data.tasks[0].title='local';r.data.tasks[0].title='remote';assert.throws(()=>mergeShared(base,l,r));
 const a=structuredClone(base),b=structuredClone(base);a.data.tasks.push({id:'2'});b.data.tasks.push({id:'3'});assert.deepEqual(mergeShared(base,a,b).data.tasks.map(t=>t.id).sort(),['2','3','one']);
 console.log('Live encrypted RPC: room isolation, wrong key denial, version conflict and independent merge PASS');
}finally{await rpc('close',one);await rpc('close',two);assert.equal((await rpc('read',one,{p_known_version:-1})).found,false);console.log('Only test room removed');}
