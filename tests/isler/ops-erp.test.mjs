import assert from 'node:assert/strict';
import test from 'node:test';
import { erpOperations } from '../../isler/gr8r/src/features/ops-erp.js';

const branch = { id: 'b', kind: 'branch', name: 'Şube' };
const finance = { id: 'f', kind: 'department', name: 'Finans' };
const hq = { id: 'h', kind: 'headquarters', name: 'Merkez', permission: 'dispatch', targets: [branch, finance] };
const person = { id: 'p', name: 'Örnek' };
const job = {
  id: 'a', batch_id: null, source_id: hq.id, source_name: hq.name, target_id: branch.id,
  target_kind: 'branch', target_name: branch.name, version: 3, title: 'Kontrol', status: 'pending',
  due_on: '2027-01-01', priority: 'normal', updated_at: '2026-12-31T12:00:00Z',
  events: [{ action: 'create', note: 'Talimat', actor_name: 'Yetkili', owner_name: null, occurred_at: '2026-12-31T12:00:00Z' }],
  actions: ['accept', 'decline'], eligible_owners: [person],
};
const summary = ({ id, batch_id, target_kind, updated_at }) => ({ id, batch_id, target_kind, updated_at });
function mock(handlers) {
  const calls = [];
  const api = erpOperations(async (action, data) => {
    calls.push({ action, data });
    if (action === 'directory' && !handlers.directory) return { sources: [hq] };
    assert.ok(handlers[action], 'Beklenmeyen çağrı ' + action);
    return handlers[action](data);
  });
  return { ...api, calls };
}

test('Bir dağıtım için tek yetkili dayanak kullanır, karma dağıtımda departmanı çıkarır', async () => {
  const a = { ...job, batch_id: 'batch', secret: 'gizli', children: [{ title: 'gizli' }],
    actions: ['accept', 'attach', 'check'], eligible_owners: [{ ...person, email: 'gizli' }],
    events: [{ ...job.events[0], actor_id: 'gizli' }] };
  const b = { ...job, id: 'b-job', batch_id: 'batch', target_id: 'other', target_name: 'Diğer' };
  const f = { ...a, id: 'finance', target_id: finance.id, target_kind: finance.kind, title: 'gizli' };
  const { load, calls } = mock({ list: () => [f, a, b].map(summary), batch: () => [f, a, b] });
  const state = await load();
  assert.deepEqual(calls.map(c => c.action), ['directory', 'list', 'batch']);
  assert.deepEqual(calls[2].data, { id: 'a' });
  assert.equal(state.partial, false);
  assert.equal(state.sourceId, hq.id);
  assert.deepEqual(state.jobs.map(j => j.id).sort(), ['a', 'b-job']);
  const visible = state.jobs.find(j => j.id === 'a');
  assert.deepEqual(visible.actions, ['accept']);
  assert.deepEqual(visible.events, job.events);
  assert.equal(JSON.stringify(state).includes('gizli'), false);
  assert.deepEqual(state.branches.find(b => b.id === branch.id),
    { id: branch.id, name: branch.name, people: [person], leadId: null });
});

test('Gelen işi alıcı üyeliğinden gösterir, salt okunur kullanıcıya gönderim yetkisi üretmez', async () => {
  const { load } = mock({
    directory: () => ({ sources: [{ ...branch, permission: 'view', targets: [] }] }),
    list: () => [summary(job)], read: () => ({ ...job, actions: [] }),
  });
  const state = await load();
  assert.equal(state.jobs.length, 1);
  assert.equal(state.sourceId, null);
  assert.deepEqual(state.branches[0].people, []);
  assert.deepEqual(state.jobs[0].eligible_owners, []);
});

test('Tekil eski işleri aynı başlıkla birleştirmez, eski sürümde yalnız bilinen şube kimliğine güvenir', async () => {
  const other = { ...job, id: 'x', target_id: 'unknown', target_kind: undefined, title: 'gizli' };
  const { load, calls } = mock({
    directory: () => ({ sources: [hq, { ...hq, id: 'second' }] }),
    list: () => [{ id:'a' }, { id:'x' }, { id:'z' }],
    read: ({ id }) => id === 'x' ? other : { ...job, id, batch_id: undefined, target_kind: undefined },
  });
  const data = await load();
  assert.equal(data.sourceId, null);
  assert.equal(data.partial, true);
  assert.deepEqual(data.jobs.map(j => j.id).sort(), ['a', 'z']);
  assert.ok(data.jobs.every(j => j.batch_id === null));
  assert.equal(calls.filter(c => c.action === 'read').length, 3);
  assert.equal(JSON.stringify(data).includes('gizli'), false);
});

