import fs from 'node:fs/promises';
// Isolated test database only. HR SQL is unchanged; the outbound mail provider
// is synthetic and cannot send a message or touch production accounts.
export async function setupHrFixture(db,actors){
 await db.exec(`alter table public.app_users alter column id set default gen_random_uuid();
 alter table public.app_users add column updated_at timestamptz default now();
 alter table auth.users add column email_confirmed_at timestamptz default now();
 create table public.branches(id uuid primary key,name text,is_active boolean,manager_user_id uuid);
 create table app_private.reporter_settings(singleton boolean,owner_id uuid);
 insert into public.branches values('20000000-0000-0000-0000-000000000001','Test Bursa Şubesi',true,null),('20000000-0000-0000-0000-000000000002','Test Ankara Şubesi',true,null);`);
 for(const [actor,role] of [['hq','CEO'],['hr','HR'],['hqworker','OPERATIONS']])await db.query('update public.app_users set branch_id=null,role=$2 where id=$1',[actors[actor],role]);
 for(const name of ['20261212133000_hr_account_management.sql','20261212163500_hr_personnel_organization.sql','20261212180000_hr_manager_assignments.sql'])await db.exec(await fs.readFile(new URL('../../supabase/migrations/'+name,import.meta.url),'utf8'));
 await db.query("insert into app_private.task2_org_members values('30000000-0000-0000-0000-000000000001',$1,'manage'),('30000000-0000-0000-0000-000000000001',$2,'manage'),('30000000-0000-0000-0000-000000000001',$3,'dispatch')",[actors.hq,actors.hr,actors.hqworker]);
}
export async function hrFixtureRequest(db,actors,actor,body){
 const actorAuth=actors[actor];if(!actorAuth)throw Object.assign(Error('ERP oturumu gerekli.'),{code:'42501'});
 const call=(action,payload={})=>db.transaction(async tx=>{
  await tx.exec('set local role service_role');
  const fn=action==='organization'?'hr_personnel_organization':action==='assign_manager'?'hr_assign_manager':'hr_account_operation';
  const args=action==='organization'?[actorAuth]:action==='assign_manager'?[actorAuth,payload]:[actorAuth,action,payload];
  const placeholders=args.map((_,i)=>'$'+(i+1)).join(',');return (await tx.query(`select public.${fn}(${placeholders}) as data`,args)).rows[0].data;
 });
 if(!['list','create','update','invite','organization','assign_manager'].includes(body.action))throw Error('Geçersiz yerel İK işlemi.');
 const result=await call(body.action,body.payload);
 if(body.action!=='invite')return result;
 const authId=(await db.query('insert into auth.users(id,email,email_confirmed_at) values(gen_random_uuid(),$1,null) returning id',[result.email])).rows[0].id;
 await call('finish_delivery',{event:result.event,state:'sent',auth_id:authId});
 actors[result.email.split('@')[0]]=authId;
 return {state:'sent',syntheticMail:true};
}
