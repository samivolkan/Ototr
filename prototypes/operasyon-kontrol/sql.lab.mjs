import test from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {inspect} from './health.mjs';
const file=readFileSync(new URL('OtoTR_Kontrol.sql',import.meta.url),'utf8');
const at="'2026-12-26 10:30:00+03'::timestamptz";
test('Geçici PostgreSQL · dış bağlantı yok',async t=>{
 const db=new PGlite();
 const rows=async sql=>(await db.query(sql)).rows;
 const health=async id=>(await rows("select * from health("+at+") where monitor_id='"+id+"'"))[0];
 try{
  await db.exec(file);
  assert.equal((await rows("select to_regnamespace('ototr_ops_lab') as n"))[0].n,null);
  await db.exec(file.split('-- LAB_ASSERTIONS')[0]);
  await db.exec(`
   insert into monitor(id,scope,agent,owner_team,enabled,expects_delivery,first_due_at,cadence,grace,success_limit,runtime_limit,ttl)
   select id,'hq',id,'test',id<>'P',id='R',${at}-interval '1 day',5,2,12,8,15
   from unnest(array['R','A','B','P','X','Z']) id;
   insert into dependency select id,'primary',${at}-interval '2 minutes','complete' from monitor where id<>'Z';
   insert into dependency values ('A','older',${at}-interval '16 minutes','complete'),
   ('B','unknown',null,'missing'),('P','future',${at}+interval '1 second','complete');
   insert into attempt values
    ('R','1',1,${at}-interval '25 min',${at}-interval '24 min','succeeded',null),
    ('R','2',2,${at}-interval '11 min',${at}-interval '10 min','failed','TIMEOUT'),
    ('R','3',3,${at}-interval '1 min',null,'running',null),
    ('A','1',1,${at}-interval '3 min',${at}-interval '2 min','succeeded',null),
    ('X','1',1,${at}-interval '7 min',${at}-interval '6 min','failed','OTHER'),
    ('X','2',2,${at}-interval '2 min',${at}-interval '1 min','succeeded',null);
  `);
  await t.test('Devam eden çalışma, hata ve son başarı korunur',async()=>{
   const r=await health('R'); assert.equal(r.execution,'running');assert.equal(r.has_error,true);
   assert.equal(r.timing,'late');assert.equal(r.details.fault,'TIMEOUT');
   assert.equal(Date.parse(r.details.last_success_at),Date.parse('2026-12-26T10:06:00+03:00'));
   assert.equal(r.output_state,'unknown');
  });
  await t.test('Yeni rapor önceki eksik dönemi gizlemez',async()=>{
   await db.exec(`insert into delivery values
    ('R','daily','2026-12-24','2026-12-25',${at}-interval '30 hours',null,null),
    ('R','daily','2026-12-25','2026-12-26',${at}-interval '2 hours',gen_random_uuid(),${at}-interval '1 hour')`);
   assert.equal((await health('R')).output_state,'missing');
   await db.exec(`update delivery set report_id=gen_random_uuid(), output_at=${at} where report_id is null`);
   assert.equal((await health('R')).output_state,'ready');
  });
  await t.test('En eski bağımlılık, eksik kaynak, gelecek saat ve duraklama',async()=>{
   assert.equal((await health('A')).freshness,'stale');
   for(const id of ['B','P','Z'])assert.equal((await health(id)).freshness,'unknown');
   assert.equal((await health('P')).timing,'paused');
   assert.equal((await health('Z')).timing,'late');
  });
  await t.test('Eski hata toparlanma sonrasında geçmişte kalır',async()=>{
   const x=await health('X');assert.equal(x.has_error,false);assert.ok(x.details.last_failure_at);assert.equal(x.all_clear,true);
  });
  await t.test('JavaScript ve PostgreSQL sonuçları aynı',async()=>{
   for(const r of await rows('select * from health('+at+')')){
    const h=inspect(r.details,r.details.checked_at);
    assert.deepEqual([h.execution,h.error,h.timing,h.freshness,h.output,h.blocked,h.clear],
     [r.execution,r.has_error,r.timing,r.freshness,r.output_state,r.blocked,r.all_clear],r.monitor_id);
   }
  });
  await t.test('İstanbul gece sınırı, ISO haftası ve geçmiş ay',async()=>{
   const cfg={schedules:{daily:{enabled:true,time:'00:15'},weekly:{enabled:true,time:'09:00',day:1},monthly:{enabled:true,time:'09:00',day:1}},categories:{x:{enabled:true,periods:['weekly','monthly','daily']}}};
   const get=async()=> (await db.query("select period,period_start::text s,period_end::text e,scheduled_at from expected_windows($1,'2026-12-27 21:05:00+00') order by period",[JSON.stringify(cfg)])).rows;
   const a=await get();assert.deepEqual(a.map(r=>[r.period,r.s,r.e]),[['daily','2026-12-27','2026-12-28'],['monthly','2026-11-01','2026-12-01'],['weekly','2026-12-21','2026-12-28']]);
   assert.equal(a[0].scheduled_at.toISOString(),'2026-12-27T21:15:00.000Z');
   cfg.schedules.weekly.enabled=false;assert.equal((await get()).length,2);
   cfg.categories.x.enabled=false;assert.equal((await get()).length,0);
  });
  await t.test('Tekil çalışma kimliği ve tutarsız zaman geri çevrilir',async()=>{
   for(const stmt of ["insert into attempt select * from attempt where monitor_id='R' and seq=1",
    "insert into attempt values ('X','3',3,now(),now()-interval '1 hour','failed','OTHER')"]){
    await db.exec("savepoint bad");await assert.rejects(db.exec(stmt),e=>['23505','23514'].includes(e.code));await db.exec("rollback to bad");
   }
  });
 }finally{await db.exec('rollback');await db.close()}
});
