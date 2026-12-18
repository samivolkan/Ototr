import {provisionQuickAccount} from '../../supabase/functions/hr-account-management/quick-account.mjs';
export const hrTestPasswords=new Map();
import fs from 'node:fs/promises';
// Isolated test database only. It loads the deployed HR SQL; Auth and outbound
// mail transport are synthetic and cannot touch production accounts.
export async function setupHrFixture(db,actors){
 await db.exec(`alter table public.app_users alter column id set default gen_random_uuid();
 alter table public.app_users add column updated_at timestamptz default now();
 alter table auth.users add column email_confirmed_at timestamptz default now();
 alter table auth.users add column raw_app_meta_data jsonb default '{}';
 create table public.branches(id uuid primary key,name text,is_active boolean,manager_user_id uuid);
 create table app_private.reporter_settings(singleton boolean,owner_id uuid);
 insert into public.branches values('20000000-0000-0000-0000-000000000001','Test Bursa Şubesi',true,null),('20000000-0000-0000-0000-000000000002','Test Ankara Şubesi',true,null);`);
 for(const [actor,role] of [['hq','CEO'],['hr','HR'],['hqworker','OPERATIONS']])await db.query('update public.app_users set branch_id=null,role=$2 where id=$1',[actors[actor],role]);
 for(const name of ['20261212133000_hr_account_management.sql','20261212163500_hr_personnel_organization.sql','20261212180000_hr_manager_assignments.sql','20261218213159_hr_quick_accounts.sql'])await db.exec(await fs.readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
 await db.query("insert into app_private.task2_org_members values('30000000-0000-0000-0000-000000000001',$1,'manage'),('30000000-0000-0000-0000-000000000001',$2,'manage'),('30000000-0000-0000-0000-000000000001',$3,'dispatch')",[actors.hq,actors.hr,actors.hqworker]);
}
export async function hrFixtureRequest(db,actors,actor,body){
 const actorAuth=actors[actor];if(!actorAuth)throw Object.assign(Error('ERP oturumu gerekli.'),{code:'42501'});
 const call=(action,payload={})=>db.transaction(async tx=>{
  await tx.exec('set local role service_role');
  const fn=action==='organization'?'hr_personnel_organization':action==='assign_manager'?'hr_assign_manager':action==='create'?'hr_quick_account_operation':'hr_account_operation';
  const args=action==='organization'?[actorAuth]:action==='assign_manager'?[actorAuth,payload]:[actorAuth,action==='create'?'legacy_create':action,payload];
  const placeholders=args.map((_,i)=>'$'+(i+1)).join(',');return (await tx.query(`select public.${fn}(${placeholders}) as data`,args)).rows[0].data;
 });
 if(body.action==='quick_create'){
  const service={rpc:async(name,args)=>{try{const value=await db.transaction(async tx=>{await tx.exec('set local role service_role');return (await tx.query('select public.hr_quick_account_operation($1,$2,$3) as data',[args.actor_auth,args.operation,args.payload])).rows[0].data;});return {data:value};}catch(error){return {error};}},auth:{admin:{createUser:async profile=>{const id=(await db.query('insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data) values(gen_random_uuid(),$1,now(),$2) returning id',[profile.email,profile.app_metadata])).rows[0].id;const alias=profile.email.split('@')[0];actors[alias]=id;hrTestPasswords.set(alias,profile.password);return {data:{user:{id}}};}}}};
  const response=await provisionQuickAccount({db:service,actorAuth,payload:body.payload});
  if(response.status!==200)throw Object.assign(Error(response.body.error),{code:response.status===403?'42501':response.status===409?'40001':'22023'});
  return response.body;
 }
 if(!['list','create','update','invite','organization','assign_manager'].includes(body.action))throw Error('Geçersiz yerel İK işlemi.');
 const result=await call(body.action,body.payload);
 if(body.action!=='invite')return result;
 const authId=(await db.query('insert into auth.users(id,email,email_confirmed_at) values(gen_random_uuid(),$1,null) returning id',[result.email])).rows[0].id;
 await call('finish_delivery',{event:result.event,state:'sent',auth_id:authId});
 actors[result.email.split('@')[0]]=authId;
 return {state:'sent',syntheticMail:true};
}
