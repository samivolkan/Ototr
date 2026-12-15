import assert from 'node:assert/strict';
import test from 'node:test';
import { randomUUID } from 'node:crypto';
import { demoDispatch } from '../../isler/gr8r/src/features/org-demo-dispatch.js';

function storage(t) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const values = new Map();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) },
  });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, 'localStorage', old);
    else delete globalThis.localStorage;
  });
  return values;
}

async function form(call) {
  const { sources: [hq] } = await call('directory');
  return {
    title: 'Bağımsız kontrol', due_on: '2026-04-22', source_id: hq.id, priority: 'high', restricted: 'true',
    targets: hq.targets.map(unit => ({ id: randomUUID(), target_id: unit.id })),
  };
}

test('İlk açılışta tek örnek dağıtım, üç şube ve ayrı kararlar', async t => {
  const values = storage(t);
  const call = demoDispatch('owner', 'Deneme');
  assert.deepEqual(await call('read', {}, true), { allowed: false });
  const { sources } = await call('directory');
  assert.equal(sources.length, 1);
  assert.equal(sources[0].permission, 'dispatch');
  assert.deepEqual(sources[0].targets.map(b => b.name), ['Örnek Şube', 'Örnek Nilüfer', 'Örnek Osmangazi']);
  const rows = await call('list');
  assert.equal(new Set(rows.map(r => r.id)).size, 3);
  assert.equal(new Set(rows.map(r => r.batch_id)).size, 1);
  const batch = await call('batch', { id: rows[0].id });
  assert.deepEqual(batch.map(j => j.status), ['pending', 'accepted', 'submitted']);
  assert.ok(batch.every(j => j.title === 'Haftalık şube kontrolü' && !j.can_delegate && !j.eligible_owners.length));
  assert.equal(batch[2].events[0].actor_name, 'Genel Merkez · Deneme');
  assert.equal(batch[2].events.at(-1).actor_name, 'Örnek Osmangazi · Can Aksoy');
  assert.match(batch[2].events.at(-1).note, /OSM-\d{8}-03/);
  assert.deepEqual(batch.map(j => j.owner_name), ['Ozan Taner', 'Duru Aydın', 'Can Aksoy']);
  assert.deepEqual(batch.map(j => j.owner_id), ['demo-worker', 'demo-nilufer', 'demo-osmangazi']);
  const yesterday = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Istanbul' }).format(new Date(Date.now() - 86400000));
  assert.ok(batch.every(j => j.overdue && j.due_on === yesterday && !j.require_evidence && !j.evidence.length));
  assert.deepEqual(batch.map(j => j.checklist.filter(item => item.done).length), [0, 1, 3]);
  assert.deepEqual(await call('operations'), batch);
  assert.ok(batch[2].events.every(e => e.note && new Date(e.occurred_at).toISOString() === e.occurred_at));
  assert.equal((await call('list', { filter: 'mine' })).length, 1);
  assert.deepEqual(await demoDispatch('owner', 'Deneme')('list'), rows);
  assert.equal(values.size, 1);
  const other = demoDispatch('admin', 'Diğer');
  await assert.rejects(other('read', { id: rows[0].id }), /bulunamadı/);
  assert.equal(values.size, 2);
  for (const action of ['report', 'delegate', 'reassign', 'note']) await assert.rejects(call(action), /desteklenmiyor/);
  await assert.rejects(call('create_unit', {}, true), /desteklenmiyor/);
});

