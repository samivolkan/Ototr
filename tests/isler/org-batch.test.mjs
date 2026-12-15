import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { actors, fixture, installOrg, orgCall } from './fixture.mjs';
import { demoUnits as u, seedDemoUnits } from './demo-units.mjs';

const migration = stamp => readFile(new URL('../../supabase/migrations/' + stamp + '.sql', import.meta.url), 'utf8');
const target = target_id => ({ id: randomUUID(), target_id });
const batch = () => ({
  source_id: u.hq, title: 'Evrak denetimi', description: 'Kontrol sonucu gerekli', due_on: '2029-06-01',
  targets: [target(u.branch), target(u.finance)],
});
const forbidden = { code: '42501' };
const duplicate = { code: '23505' };

test('Dağıtım tek sefer kaydedilir, ayrı birimlerin yetkileri ve eski görevler korunur', async t => {
  const { db } = await fixture();
  t.after(() => db.close());
  await installOrg(db);
  await db.exec(await migration('20261211012839_task2_agent_intake'));
  await seedDemoUnits(db);
  const call = (...args) => orgCall(db, ...args);
  const old = await call('admin', 'create_batch', batch());
  await db.exec(await migration('20261215203000_task2_org_distribution'));
  const request = batch();
  request.batch_id = randomUUID();
  const [branch, finance] = request.targets;
  const rows = await call('admin', 'create_batch', request);
  const batchId = rows[0].batch_id;

  await t.test('Aynı talebin sıralaması değişse de dağıtım ve olaylar korunur', async () => {
    assert.match(batchId, /^[0-9a-f-]{36}$/);
    assert.notEqual(batchId, request.batch_id);
    assert.equal(rows.length, 2);
    assert.equal(rows[1].batch_id, batchId);
    assert.deepEqual(await call('admin', 'create_batch', { ...request, targets: [...request.targets].reverse() }), rows);
    assert.deepEqual(await call('admin', 'batch', { id: branch.id }), rows);
    const next = await call('admin', 'create_batch', { ...batch(), batch_id: batchId });
    assert.notEqual(next[0].batch_id, batchId);
    assert.equal((await call('admin', 'batch', { id: finance.id })).length, 2);
    const listed = await call('admin', 'list', { direction: 'outgoing' });
    assert.equal(listed.find(j => j.id === branch.id).target_kind, 'branch');
    assert.equal(listed.find(j => j.id === finance.id).target_kind, 'department');
    assert.equal(listed.filter(j => j.batch_id === batchId).length, 2);
    for (const job of rows) {
      assert.deepEqual(await call('admin', 'read', { id: job.id }), job);
      assert.equal(job.events.length, 1);
    }
  });

  await t.test('Her hedef yalnız okuyabildiği detayları görür, dayanak iş görünür olmalıdır', async () => {
    const visible = await call('worker', 'batch', { id: branch.id });
    assert.deepEqual(visible, [await call('worker', 'read', { id: branch.id })]);
    assert.deepEqual(await call('other', 'batch', { id: finance.id }), [await call('other', 'read', { id: finance.id })]);
    await assert.rejects(call('worker', 'batch', { id: finance.id }), forbidden);
    await assert.rejects(call('inactive', 'batch', { id: branch.id }), forbidden);
    await assert.rejects(call('admin', 'batch', { id: branch.id }, 'anon'), forbidden);
    await assert.rejects(call('worker', 'batch', { id: randomUUID() }), forbidden);
    await assert.rejects(call('admin', 'batch', {}), { code: '22023' });
    const restricted = await call('admin', 'create_batch', { ...batch(), restricted: true });
    const hidden = restricted.find(j => j.target_id === u.branch);
    await assert.rejects(call('viewer', 'batch', { id: hidden.id }), forbidden);
    assert.deepEqual(await call('viewer', 'batch', { id: branch.id }), [await call('viewer', 'read', { id: branch.id })]);
    assert.ok(!(await call('viewer', 'list')).some(j => j.id === hidden.id));
    const grants = await db.query("select has_function_privilege('authenticated','app_private.task2_org_action_core(text,jsonb)','execute') as allowed");
    assert.equal(grants.rows[0].allowed, false);
  });

  await t.test('Kabul sonrası güncel detay döner, diğer işin sürümü değişmez', async () => {
    const accepted = await call('worker', 'accept', { id: branch.id, version: 1, owner_id: actors.worker });
    assert.equal(accepted.batch_id, batchId);
    const after = await call('admin', 'batch', { id: finance.id });
    assert.equal(after.find(j => j.id === branch.id).status, 'accepted');
    assert.equal(after.find(j => j.id === finance.id).version, 1);
    assert.deepEqual(await call('admin', 'create_batch', request), after);
  });

  await t.test('Kısmi, birleştirilmiş ve değişmiş tekrarların tümü geri alınır', async () => {
    const added = target(u.franchise);
    await assert.rejects(call('admin', 'create_batch', { ...request, targets: [branch] }), duplicate);
    await assert.rejects(call('admin', 'create_batch', { ...request, targets: [branch, added] }), duplicate);
    await assert.rejects(call('admin', 'read', { id: added.id }), forbidden);
    await assert.rejects(call('admin', 'create_batch', { ...request, title: 'Farklı kayıt' }), duplicate);
    const other = batch();
    await call('admin', 'create_batch', other);
    await assert.rejects(call('admin', 'create_batch', { ...request, targets: [branch, other.targets[1]] }), duplicate);
    await assert.rejects(call('admin', 'create_batch', { ...request, targets: [branch, { ...finance, id: branch.id }] }), { code: '22023' });
    await assert.rejects(call('admin', 'create_batch', { ...request, targets: [added, target(randomUUID())] }), forbidden);
    await assert.rejects(call('admin', 'read', { id: added.id }), forbidden);
  });

  await t.test('Tarihsel ve tekli işler toplu işe dönüştürülemez', async () => {
    const { targets, ...fields } = batch();
    const single = await call('admin', 'create', { ...fields, ...targets[0], batch_id: batchId });
    for (const job of [...old, single]) {
      const detail = await call('admin', 'read', { id: job.id });
      assert.equal(detail.batch_id, null);
      assert.deepEqual(await call('admin', 'batch', { id: job.id }), [detail]);
    }
    await assert.rejects(call('admin', 'create_batch', { ...fields, targets }), duplicate);
    assert.equal((await call('admin', 'read', { id: single.id })).batch_id, null);
    const one = await call('admin', 'create_batch', { ...fields, targets: [targets[1]] });
    assert.ok(one[0].batch_id);
  });
});
