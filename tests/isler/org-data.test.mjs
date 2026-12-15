import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { actors, fixture, installOrg, orgCall } from './fixture.mjs';
import { demoUnits, seedDemoUnits } from './demo-units.mjs';
import { loadOrgData } from '../../isler/gr8r/src/features/org-data.js';

test('İK ve TASK2 aynı ERP hesap kimliğini kullanır, birimler ile raporlama hattı ayrıdır', async () => {
  const { db, call } = await fixture();
  try {
    await installOrg(db);
    const migration = name => readFile(new URL('../../supabase/migrations/' + name + '.sql', import.meta.url), 'utf8');
    await db.exec(await migration('20261211012839_task2_agent_intake'));
    await seedDemoUnits(db);
    await db.exec('create table public.branches(id uuid primary key,name text,is_active boolean,manager_user_id uuid)');
    await db.exec(await migration('20261212180000_hr_manager_assignments'));
    await db.query("update public.app_users set branch_id=null,role='HR' where id=$1", [actors.admin]);
    await db.query("insert into public.branches select branch_id,'Test şubesi',true,id from public.app_users where id=$1", [actors.worker]);
    await db.query('insert into app_private.hr_reporting_lines values ($1,$2)', [actors.worker, actors.admin]);
    const personnel = async id => (await db.query('select public.hr_personnel_organization($1) as result', [id])).rows[0].result;
    await assert.rejects(personnel(actors.worker), { code: '42501' });
    const hr = await loadOrgData(async () => ({ source: 'hr', data: await personnel(actors.admin) }));
    assert.equal(hr.source, 'hr');
    const employee = hr.people.find(p => p.id === actors.worker);
    assert.equal(employee.managerId, actors.admin);
    assert.equal(employee.branch, 'Test şubesi');
    assert.equal(hr.branches[0].managerId, actors.worker);
    const workspaceUsers = await call('worker', 'GET', 'users');
    assert.equal(employee.accountId, workspaceUsers.find(p => p.id === actors.worker).id);
    assert.equal(employee.units.length, 3);
    const team = hr.units.find(u => u.name === 'Müşteri İlişkileri');
    assert.equal(hr.units.find(u => u.id === team.parentId).name, 'Demo Şube');
    assert.ok(employee.units.some(u => u.id === team.id));
    assert.ok(hr.people.every(p => p.id !== actors.inactive));

    const limited = await loadOrgData(async () => ({ source: 'task2', data: await orgCall(db, 'worker', 'directory') }));
    assert.equal(limited.source, 'task2');
    assert.deepEqual(limited.people, []);
    assert.equal(limited.units.length, 3);
    assert.equal(limited.units.find(u => u.id === demoUnits.service).parentId, demoUnits.branch);
    assert.ok(limited.units.every(u => u.id !== demoUnits.coordinator && !Object.hasOwn(u, 'targets')));
    const viewer = await loadOrgData(async () => ({ source: 'task2', data: await orgCall(db, 'viewer', 'directory') }));
    assert.deepEqual(viewer.units.map(u => [u.id, u.permission, u.parentId]), [[demoUnits.branch, 'view', null]]);
  } finally {
    await db.close();
  }
});

test('Dizin yalnızca görüntüleme alanlarını döndürür ve aynı adlı ekiplerin tam yolunu korur', async () => {
  const data = { people: [{ id: actors.worker, name: 'A', manager_id: actors.inactive, email: 'hidden',
    units: [{ path: ['Merkez', 'Satış'], permission: 'view' }, { path: ['Bayi', 'Satış'], permission: 'manage' }] }],
    branches: [], can_assign_branch: true };
  const { people, units, ...other } = await loadOrgData(async () => ({ source: 'hr', data }));
  assert.equal(people[0].managerId, null);
  assert.equal(units.length, 4);
  assert.notEqual(people[0].units[0].id, people[0].units[1].id);
  assert.ok(!Object.hasOwn(people[0], 'email') && !Object.hasOwn(other, 'can_assign_branch'));
});

test('Eksik yanıt ve hata personel veya servis ayrıntısı göstermez', async () => {
  for (const read of [async () => null, async () => ({ source: 'hr', data: {} }), async () => { throw Error('özel hata'); }]) {
    const result = await loadOrgData(read);
    assert.equal(result.source, 'unavailable');
    assert.deepEqual([result.people, result.branches, result.units], [[], [], []]);
    assert.doesNotMatch(result.message, /özel hata/);
  }
});
