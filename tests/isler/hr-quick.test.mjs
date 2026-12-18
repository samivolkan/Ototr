import {before,after,test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {provisionQuickAccount} from '../../supabase/functions/hr-account-management/quick-account.mjs';
import {initialPassword} from '../../gm-ik2/quick-access.mjs';
const ids=Object.fromEntries(['ceo','gm','hr','worker','branch'].map((key,i)=>[key,'00000000-0000-4000-8000-00000000000'+(i+1)]));let sql;
before(async()=>{
 sql=new PGlite();await sql.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create schema app_private;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_app_meta_data jsonb default '{}');
 create unique index auth_email_unique on auth.users(lower(email));
 create table public.branches(id uuid primary key,name text,is_active boolean);create table app_private.reporter_settings(singleton boolean,owner_id uuid);
 create table public.app_users(id uuid primary key default gen_random_uuid(),auth_user_id uuid,branch_id uuid,full_name text,email text,role text,is_active boolean default true,updated_at timestamptz default now());`);
 await sql.query('insert into branches values($1,$2,true)',[ids.branch,'Test şube']);
 for(const [key,role] of [['ceo','CEO'],['gm','GENERAL_MANAGER'],['hr','HR'],['worker','OPERATIONS']]){
  await sql.query('insert into auth.users values($1,$2,now(),$3)',[ids[key],key+'@example.invalid',{}]);
  await sql.query('insert into app_users(id,auth_user_id,full_name,email,role) values($1,$1,$2,$3,$4)',[ids[key],key,key+'@example.invalid',role]);
 }
 for(const file of ['20261212133000_hr_account_management.sql','20261218213159_hr_quick_accounts.sql'])await sql.exec(await fs.readFile(new URL('../../supabase/migrations/'+file,import.meta.url),'utf8'));
});after(async()=>sql?.close());
const input=(suffix,changes={})=>({request_id:crypto.randomUUID(),name:'Yeni çalışan '+suffix,email:suffix+'@example.invalid',role:'FINANCE',branch:'',password:initialPassword(),...changes});
const rpc=async(name,args)=>{try{return {data:await sql.transaction(async tx=>{await tx.exec('set local role service_role');return (await tx.query('select public.hr_quick_account_operation($1,$2,$3) as data',[args.actor_auth,args.operation,args.payload])).rows[0].data;})};}catch(error){return {error};}};
function service({rejectOnce=false,lostAuthResponse=false,lostFinish=false,failedFinish=false}={}){
 const state={calls:0,passwords:new Map()};
 state.db={rpc:async(name,args)=>{
  if(args.operation==='finish'&&failedFinish){failedFinish=false;return {error:{code:'network'}};}
  const result=await rpc(name,args);if(args.operation==='finish'&&lostFinish){lostFinish=false;return {error:{code:'network'}};}return result;
 },auth:{admin:{createUser:async profile=>{
  state.calls++;if(rejectOnce){rejectOnce=false;return {error:{code:'weak_password'}};}
  assert.equal(profile.email_confirm,true);const id=crypto.randomUUID();
  await sql.query('insert into auth.users values($1,$2,now(),$3)',[id,profile.email,profile.app_metadata]);state.passwords.set(id,profile.password);
  if(lostAuthResponse){lostAuthResponse=false;throw Error('response lost');}return {data:{user:{id}}};
 }}}};return state;
}
const provision=(s,payload,actorAuth=ids.ceo)=>provisionQuickAccount({db:s.db,payload,actorAuth});
test('initial passwords are distinct, strong and generated without browser storage',()=>{
 const values=Array.from({length:50},()=>initialPassword());assert.equal(new Set(values).size,50);
 for(const value of values){assert.equal(value.length,16);assert.match(value,/[A-Z]/);assert.match(value,/[a-z]/);assert.match(value,/[0-9]/);assert.match(value,/[!@#$%+-]/);}
});
test('direct account is confirmed and immediately linked; no password is stored in HR records',async()=>{
 const s=service(),payload=input('ready');const response=await provision(s,payload);assert.equal(response.status,200,response.body.error);assert.equal(response.body.password_applied,true);assert.equal(response.body.email_sent,false);assert.equal(s.calls,1);
 const user=(await sql.query('select u.*,a.email_confirmed_at from app_users u join auth.users a on a.id=u.auth_user_id where u.id=$1',[response.body.id])).rows[0];assert.equal(user.full_name,payload.name);assert.equal(user.is_active,true);assert.ok(user.email_confirmed_at);assert.equal(s.passwords.get(user.auth_user_id),payload.password);
 const records=await sql.query('select profile from app_private.hr_quick_accounts');const events=await sql.query('select detail from app_private.hr_account_events');assert.equal(JSON.stringify([records.rows,events.rows]).includes(payload.password),false);
});
test('retries cannot duplicate people, reset a completed password or reactivate a disabled account',async()=>{
 const s=service(),payload=input('replay');const a=await provision(s,payload);assert.equal(a.status,200);const initial=[...s.passwords.values()][0];
 await sql.query('update app_users set is_active=false where id=$1',[a.body.id]);
 const replay=await provision(s,{...payload,request_id:crypto.randomUUID(),password:initialPassword()});assert.equal(replay.status,200);assert.equal(replay.body.id,a.body.id);assert.equal(replay.body.active,false);assert.equal(replay.body.password_applied,false);assert.equal(s.calls,1);assert.equal([...s.passwords.values()][0],initial);
});
test('provider rejection makes no phantom employee and can be retried with the same identity',async()=>{
 const s=service({rejectOnce:true}),payload=input('rejected');const failed=await provision(s,payload);assert.equal(failed.status,400);assert.equal((await sql.query('select count(*)::int as n from app_users where email=$1',[payload.email])).rows[0].n,0);
 const saved=await provision(s,{...payload,password:initialPassword()});assert.equal(saved.status,200,saved.body.error);assert.equal(s.calls,2);
});
test('lost auth and finalize responses reconcile only the marked new account without duplicate creation',async()=>{
 for(const mode of [{lostAuthResponse:true},{lostFinish:true},{failedFinish:true}]){
  const s=service(mode),payload=input('lost'+crypto.randomUUID().slice(0,6));let response=await provision(s,payload);
  if(mode.failedFinish){assert.equal(response.status,503);response=await provision(s,{...payload,request_id:crypto.randomUUID()});}
  assert.equal(response.status,200,response.body.error);assert.equal(s.calls,1);assert.equal((await sql.query('select count(*)::int as n from app_users where email=$1',[payload.email])).rows[0].n,1);
 }
});
test('unauthorized users, privileged roles and invalid requests never call Auth administration',async()=>{
 const s=service();for(const actor of [ids.hr,ids.worker])assert.equal((await provision(s,input('denied'+actor.slice(-2)),actor)).status,403);
 assert.equal((await provision(s,input('privileged',{role:'HR'}),ids.gm)).status,403);assert.equal((await provision(s,input('invalid',{request_id:'bad'}))).status,400);
 assert.equal((await provision(s,input('short',{password:'short'}))).status,400);assert.equal(s.calls,0);
 const denied=await sql.transaction(async tx=>{await tx.exec('set local role authenticated');try{await tx.query('select public.hr_quick_account_operation($1,$2,$3)',[ids.ceo,'prepare',{}]);return false;}catch{return true;}});assert.equal(denied,true);
});
test('existing Auth accounts cannot be claimed and inactive branches are rejected',async()=>{
 const s=service();assert.equal((await provision(s,input('ceo'))).status,400);assert.equal(s.calls,0);
 await sql.query('update branches set is_active=false where id=$1',[ids.branch]);assert.equal((await provision(s,input('closedbranch',{branch:ids.branch,role:'RECEPTION_STAFF'}))).status,400);await sql.query('update branches set is_active=true where id=$1',[ids.branch]);assert.equal(s.calls,0);
});
test('unconfirmed or foreign Auth identities cannot be used to finalize a reservation',async()=>{
 const payload=input('forged'),attempt=crypto.randomUUID();const p=await rpc('',{actor_auth:ids.ceo,operation:'prepare',payload:{...payload,attempt}});assert.equal(p.error,undefined);
 const wrong=await rpc('',{actor_auth:ids.ceo,operation:'finish',payload:{request_id:p.data.request_id,attempt,auth_id:ids.ceo}});assert.equal(wrong.error.code,'22023');
 const mismatched=await rpc('',{actor_auth:ids.ceo,operation:'prepare',payload:{...payload,name:'İstek değiştirildi',attempt}});assert.equal(mismatched.error.code,'40001');
 const busy=await rpc('',{actor_auth:ids.ceo,operation:'prepare',payload:{...payload,attempt:crypto.randomUUID()}});assert.equal(busy.error.code,'40001');
});
test('a reserved quick account cannot race with the staff-only creation path',async()=>{
 const payload=input('reserved'),attempt=crypto.randomUUID();const p=await rpc('',{actor_auth:ids.ceo,operation:'prepare',payload:{...payload,attempt}});assert.equal(p.error,undefined);
 const legacy=await rpc('',{actor_auth:ids.ceo,operation:'legacy_create',payload:{...payload,active:true}});assert.equal(legacy.error.code,'40001');assert.equal((await sql.query('select count(*)::int n from app_users where email=$1',[payload.email])).rows[0].n,0);
});