test('Teslim, düzeltme ve bağımsız kapanış, iki oturumun sürüm kontrolü', async t => {
  storage(t);
  const call = demoDispatch('owner', 'Deneme');
  const second = demoDispatch('owner', 'Deneme');
  const [{ id }] = await call('list', { filter: 'pending' });
  await assert.rejects(call('close', { id, version: 1 }), /aşamada/);
  const accepted = await call('accept', { id, version: 1 });
  assert.equal(accepted.owner_name, 'Ozan Taner');
  await assert.rejects(second('accept', { id, version: 1 }), /güncellendi/);
  await assert.rejects(call('submit', { id, version: 2, note: '  ' }), /açıklama/);
  await assert.rejects(call('submit', { id, version: 2, note: 'İlk sonuç' }), /kontrol/);
  for (let index = 0; index < accepted.checklist.length; index++) {
    await call('check', { id, version: 2 + index, index, done: true });
  }
  await call('submit', { id, version: 5, note: 'İlk sonuç' });
  await assert.rejects(call('return', { id, version: 6 }), /açıklama/);
  await call('return', { id, version: 6, note: 'Kanıtı ekleyin.' });
  await call('submit', { id, version: 7, note: 'Güncel form eklendi.' });
  const closed = await call('close', { id, version: 8 });
  assert.deepEqual(closed.actions, []);
  assert.deepEqual(closed.operations, []);
  assert.equal(closed.events[6].actor_name, 'Genel Merkez · Deneme');
  assert.deepEqual(closed.events.map(e => e.action), ['create', 'accept', 'check', 'check', 'check', 'submit', 'return', 'submit', 'close']);
  assert.deepEqual((await call('batch', { id })).map(j => j.status), ['closed', 'accepted', 'submitted']);
  await assert.rejects(call('cancel', { id, version: 9, note: 'Geçersiz' }), /aşamada/);
});

test('Dağıtım tekrarları, hatalı hedefi tümden reddetme, ret ve iptal', async t => {
  storage(t);
  const call = demoDispatch('owner', 'Deneme');
  const data = { ...await form(call), batch_id: randomUUID() };
  const jobs = await call('create_batch', data);
  assert.ok(jobs.every(j => j.batch_id === data.batch_id && j.restricted));
  assert.deepEqual(await call('create_batch', data), jobs);
  await assert.rejects(call('create_batch', { ...data, title: 'Farklı kayıt' }));
  const bad = await form(call);
  bad.targets[1].target_id = randomUUID();
  await assert.rejects(call('create_batch', bad));
  await assert.rejects(call('create_batch', { ...bad, targets: [bad.targets[0], bad.targets[0]] }));
  assert.equal((await call('list')).length, 6);
  const generated = await form(call);
  const more = await call('create_batch', generated);
  assert.equal(new Set(more.map(j => j.batch_id)).size, 1);
  assert.match(more[0].batch_id, /^[a-f0-9-]{36}$/);
  assert.deepEqual(await call('create_batch', generated), more);
  const { id } = jobs[0];
  await assert.rejects(call('decline', { id, version: 1 }), /açıklama/);
  const declined = await call('decline', { id, version: 1, note: 'Şube kapsamında değil.' });
  assert.deepEqual(declined.actions, ['cancel']);
  assert.equal((await call('cancel', { id, version: 2, note: 'Merkeze geri alındı.' })).status, 'cancelled');
  assert.equal((await call('list', { search: 'BAĞIMSIZ' })).length, 6);
});

test('Sayfa imleci kayıtları tekrarlamaz ve bozuk yerel kayıt korunur', async t => {
  const values = storage(t);
  const call = demoDispatch('owner', 'Deneme');
  for (let i = 0; i < 10; i++) await call('create_batch', await form(call));
  const first = await call('list');
  assert.equal(first.length, 30);
  assert.equal((await call('operations')).length, 33);
  const last = first.at(-1);
  const next = await call('list', { before_at: last.updated_at, before_id: last.id });
  assert.equal(next.length, 3);
  assert.equal(new Set([...first, ...next].map(j => j.id)).size, 33);
  const key = [...values.keys()][0];
  values.set(key, '{');
  await assert.rejects(call('list'), /okunamadı/);
  assert.equal(values.get(key), '{');
});