test('İlk 30 kayıt başka türde olsa bile iki parçalı imleçle sonraki sayfaya gider', async () => {
  const page = Array.from({ length: 30 }, (_, i) => summary({ ...job, id: String(i), target_kind: 'department' }));
  const { load, calls } = mock({ list: p => p.before_id ? [summary(job)] : page, read: () => job });
  const data = await load();
  assert.deepEqual(calls[2].data, { direction:'all', filter:'all', before_id:'29', before_at:job.updated_at });
  assert.equal(data.jobs[0].id, job.id);
  assert.equal(data.partial, false);
});

test('Sınırsız sayfa, aynı imleç ve tekil kayıt çağrılarını keserek kısmi görünüm döner', async () => {
  for (const type of ['repeated', 'unbounded', 'single']) {
    let index = 0;
    const { load, calls } = mock({
      list: () => Array.from({ length: 30 }, (_, i) => summary({
        ...job, id: String(type === 'repeated' ? i : ++index),
        target_kind: type === 'single' ? 'branch' : 'team',
      })),
      read: ({ id }) => ({ ...job, id }),
    });
    const data = await load();
    assert.equal(data.partial, true);
    assert.equal(calls.filter(c => c.action === 'list').length, { repeated:2, unbounded:4, single:1 }[type]);
    assert.equal(data.jobs.length, type === 'single' ? 12 : 0);
    assert.ok(calls.length <= 17);
  }
});

test('İzin kaybı, eksik dayanak ve başka üyelikteki detay şube başlığını sızdırmaz', async () => {
  const secret = { ...job, title: 'gizli' };
  const { load } = mock({
    list: () => [secret, { ...secret, id:'not-found', batch_id:'d' }, { ...secret, id:'another' }],
    read: ({ id }) => {
      if (id === 'another') return { ...secret, id, source_id: 'another-company' };
      throw Error('Görev erişimi yok');
    },
    batch: () => [{ ...secret, id:'foreign', batch_id:'d' }],
  });
  const state = await load();
  assert.equal(state.partial, true);
  assert.deepEqual(state.jobs, []);
  assert.equal(JSON.stringify(state).includes('gizli'), false);
});

test('Hizmet hatasını boş liste gibi sunmaz, üyelik yoksa örnek iş üretmez', async () => {
  await assert.rejects(mock({ list: () => { throw Error('Oturum kapalı'); } }).load(), /Oturum kapalı/);
  const { load, calls } = mock({ directory: () => ({ sources: [] }) });
  assert.deepEqual(await load(), { jobs: [], branches: [], sourceId: null, partial: false });
  assert.equal(calls.length, 1);
});

test('Yalnız çekirdek işlemler ve satırın mevcut izinleri kabul edilir', async () => {
  const { act, calls } = mock({});
  for (const action of ['create_batch','operations','check','attach','assign','comment','directory','read','batch']) {
    await assert.rejects(act({ ...job, actions:[action] }, action), /yetkisi/);
  }
  await assert.rejects(act(job, 'submit', { note:'Kanıt' }), /yetkisi/);
  await assert.rejects(act({ ...job, version:0 }, 'accept'), /sürümü/);
  await assert.rejects(act({ ...job, target_kind:'department' }, 'accept'), /yetkisi/);
  await assert.rejects(act(job, 'accept', { owner_id:'other' }), /sorumlu/);
  await assert.rejects(act({ ...job, actions:['reassign'] }, 'reassign', { note:'Devir' }), /sorumlu/);
  for (const action of ['decline','submit','return','cancel','reassign','note']) {
    await assert.rejects(act({ ...job, actions:[action] }, action, { note:' \n ' }), /açıklama/);
  }
  await assert.rejects(act(job, 'decline', { note: 'ş'.repeat(5001) }), /5.000/);
  assert.equal(calls.length, 0);
});

test('Komut yalnız kimlik, sürüm, not ve izinli sorumluyu yollar, sunucunun yeni haklarını döndürür', async () => {
  const after = { ...job, status: 'accepted', version: 4, actions:['submit','note'], eligible_owners: [] };
  const { act, calls } = mock({ accept: () => after, reassign: () => after });
  const result = await act(job, 'accept', { id:'other', version:99, owner_id:'', note:'  Kabul  ', file:'gizli' });
  assert.deepEqual(calls[0].data, { id:'a', version:3, note:'Kabul' });
  assert.equal(result.version, 4);
  assert.deepEqual(result.actions, ['submit','note']);
  await act({ ...job, actions:['reassign'] }, 'reassign', { owner_id:person.id, note:'Yeni ekip' });
  assert.deepEqual(calls[1].data, { id:'a', version:3, owner_id:person.id, note:'Yeni ekip' });
});

test('Sürüm çakışmasını otomatik tekrarlamaz, geçersiz sonuçta başarı bildirmez', async () => {
  const { act, calls } = mock({ accept: () => { throw Error('Görev güncellendi'); }, decline: () => job });
  await assert.rejects(act(job, 'accept'), /güncellendi/);
  await assert.rejects(act(job, 'decline', { note:'Ret' }), /doğrulanamadı/);
  assert.equal(calls.length, 2);
});
