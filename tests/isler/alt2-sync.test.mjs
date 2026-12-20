import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {createCode,roomKeys,seal,unseal,sharedState,localPacket,mergeShared} from '../../isler/alt2/demo-sync-core.mjs';
const base={schema:1,data:{members:[{id:'a',name:'A',status:'active'},{id:'b',name:'B',status:'active'}],projects:[],tasks:[{id:'t0',key:'T-1',title:'Initial'}]},handoffs:{}};
test('room keys are separated and encrypted packets cannot be decrypted by another room',async()=>{
 const one=await roomKeys(createCode()),two=await roomKeys(createCode());assert.notEqual(one.room,one.access);assert.notEqual(one.room,two.room);const encrypted=await seal(one,base);assert.ok(!encrypted.includes('Initial'));assert.deepEqual(await unseal(one,encrypted),base);await assert.rejects(()=>unseal(two,encrypted));
});
test('remote data keeps the device persona and preferences',()=>{
 const packet={data:{...base.data,me:'b',sessions:['local'],recentSearches:['local']},prefs:{name:'B',theme:'dark'},views:{local:true}};const shared=sharedState(packet,{});assert.equal(shared.data.me,undefined);assert.equal(shared.data.sessions,undefined);const result=localPacket(packet,shared);assert.equal(result.data.me,'b');assert.deepEqual(result.prefs,{name:'B',theme:'dark'});assert.deepEqual(result.views,{local:true});assert.deepEqual(result.data.sessions,['local']);
});
test('concurrent creations preserve both tasks and unique keys; competing changes to the same task stop',()=>{
 const l=structuredClone(base),r=structuredClone(base);l.data.tasks.push({id:'local',key:'T-2'});r.data.tasks.push({id:'remote',key:'T-2'});const result=mergeShared(base,l,r);assert.equal(result.data.tasks.length,3);assert.equal(result.data.tasks.find(t=>t.id==='remote').key,'T-2');assert.equal(result.data.tasks.find(t=>t.id==='local').key,'T-3');l.data.tasks[0].title='A';r.data.tasks[0].title='B';assert.throws(()=>mergeShared(base,l,r),/Aynı görev/);
});
test('encrypted room migration exposes only capability-based RPC and rejects stale versions',async()=>{
 const db=new PGlite();try{
  await db.exec('create role anon; create role authenticated;');const sql=await fs.readFile(new URL('../../supabase/migrations/20261220004652_alt2_encrypted_demo_rooms.sql',import.meta.url),'utf8');await db.exec(sql);
  const one=await roomKeys(createCode()),two=await roomKeys(createCode()),cipher=await seal(one,base),next=structuredClone(base);next.data.tasks.push({id:'t1',key:'T-2'});const changed=await seal(one,next);
  await db.exec('set role anon');const call=async(sql,args)=>(await db.query(sql,args)).rows[0].result;
  const created=await call('select public.alt2_demo_room_create($1,$2,$3) as result',[one.room,one.access,cipher]);assert.equal(created.version,1);await assert.rejects(()=>db.query('select * from alt2_demo_private.rooms'));
  const denied=await call('select public.alt2_demo_room_read($1,$2,$3) as result',[one.room,two.access,-1]);assert.equal(denied.found,false);
  const saved=await call('select public.alt2_demo_room_write($1,$2,$3,$4) as result',[one.room,one.access,1,changed]);assert.equal(saved.version,2);const stale=await call('select public.alt2_demo_room_write($1,$2,$3,$4) as result',[one.room,one.access,1,cipher]);assert.equal(stale.conflict,true);
  assert.deepEqual(await unseal(one,(await call('select public.alt2_demo_room_read($1,$2,$3) as result',[one.room,one.access,1])).ciphertext),next);
  assert.equal(await call('select public.alt2_demo_room_close($1,$2) as result',[one.room,one.access]),true);
 }finally{await db.close();}
});
