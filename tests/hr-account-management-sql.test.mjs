import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';

const {PGlite}=await import(pathToFileURL(process.env.OTOTR_PGLITE_MODULE).href);
const ids=Object.fromEntries(['ceo','hr','operator','gm','invite','branch'].map((name,i)=>[name,'00000000-0000-4000-8000-00000000000'+(i+1)]));

test('ERP account administration enforces roles and records recoveries and invites',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema auth; create schema app_private;
      create table app_private.reporter_settings(singleton boolean,owner_id uuid);
      create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);
      create table public.branches(id uuid primary key,name text);
      create table public.app_users(id uuid primary key default gen_random_uuid(),auth_user_id uuid,branch_id uuid,
        full_name text,email text,role text,is_active boolean default true,updated_at timestamptz default now());
      insert into public.branches values ('${ids.branch}','Test şubesi');
    `);
    for (const [name,role] of [['ceo','CEO'],['hr','HR'],['operator','OPERATIONS'],['gm','GENERAL_MANAGER']]) {
      const email=name+'@example.test';
      await db.query('insert into auth.users values ($1,$2,now())',[ids[name],email]);
      await db.query('insert into public.app_users(id,auth_user_id,full_name,email,role) values($1,$1,$2,$3,$4)',[ids[name],name,'erp-'+email,role]);
    }
    await db.exec(await readFile(new URL('../supabase/migrations/20261212133000_hr_account_management.sql',import.meta.url),'utf8'));
    const call=async(actor,action,payload={})=>(await db.query('select public.hr_account_operation($1,$2,$3) result',[actor,action,JSON.stringify(payload)])).rows[0].result;
    await assert.rejects(call(ids.operator,'list'),{code:'42501'});
    await db.exec('set role authenticated');
    await assert.rejects(call(ids.hr,'list'),{code:'42501'});
    await db.exec('reset role');
    const list=await call(ids.hr,'list');
    assert.equal(list.admin,false);
    const gm=list.users.find(user=>user.id===ids.gm);
    assert.equal(gm.email,'gm@example.test');
    const operator=list.users.find(user=>user.id===ids.operator);
    assert.equal(operator.can_set_password,true);
    assert.equal(gm.can_set_password,false);
    await assert.rejects(call(ids.hr,'password',{id:gm.id,version:gm.version}),{code:'42501'});
    const password=await call(ids.hr,'password',{id:operator.id,version:operator.version,password:'synthetic-not-stored'});
    assert.equal(password.auth_id,ids.operator);
    await assert.rejects(call(ids.hr,'finish_delivery',{event:password.event,state:'sent'}),{code:'22023'});
    await call(ids.hr,'finish_delivery',{event:password.event,state:'saved'});
    const passwordAudit=(await call(ids.hr,'list')).events.find(event=>event.action==='password');
    assert.deepEqual(passwordAudit.detail,{});
    await db.query('insert into app_private.reporter_settings values(true,$1)',[ids.operator]);
    await assert.rejects(call(ids.hr,'password',{id:operator.id,version:operator.version}),{code:'42501'});
    await assert.rejects(call(ids.hr,'update',{id:gm.id,version:gm.version,role:'OPERATIONS',active:true}),{code:'42501'});
    await assert.rejects(call(ids.hr,'finish_delivery',{event:ids.gm,state:'sent'}),{code:'22023'});
    const reset=await call(ids.hr,'reset',{id:gm.id,version:gm.version,email:'wrong@example.test'});
    assert.equal(reset.email,gm.email);
    await assert.rejects(call(ids.hr,'reset',{id:gm.id,version:gm.version}),{code:'40001'});
    await call(ids.hr,'finish_delivery',{event:reset.event,state:'sent'});
    await assert.rejects(call(ids.gm,'update',{id:gm.id,version:gm.version,role:'OPERATIONS',active:true}),{code:'42501'});
    await assert.rejects(call(ids.hr,'create',{name:'Yetkisiz',email:'wrong@example.test',role:'OPERATIONS',active:true}),{code:'42501'});
    await call(ids.ceo,'create',{name:'Yeni Çalışan',email:'invite@example.test',role:'RECEPTION_STAFF',branch:ids.branch,active:true});
    const pending=(await call(ids.hr,'list')).users.find(user=>user.email==='invite@example.test');
    assert.equal(pending.linked,false);
    const offer=await call(ids.hr,'invite',{id:pending.id,version:pending.version});
    await assert.rejects(call(ids.ceo,'update',{id:pending.id,version:pending.version,role:'OPERATIONS',active:true}),{code:'40001'});
    await db.query('insert into auth.users values ($1,$2,null)',[ids.invite,offer.email]);
    await assert.rejects(call(ids.hr,'finish_delivery',{event:offer.event,state:'sent',auth_id:ids.gm}),{code:'22023'});
    await call(ids.hr,'finish_delivery',{event:offer.event,state:'sent',auth_id:ids.invite});
    const latest=await call(ids.ceo,'list');
    const linked=latest.users.find(user=>user.id===pending.id);
    assert.equal(linked.linked,true);
    assert.equal(linked.recoverable,false);
    await assert.rejects(call(ids.hr,'reset',{id:linked.id,version:linked.version}),{code:'22023'});
    await call(ids.ceo,'update',{id:linked.id,version:linked.version,role:'RECEPTION_STAFF',branch:ids.branch,active:false});
    await assert.rejects(call(ids.ceo,'update',{id:linked.id,version:linked.version,role:'RECEPTION_STAFF',branch:ids.branch,active:true}),{code:'40001'});
    const final=await call(ids.hr,'list');
    assert.equal(final.users.find(user=>user.id===linked.id).active,false);
    assert.equal(final.events.filter(event=>event.state==='sent').length,2);
    assert.equal(final.events.find(event=>event.action==='update').detail.before.active,true);
  } finally { await db.close(); }
});

test('personnel organization uses active TASK2 paths and verified ERP branch managers',async()=>{
  const db=new PGlite();
  try {
    await db.exec(`
      create role anon; create role authenticated; create role service_role;
      create schema app_private;
      create table public.app_users(id uuid primary key,auth_user_id uuid,branch_id uuid,full_name text,role text,is_active boolean);
      create table public.branches(id uuid primary key,name text,is_active boolean,manager_user_id uuid);
      create table app_private.task2_org_units(id uuid primary key,parent_id uuid,name text,kind text,active boolean);
      create table app_private.task2_org_members(unit_id uuid,user_id uuid,permission text);
      insert into public.app_users values
        ('${ids.ceo}','${ids.ceo}',null,'Test CEO','CEO',true),
        ('${ids.hr}','${ids.hr}',null,'Test İK','HR',true),
        ('${ids.operator}','${ids.operator}','${ids.branch}','Test şube personeli','OPERATIONS',true),
        ('${ids.gm}','${ids.gm}',null,'Test yönetici','GENERAL_MANAGER',true),
        ('${ids.invite}','${ids.invite}',null,'Pasif hesap','HR',false);
      insert into public.branches values ('${ids.branch}','Test şube',true,null);
      insert into app_private.task2_org_units values
        ('${ids.ceo}',null,'Merkez','headquarters',true),
        ('${ids.branch}','${ids.ceo}','Test şube','branch',true),
        ('${ids.hr}','${ids.ceo}','İK','department',true);
      insert into app_private.task2_org_members values
        ('${ids.ceo}','${ids.ceo}','manage'),
        ('${ids.hr}','${ids.hr}','manage'),
        ('${ids.branch}','${ids.operator}','manage');
    `);
    await db.exec(await readFile(new URL('../supabase/migrations/20261212163500_hr_personnel_organization.sql',import.meta.url),'utf8'));
    const call=async id=>(await db.query('select public.hr_personnel_organization($1) result',[id])).rows[0].result;
    await assert.rejects(call(ids.operator),{code:'42501'});
    await assert.rejects(call(ids.invite),{code:'42501'});
    await db.exec('set role authenticated');
    await assert.rejects(call(ids.hr),{code:'42501'});
    await db.exec('reset role');
    const snapshot=await call(ids.hr);
    assert.equal(snapshot.people.length,4);
    assert.deepEqual(snapshot.branches,[{name:'Test şube',active:true,manager:null,count:1}]);
    const byRole=Object.fromEntries(snapshot.people.map(person=>[person.role,person]));
    assert.equal(byRole.CEO.manager_status,'root');
    assert.equal(byRole.HR.center,true);
    assert.equal(byRole.HR.manager_status,'pending');
    assert.equal(byRole.OPERATIONS.branch_manager,null);
    assert.equal(byRole.OPERATIONS.manager_status,'pending');
    assert.deepEqual(byRole.OPERATIONS.units,[{path:['Merkez','Test şube'],permission:'manage'}]);
    assert.equal(byRole.GENERAL_MANAGER.center,false);
    assert.equal(JSON.stringify(snapshot).includes(ids.hr),false);
    await db.exec(await readFile(new URL('../supabase/migrations/20261212180000_hr_manager_assignments.sql',import.meta.url),'utf8'));
    const assign=async(actor,assignment)=>(await db.query('select public.hr_assign_manager($1,$2) result',[actor,JSON.stringify(assignment)])).rows[0].result;
    const toGm={kind:'person',subject:ids.operator,manager:ids.gm,expected_manager:null};
    await assert.rejects(assign(ids.operator,toGm),{code:'42501'});
    await assert.rejects(assign(ids.hr,{...toGm,subject:ids.operator,manager:ids.operator}),{code:'22023'});
    await assert.rejects(assign(ids.hr,{...toGm,subject:ids.ceo}),{code:'22023'});
    assert.equal((await assign(ids.hr,toGm)).state,'saved');
    await assert.rejects(assign(ids.hr,toGm),{code:'40001'});
    await assert.rejects(assign(ids.hr,{...toGm,subject:ids.gm,manager:ids.operator}),{code:'22023'});
    const branch={kind:'branch',subject:ids.branch,manager:ids.operator,expected_manager:null};
    await assert.rejects(assign(ids.hr,branch),{code:'42501'});
    await assert.rejects(assign(ids.gm,branch),{code:'22023'});
    await db.query("update public.app_users set role='BRANCH_MANAGER' where id=$1",[ids.operator]);
    assert.equal((await assign(ids.gm,branch)).state,'saved');
    const after=await call(ids.hr);
    assert.equal(after.can_assign_branch,false);
    assert.equal((await call(ids.gm)).can_assign_branch,true);
    assert.equal(after.people.find(p=>p.id===ids.operator).manager_name,'Test yönetici');
    assert.equal(after.branches[0].manager,'Test şube personeli');
    assert.equal((await db.query('select count(*)::int n from app_private.hr_manager_events')).rows[0].n,2);

  } finally { await db.close(); }
});
