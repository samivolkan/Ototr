import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {assignmentEvents} from '../../isler/alt2/push.src.js';
import {createCode,roomKeys,seal} from '../../isler/alt2/demo-sync-core.mjs';

test('only newly assigned and reassigned active recipients generate push events',async()=>{
 const members=[{id:'demo-worker',status:'active'},{id:'demo-finance',status:'active'},{id:'demo-viewer',status:'inactive'}];
 const old={data:{members,tasks:[{id:'old',assignee:'demo-worker',updated:1}]}};
 const next={data:{members,tasks:[{id:'old',assignee:'demo-finance',updated:2},{id:'new',assignee:'demo-worker',created:3},{id:'closed',assignee:'demo-worker',status:'done'},{id:'inactive',assignee:'demo-viewer'}]}};
 const events=await assignmentEvents(old,next);assert.deepEqual(events.map(e=>e.actor),['demo-finance','demo-worker']);assert.equal(events[0].id.length,64);assert.deepEqual(await assignmentEvents(next,next),[]);
});
test('push outbox targets only assigned persona, deduplicates writes, rejects wrong room proof and cleans by room',async()=>{
 const db=new PGlite();try{
  await db.exec('create role anon;create role authenticated;create role service_role;');
  for(const file of ['20261220004652_alt2_encrypted_demo_rooms.sql','20261220115023_alt2_demo_push.sql','20261220115304_alt2_push_room_status.sql'])await db.exec(await fs.readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
  const k=await roomKeys(createCode()),state={schema:1,data:{tasks:[],projects:[],members:[]},handoffs:{}},cipher=await seal(k,state);
  const call=async(sql,args)=>(await db.query(sql,args)).rows[0].result;
  await db.exec('set role anon');await call('select public.alt2_demo_room_create($1,$2,$3) as result',[k.room,k.access,cipher]);
  await assert.rejects(()=>db.query("select * from alt2_demo_private.push_keys"));
  await assert.rejects(()=>db.query("select public.alt2_push_keys('x','y')"));
  await db.exec('reset role; set role service_role');
  assert.equal(await call('select public.alt2_push_room_status($1,$2) as result',[k.room,k.access]),true);
  assert.equal(await call('select public.alt2_push_room_status($1,$2) as result',[k.room,'0'.repeat(64)]),false);
  for(const [actor,endpoint] of [['demo-worker','https://fcm.googleapis.com/fcm/send/synthetic-1'],['demo-finance','https://fcm.googleapis.com/fcm/send/synthetic-2']])assert.equal(await call('select public.alt2_push_register($1,$2,$3,$4,$5,$6) as result',[k.room,k.access,actor,endpoint,JSON.stringify({endpoint,keys:{}}),false]),true);
  const events=JSON.stringify([{id:'a'.repeat(64),actor:'demo-worker'}]);
  assert.equal((await call('select public.alt2_push_write($1,$2,$3,$4,$5) as result',[k.room,k.access,1,cipher,events])).version,2);
  assert.equal((await call('select public.alt2_push_write($1,$2,$3,$4,$5) as result',[k.room,k.access,1,cipher,events])).conflict,true);
  const claimed=await call('select public.alt2_push_claim($1,$2) as result',[k.room,k.access]);assert.equal(claimed.length,1);assert.equal(claimed[0].actor,'demo-worker');
  await call('select public.alt2_push_result($1,$2) as result',[claimed[0].id,'sent']);assert.deepEqual(await call('select public.alt2_push_claim($1,$2) as result',[k.room,k.access]),[]);
  await db.exec('reset role; set role anon');assert.equal(await call('select public.alt2_demo_room_close($1,$2) as result',[k.room,k.access]),true);await db.exec('reset role');assert.equal(Number((await db.query('select count(*) as n from alt2_demo_private.push_outbox')).rows[0].n),0);
 }finally{await db.close();}
});

test('service worker uses generic lock-screen content and opens the recipient task view',async()=>{
 const vm=await import('node:vm'),listeners={},shown=[],opened=[];
 const self={registration:{scope:'https://samivolkan.github.io/Ototr/isler/alt2/',showNotification:async(title,options)=>shown.push({title,options})},clients:{matchAll:async()=>[],openWindow:async(url)=>opened.push(url)},addEventListener:(event,fn)=>listeners[event]=fn};
 vm.runInNewContext(await fs.readFile(new URL('../../isler/alt2/alt2-push-sw.js',import.meta.url),'utf8'),{self,URL});
 let wait;listeners.push({data:{json:()=>({actor:'demo-worker',tag:'sample',kind:'assignment',title:'PRIVATE',body:'PRIVATE'})},waitUntil:p=>wait=p});await wait;
 assert.equal(shown.length,1);assert.ok(!JSON.stringify(shown).includes('PRIVATE'));assert.equal(shown[0].options.data.actor,'demo-worker');
 listeners.notificationclick({notification:{data:{actor:'demo-worker'},close(){}},waitUntil:p=>wait=p});await wait;
 assert.equal(new URL(opened[0]).searchParams.get('pushActor'),'demo-worker');assert.equal(new URL(opened[0]).hash,'#mytasks');
});