test('Kontrol, sorumlu ve belge gereksinimi şube bazında saklanır. Tekrar atama işlemi kayıt açmaz.', async t => {
  const values = storage(t);
  const call = demoDispatch('owner', 'Deneme');
  const data = { ...await form(call), checklist: [' Belgeyi incele '], require_evidence: true };
  Object.assign(data.targets[0], { owner_id: 'demo-worker', owner_name: 'Ozan Taner' });
  const [one, two] = await call('create_batch', data);
  const { id } = one;
  assert.equal(one.owner_id, 'demo-worker');
  assert.deepEqual(one.checklist, [{ text: 'Belgeyi incele', done: false }]);
  assert.equal(two.owner_name, null);
  const next = await call('assign', { id, version: 1, owner_id: 'demo-test', owner_name: 'Test Sorumlusu', note: 'İzin devri' });
  assert.equal(next.status, 'pending');
  assert.match(next.events.at(-1).note, /İzin devri/);
  const accepted = await call('accept', { id, version: 2 });
  assert.equal(accepted.owner_id, 'demo-test');
  await assert.rejects(call('check', { id, version: 2, index: 0, done: true }), /güncellendi/);
  await assert.rejects(call('submit', { id, version: 3, note: 'İşlem' }), /kontrol/);
  const checked = await call('check', { id, version: 3, index: 0, done: true });
  assert.equal(checked.status, 'accepted');
  await assert.rejects(call('submit', { id, version: 4, note: 'İşlem' }), /kanıt/);
  const file = { id: 'form-1', name: 'Kontrol.pdf', size: 1420, type: 'application/pdf' };
  const attached = await call('attach', { id, version: 4, file: { ...file, content: 'PRIVATE_PAYLOAD' } });
  assert.deepEqual(attached.evidence, [file]);
  assert.equal(attached.status, 'accepted');
  assert.ok(![...values.values()][0].includes('PRIVATE_PAYLOAD'));
  await assert.rejects(call('attach', { id, version: 5, file }), /zaten/);
  const complete = await call('submit', { id, version: 5, note: 'Belge kontrol edildi.' });
  assert.deepEqual(complete.operations, ['comment']);
  await assert.rejects(call('check', { id, version: 6, index: 0, done: false }), /aşamada/);
  const commented = await call('comment', { id, version: 6, note: '  Kontrol sorusu  ' });
  assert.equal(commented.status, 'submitted');
  assert.equal(commented.events.at(-1).note, 'Kontrol sorusu');
  assert.equal(commented.events.at(-1).occurred_at, commented.updated_at);
  assert.deepEqual(commented.events.map(e => e.action), ['create', 'assign', 'accept', 'check', 'attach', 'submit', 'comment']);
  assert.equal(commented.version, 7);
  assert.deepEqual((await call('create_batch', data))[0], commented);
  assert.deepEqual(await call('read', { id: two.id }), two);
  await assert.rejects(call('create_batch', { ...data, checklist: [] }), /kimliği/);
  await assert.rejects(call('create_batch', { ...data, require_evidence: false }), /kimliği/);
  const returned = await call('return', { id, version: 7, note: 'Yeniden incele.' });
  assert.equal(returned.status, 'returned');
  const reopened = await call('check', { id, version: 8, index: 0, done: false });
  assert.equal(reopened.status, 'returned');
  await assert.rejects(call('submit', { id, version: 9, note: 'Yenilendi' }), /kontrol/);
});

test('Geçersiz alanlar kayda ve işlem geçmişine yansımaz', async t => {
  storage(t);
  const call = demoDispatch('owner', 'Deneme');
  const data = await form(call);
  const jobs = await call('operations');
  for (const checklist of [false, [' '], [{}], ['x'.repeat(501)], Array(101).fill('a')]) {
    await assert.rejects(call('create_batch', { ...data, checklist }));
  }
  await assert.rejects(call('create_batch', { ...data, require_evidence: 'yes' }));
  data.targets[2].owner_id = 'missing-name';
  await assert.rejects(call('create_batch', data));
  const { id, version } = jobs[0];
  for (const [action, fields] of [
    ['check', { index: -1, done: true }], ['check', { index: 1, done: 'true' }],
    ['check', { index: 3, done: false }], ['check', { index: 0, done: false }],
    ['comment', { note: ' ' }], ['comment', { note: 'x'.repeat(5001) }],
    ['assign', { owner_id: 'id' }], ['assign', { owner_name: 'X' }],
    ['attach', {}], ['attach', { file: { id: 'abc', name: 'x', type: 'text/plain', size: -1 } }],
  ]) await assert.rejects(call(action, { id, version, ...fields }));
  assert.deepEqual(await call('operations'), jobs);
});

