import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test from 'node:test';
import { actors, fixture, installOrg, orgCall } from './fixture.mjs';

test('TASK2 birim ataması, erişim, alt iş, teslim ve bağımsız kapanış', async () => {
  const { db } = await fixture();
  try {
    await installOrg(db);
    const [hq, dealer, branch, team, peer, inactive] = Array.from({ length: 6 }, randomUUID);
    const units = [
      [hq, null, 'Merkez', 'headquarters', true],
      [dealer, hq, 'Bayi', 'dealer', true],
      [branch, dealer, 'Şube', 'branch', true],
      [team, branch, 'Ekip', 'team', true],
      [peer, hq, 'Diğer şube', 'branch', true],
      [inactive, dealer, 'Kapalı şube', 'branch', false],
    ];
    for (const unit of units) await db.query('insert into app_private.task2_org_units values ($1,$2,$3,$4,$5)', unit);
    for (const membership of [
      [hq, actors.admin, 'manage'], [dealer, actors.worker, 'manage'],
      [branch, actors.other, 'manage'], [team, actors.other, 'manage'],
      [branch, actors.worker, 'dispatch'], [dealer, actors.viewer, 'view'],
      [peer, actors.other, 'manage'], [inactive, actors.other, 'manage'],
    ]) await db.query('insert into app_private.task2_org_members values($1,$2,$3)', membership);

    const call = (...args) => orgCall(db, ...args);
    const config = (name, action, data) => orgCall(db, name, action, data, 'authenticated', true);
    const payload = (source_id, target_id, extra = {}) => ({
      id: randomUUID(), source_id, target_id, title: 'Kontrol planı', description: '<img src=x onerror=alert(1)>',
      priority: 'high', due_on: '2029-01-10', ...extra,
    });
    const forbidden = { code: '42501' };

    await assert.rejects(call('admin', 'directory', {}, 'anon'), forbidden);
    await assert.rejects(call('inactive', 'directory'), forbidden);
    assert.deepEqual(await config('worker', 'read'), { allowed: false });
    await assert.rejects(config('admin', 'create_unit', { name: 'Yetkisiz', kind: 'headquarters' }), forbidden);
    await db.query('insert into app_private.task2_org_config_admins values($1)', [actors.admin]);
    const configuration = await config('admin', 'create_unit', { name: 'Merkez Operasyon', kind: 'department', unit_id: hq });
    const operations = configuration.units.find(unit => unit.name === 'Merkez Operasyon').id;
    await config('admin', 'grant_member', { unit_id: operations, email: ' OTHER@example.invalid ', permission: 'manage' });
    assert.equal((await config('admin', 'read')).members.some(member => member.unit_id === operations), true);
    await assert.rejects(db.query('update app_private.task2_org_units set parent_id=$1 where id=$2', [team, dealer]), { code: '23514' });
    const directory = await call('worker', 'directory');
    const dealerTargets = directory.sources.find(unit => unit.id === dealer).targets.map(unit => unit.id);
    assert(dealerTargets.includes(hq) && dealerTargets.includes(team));
    assert(!dealerTargets.includes(peer) && !dealerTargets.includes(inactive));
    await assert.rejects(call('worker', 'create', payload(dealer, peer)), forbidden);
    await assert.rejects(call('viewer', 'create', payload(dealer, hq)), forbidden);
    await assert.rejects(call('other', 'create', payload(hq, peer)), forbidden);
    await config('admin', 'grant_route', { unit_id: dealer, target_id: peer });
    await call('worker', 'create', payload(dealer, peer));
    await assert.rejects(call('other', 'create', payload(peer, dealer)), forbidden);
    const rejectedBatch = [payload(dealer, branch), payload(dealer, inactive)];
    await assert.rejects(call('worker', 'create_batch', {
      ...rejectedBatch[0], targets: rejectedBatch.map(({ id, target_id }) => ({ id, target_id })),
    }), forbidden);
    assert.equal((await call('worker', 'list')).some(row => row.id === rejectedBatch[0].id), false);
    const validBatch = [payload(dealer, branch), payload(dealer, peer)];
    const batchPayload = { ...validBatch[0], targets: validBatch.map(({ id, target_id }) => ({ id, target_id })) };
    assert.deepEqual((await call('worker', 'create_batch', batchPayload)).map(row => row.id).sort(), validBatch.map(row => row.id).sort());
    await call('worker', 'create_batch', batchPayload);
    await assert.rejects(config('admin', 'revoke_member', { unit_id: branch, email: 'other@example.invalid' }), { code: '22023' });
    await assert.rejects(call('viewer', 'report', { unit_id: dealer }), forbidden);
    assert.equal((await call('worker', 'report', { unit_id: dealer })).some(row => row.unit_id === peer), false);
    assert.equal((await call('admin', 'report', { unit_id: hq })).find(row => row.unit_id === peer).pending, 2);
    const restricted = await call('admin', 'create', payload(hq, dealer, { restricted: true }));
    assert.equal(restricted.restricted, true);
    await assert.rejects(call('viewer', 'read', { id: restricted.id }), forbidden);
    assert.equal((await call('viewer','list')).some(row => row.id === restricted.id), false);
    const restrictedAccepted = await call('worker', 'accept', { id: restricted.id, version: 1 });
    const restrictedChild = await call('worker', 'create', payload(dealer, branch, { parent_id: restrictedAccepted.id }));
    assert.equal(restrictedChild.restricted, true);

    const upward = await call('worker', 'create', payload(dealer, hq));
    assert.equal(upward.status, 'pending');
    const request = payload(hq, dealer);
    let job = await call('admin', 'create', request);
    assert.equal(job.version, 1);
    assert.deepEqual((await call('admin', 'create', request)).events, job.events);
    await assert.rejects(call('admin', 'create', { ...request, title: 'Farklı içerik' }), { code: '23505' });
    await assert.rejects(call('other', 'read', { id: job.id }), forbidden);
    await assert.rejects(call('viewer', 'accept', { id: job.id, version: 1 }), forbidden);
    await assert.rejects(call('worker', 'accept', { id: job.id, version: 0 }), { code: '40001' });
    await assert.rejects(call('worker', 'accept', { id: job.id, version: 1, owner_id: actors.other }), forbidden);
    assert.equal((await call('viewer', 'read', { id: job.id })).actions.length, 0);
    assert.equal((await call('worker', 'list', { direction: 'incoming' })).some(row => row.id === job.id), true);
    assert.equal((await call('worker', 'list', { direction: 'outgoing' })).some(row => row.id === job.id), false);
    job = await call('worker', 'accept', { id: job.id, version: 1 });
    assert.equal(job.status, 'accepted');
    await assert.rejects(call('worker', 'create', payload(dealer, branch, {
      parent_id: job.id, due_on: '2029-01-11',
    })), { code: '22023' });
    const child = await call('worker', 'create', payload(dealer, branch, { parent_id: job.id }));
    assert.equal((await call('admin', 'read', { id: job.id })).children.length, 0);
    assert.equal((await call('worker', 'read', { id: job.id })).children[0].id, child.id);
    await assert.rejects(call('worker', 'submit', { id: job.id, version: 2, note: 'Yapıldı' }), { code: '22023' });
    const childAccepted = await call('other', 'accept', { id: child.id, version: 1, owner_id: actors.worker });
    assert.equal(childAccepted.owner_name, 'Çalışan');
    await assert.rejects(call('worker', 'submit', { id: child.id, version: 2, note: 'Sonuç 1' }), { code: '22023' });
    await db.query('insert into app_private.task2_org_members values ($1,$2,$3)', [dealer, actors.admin, 'manage']);
    await call('worker', 'submit', { id: child.id, version: 2, note: 'Sonuç 1' });
    await assert.rejects(call('worker', 'close', { id: child.id, version: 3 }), forbidden);
    await call('admin', 'close', { id: child.id, version: 3 });
    await call('worker', 'submit', { id: job.id, version: 2, note: 'İlk teslim' });
    await call('admin', 'return', { id: job.id, version: 3, note: 'Ek kanıt gerekli' });
    await assert.rejects(call('worker', 'submit', { id: job.id, version: 4 }), { code: '22023' });
    await call('worker', 'submit', { id: job.id, version: 4, note: 'Ek kanıt girildi' });
    job = await call('admin', 'close', { id: job.id, version: 5 });
    assert.equal(job.status, 'closed');
    assert.deepEqual(job.events.map(event => event.action), ['create','accept','submit','return','submit','close']);
    await assert.rejects(call('admin', 'cancel', { id: job.id, version: job.version, note: 'Kapanmış iş' }), forbidden);

    const withdrawal = await call('admin', 'create', payload(hq, dealer));
    const cancel = { id: withdrawal.id, version: 1, note: 'İhtiyaç ortadan kalktı' };
    await assert.rejects(call('worker', 'cancel', cancel), forbidden);
    await assert.rejects(call('viewer', 'decline', { ...cancel, note: 'İzleyici reddi' }), forbidden);
    await assert.rejects(call('admin', 'cancel', { ...cancel, note: '  ' }), { code: '22023' });
    const declined = await call('worker', 'decline', { ...cancel, note: 'Alıcı kapsamı dışında' });
    assert.equal(declined.status, 'declined');
    await assert.rejects(call('admin', 'cancel', cancel), { code: '40001' });
    const cancelled = await call('admin', 'cancel', { ...cancel, version: declined.version });
    assert.equal(cancelled.status, 'cancelled');
    assert.deepEqual(cancelled.events.map(event => event.action), ['create', 'decline', 'cancel']);
    assert.deepEqual((await call('worker', 'read', { id: withdrawal.id })).actions, []);
    await assert.rejects(db.transaction(async tx => {
      await tx.exec('set local role authenticated');
      await tx.query('select * from app_private.task2_org_tasks');
    }), forbidden);
    await db.query('delete from app_private.task2_org_members where unit_id=$1 and user_id=$2', [dealer, actors.viewer]);
    await assert.rejects(call('viewer', 'read', { id: job.id }), forbidden);
  } finally { await db.close(); }
});
