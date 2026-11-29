import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {pathToFileURL} from 'node:url';import {randomUUID} from 'node:crypto';
const {PGlite}=await import(pathToFileURL(process.env.OTOTR_PGLITE_MODULE).href);
test('cloud review: owner-only, cross-session persistence, stale writes, revoke, idempotency and no publication',async()=>{
 const db=new PGlite();const owner='10000000-0000-4000-8000-000000000001',other='10000000-0000-4000-8000-000000000002';
 try{
 await db.exec(`create role anon;create role authenticated;create schema auth;create schema app_private;create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;create table public.app_users(id uuid primary key,auth_user_id uuid,is_active boolean);create table app_private.office_decision_desks(owner_id uuid);create table public.google_business_connections(id text,connected_by uuid);insert into public.app_users values('${owner}','${owner}',true),('${other}','${other}',true);insert into app_private.office_decision_desks values('${owner}');insert into public.google_business_connections values('ototr-primary','${owner}');`);
 await db.exec(await readFile(new URL('../supabase/migrations/20261129181310_social_review_cloud.sql',import.meta.url),'utf8'));
 const call=(actor,action='read',payload={},request=null)=>db.transaction(async tx=>{await tx.query("select set_config('test.uid',$1,true)",[actor||'']);await tx.exec('set local role authenticated');return (await tx.query('select public.social_review($1,$2,$3) v',[action,JSON.stringify(payload),request])).rows[0].v;});
 await assert.rejects(call(null),/ERP_LOGIN_REQUIRED/);await assert.rejects(call(other),/SOCIAL_OWNER_REQUIRED/);
 let a=await call(owner);assert.equal(a.posts.length,9);assert.equal(a.history.length,0);assert.equal(a.publicationAuthorized,false);assert.equal(a.publisherConnected,false);
 const post=a.posts[0],payload={id:post.recordId,version:post.version,expected:0,status:'approved',note:'Synthetic test only',confirmed:true},rid=randomUUID();
 await assert.rejects(call(owner,'decide',{...payload,confirmed:false},randomUUID()),/CONFIRM_REQUIRED/);
 await assert.rejects(call(owner,'decide',{...payload,version:'0'.repeat(64)},randomUUID()),/REVISION_CONFLICT/);
 await assert.rejects(call(owner,'decide',{...payload,id:'not-found'},randomUUID()),/NOT_FOUND/);
 await assert.rejects(call(other,'decide',payload,randomUUID()),/SOCIAL_OWNER_REQUIRED/);
 a=await call(owner,'decide',payload,rid);assert.equal(a.posts[0].state,'approved');assert.equal(a.history.length,1);
 // A fresh request/session sees the stored decision; no local browser state is involved.
 assert.equal((await call(owner)).posts[0].state,'approved');
 assert.equal((await call(owner,'decide',payload,rid)).history.length,1);
 await assert.rejects(call(owner,'decide',{...payload,note:'different'},rid),/REQUEST_REUSED/);
 await assert.rejects(call(owner,'decide',{...payload,status:'pending'},randomUUID()),/REVISION_CONFLICT/);
 a=await call(owner,'decide',{...payload,expected:1,status:'pending'},randomUUID());assert.equal(a.posts[0].state,'pending');
 await assert.rejects(call(owner,'decide',{...payload,expected:2,status:'revision',note:''},randomUUID()),/INVALID_NOTE/);
 a=await call(owner,'decide',{...payload,expected:2},randomUUID());assert.equal(a.posts[0].state,'approved');
 await db.query('update app_private.social_review_posts set content_version=$1 where id=$2',['f'.repeat(64),post.recordId]);assert.equal((await call(owner)).posts[0].state,'pending');
 await db.exec(`update public.app_users set is_active=false where id='${owner}'`);await assert.rejects(call(owner),/SOCIAL_OWNER_REQUIRED/);
 await db.exec('set role anon');await assert.rejects(db.query('select public.social_review()'),/permission denied/);await db.exec('reset role');
 await db.exec('set role authenticated');await assert.rejects(db.query('select * from app_private.social_review_posts'),/permission denied/);await assert.rejects(db.query("insert into app_private.social_review_events(post_id) values('fake')"),/permission denied/);await db.exec('reset role');
 }finally{await db.close();}
});