test('Eski dağıtımın yalnız dokunulmamış örneği yenilenir. Ek işler, değiştirilmiş notlar ve kimlikler korunur.', async t => {
  const values = storage(t);
  const call = demoDispatch('owner', 'Deneme');
  const { sources: [hq] } = await call('directory');
  await call('create_batch', await form(call));
  const [key] = values.keys();
  const more = JSON.parse(values.get(key)).slice(3);
  const batch_id = randomUUID();
  const description = 'Eğitim örneği. Şube sorumlusu açık kontrolleri gözden geçirip sonuç ve kanıtı iletir. Genel Merkez sonucu değerlendirir.';
  const base = Date.parse('2026-01-10T12:00:00Z');
  const timestamp = min => new Date(base + min * 60000).toISOString();
  const original = hq.targets.map((unit, i) => {
    const actor_name = unit.name + ' · Deneme';
    const owner_name = i ? actor_name : null;
    const events = [{ action: 'create', actor_name: 'Genel Merkez · Deneme', note: description, occurred_at: timestamp(0), owner_name: null }];
    if (i > 0) events.push({ action: 'accept', actor_name, owner_name, occurred_at: timestamp(i === 1 ? 30 : 15),
      note: i === 1 ? 'Kontrol listesi teslim alındı. Şube kayıtları inceleniyor.' : 'Haftalık kontrol kabul edildi.' });
    if (i === 2) events.push({ action: 'submit', actor_name, owner_name: null, occurred_at: timestamp(45), note: 'Üç kontrol tamamlandı. Örnek kontrol formu eksiksiz.' });
    return { id: randomUUID(), batch_id, title: 'Haftalık şube kontrolü', description, priority: 'normal', restricted: false,
      status: ['pending', 'accepted', 'submitted'][i], version: i + 1, source_id: hq.id, target_id: unit.id, target_name: unit.name,
      events, owner_name, created_at: timestamp(0), updated_at: events.at(-1).occurred_at, due_on: '2026-01-12' };
  });
  const edited = structuredClone(original);
  edited[2].events[1].note = 'Kullanıcının kendi notu.';
  const raw = JSON.stringify([...edited, ...more]);
  values.set(key, raw);
  const preserved = await call('operations');
  assert.equal(values.get(key), raw);
  assert.equal(preserved[2].events[1].note, 'Kullanıcının kendi notu.');
  assert.deepEqual(preserved[0].checklist, []);
  assert.deepEqual(preserved[0].evidence, []);
  await call('comment', { id: edited[1].id, version: 2, note: 'Kayıt açıldı.' });
  assert.equal((await call('operations'))[2].events[1].note, 'Kullanıcının kendi notu.');

  values.set(key, JSON.stringify([...original, ...more]));
  const upgraded = await call('operations');
  assert.equal(upgraded.length, 6);
  assert.deepEqual(upgraded.slice(0, 3).map(j => j.id), original.map(j => j.id));
  assert.ok(upgraded.slice(0, 3).every(j => j.batch_id === batch_id && j.checklist.length === 3));
  assert.equal(upgraded[1].owner_name, 'Duru Aydın');
  assert.deepEqual(JSON.parse(values.get(key)).slice(3), more);
  assert.deepEqual(await call('operations'), upgraded);
  await assert.rejects(call('accept', { id: original[0].id, version: 1 }), /güncellendi/);
});
