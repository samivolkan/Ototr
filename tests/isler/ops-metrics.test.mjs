import assert from 'node:assert/strict';
import test from 'node:test';
import { age, batches, formatTime, metric, rank, toCsv } from '../../isler/gr8r/src/features/ops-metrics.js';

// İstanbul'da 1 Nisan 00.00. UTC'de hâlâ bir önceki ay.
const midnight = Date.parse('2026-03-31T21:00:00Z');
const event = (action, occurred_at) => ({ action, occurred_at });
const task = {
  id: 't1', batch_id: 'b1', title: 'Evrak denetimi', source_name: 'Merkez', target_name: 'Şube A',
  status: 'accepted', created_at: '2026-03-30T10:00:00Z', due_on: '2026-03-31',
};
const row = (patch, now = midnight) => metric({ ...task, ...patch }, now);

test('İstanbul gece yarısında termin günü biter ve şube gecikmesi başlar', () => {
  assert.equal(row({}, midnight - 1).dueLabel, 'Bugün');
  assert.equal(row({}, midnight - 1).late, false);
  assert.equal(row({}).dueLabel, '1 gün gecikti');
  assert.equal(row({}).late, true);
  assert.equal(row({ due_on: '2026-04-01' }).dueLabel, 'Bugün');
  assert.equal(row({ due_on: '2026-04-02' }).dueLabel, 'Yarın');
  assert.equal(row({ due_on: null }).late, false);
  assert.equal(row({ due_on: null }).days, null);
  assert.match(formatTime('2026-03-31T21:00:00Z'), /1 Nis.*00:00/);
});

test('Kabul, işlem ve düzeltme şubeye aittir. Reddedilen iş merkeze döner', () => {
  for (const status of ['pending', 'accepted', 'returned']) {
    const m = row({ status });
    assert.ok(m.branch && m.late && !m.finished && !m.review);
    assert.equal(m.owner, task.target_name);
  }
  assert.equal(row({ owner_name: 'Görevli' }).owner, 'Görevli');
  const declined = row({ status: 'declined' });
  assert.equal(declined.owner, task.source_name);
  assert.equal(declined.late, false);
  assert.equal(declined.finished, false);
});

test('Termin gününde teslim edilen işin inceleme süresi şubeye gecikme yazmaz', () => {
  const submit = event('submit', '2026-03-31T20:45:00Z');
  const m = row({
    status: 'submitted', owner_name: 'Şube görevlisi', updated_at: '2026-03-31T21:30:00Z',
    events: [submit, event('note', '2026-03-31T21:30:00Z')],
  }, midnight + 3_600_000);
  assert.ok(m.review && !m.late && !m.branch);
  assert.equal(m.deliveryDays, 0);
  assert.equal(m.owner, task.source_name);
  assert.equal(m.from, submit.occurred_at);
  assert.equal(m.waiting, '1 sa 15 dk');
  assert.equal(m.next, 'İncele');
});

test('İade ve yeniden teslimde son teslim esas alınır. Not süreyi sıfırlamaz', () => {
  const first = event('submit', '2026-03-31T18:30:00Z');
  const back = event('return', '2026-03-31T19:05:00Z');
  const last = event('submit', '2026-03-31T21:00:00Z');
  const returned = row({ status: 'returned', events: [back, first] });
  assert.equal(returned.from, back.occurred_at);
  assert.equal(returned.next, 'Yeniden teslim et');
  assert.equal(returned.late, true);
  const events = [back, first, event('note', '2026-03-31T21:15:00Z'), last];
  const before = structuredClone(events);
  const m = row({ status: 'submitted', events }, midnight + 30 * 60_000);
  assert.deepEqual(events, before);
  assert.equal(m.from, last.occurred_at);
  assert.equal(m.last.occurred_at, last.occurred_at);
  assert.equal(m.waiting, '30 dk');
  assert.equal(m.deliveryDays, 1);
  assert.equal(m.late, false);
});

test('Kapanış ve iptal açık şube ve merkez kuyruklarından çıkar', () => {
  const jobs = ['closed', 'cancelled'].map(status => row({ status, id: status }));
  for (const m of jobs) {
    assert.ok(m.finished && !m.late && !m.branch && !m.review);
    assert.equal(m.owner, '');
  }
  assert.equal(batches(jobs)[0].closed, 1);
});

test('Aynı başlıkla yapılan iki dağıtım ve dağıtım kimliği olmayan işler birleşmez', () => {
  const jobs = [
    row({}), row({ id: 't2', status: 'submitted' }), row({ id: 't3', status: 'closed' }),
    row({ id: 't4', batch_id: 'b2', status: 'cancelled', created_at: '2026-03-31T10:00:00Z' }),
    row({ id: 't5', batch_id: null }), row({ id: 't6', batch_id: null }),
  ];
  const result = batches(jobs);
  assert.equal(result[0].id, 'b2');
  assert.deepEqual(result.map(g => g.id).sort(), ['b1', 'b2', 't5', 't6']);
  const group = result.find(g => g.id === 'b1');
  assert.deepEqual(group.jobs.map(j => j.id), ['t1', 't2', 't3']);
  assert.deepEqual([group.closed, group.review, group.late], [1, 1, 1]);
  assert.equal(result[0].closed, 0);
  assert.deepEqual(batches([]), []);
});

test('Kontrol maddeleri ve zorunlu belge birbirinden bağımsız ölçülür', () => {
  const checklist = [{ done: true }, { done: false }, { done: true }];
  const m = row({ checklist, require_evidence: true });
  assert.deepEqual([m.done, m.total, m.needFile], [2, 3, true]);
  assert.match(m.reason, /1 kontrol maddesi/);
  assert.equal(row({ require_evidence: true, evidence: [] }).needFile, true);
  assert.equal(row({ require_evidence: true, evidence: [{ id: 'file' }] }).needFile, false);
  assert.equal(row({ require_evidence: false }).needFile, false);
  assert.deepEqual([row({}).done, row({}).total], [0, 0]);
});

test('CSV tek satırda kalır, tırnaklar kaçar ve hücreler formül olarak başlamaz', () => {
  const jobs = [
    row({
      batch_id: '=1+2', title: ' +1;"Evrak"\r\nİncele', target_name: '\t@adı', owner_name: '-5',
      id: '\uFEFF=1', checklist: [{ done: true }, { done: false }], evidence: [{ id: 'belge' }],
    }),
    row({ status: 'submitted', id: 't2' }),
  ];
  const csv = toCsv(jobs);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[0].startsWith('\uFEFF"Dağıtım"'));
  assert.ok(lines[1].startsWith(`"'=1+2";"' +1;""Evrak"" İncele";"'\t@adı";"'-5"`));
  assert.ok(lines[1].includes(`"2026-03-31";"1";"'-5"`));
  assert.ok(lines[1].endsWith(`"1 / 2";"1";"'\uFEFF=1"`));
  assert.ok(lines[2].includes('"2026-03-31";"0";"Merkez"'));
});

test('Sıra önce gecikenleri, düzeltmeleri, incelemeleri ve retleri gösterir', () => {
  const due_on = '2026-04-02';
  const list = [
    row({ id: 'bitti', status: 'closed' }),
    row({ id: 'ret', status: 'declined' }),
    row({ id: 'inceleme', status: 'submitted' }),
    row({ id: 'düzeltme', status: 'returned', due_on }),
    row({ id: 'geciken' }),
    row({ id: 'en-geç', due_on: '2026-03-29' }),
    row({ id: 'tarihsiz', due_on: null }),
    row({ id: 'sonraki', due_on, created_at: '2026-03-31T11:00:00Z' }),
    row({ id: 'önceki', due_on }),
  ];
  assert.deepEqual(list.sort(rank).map(t => t.id),
    ['en-geç', 'geciken', 'düzeltme', 'inceleme', 'ret', 'önceki', 'sonraki', 'tarihsiz', 'bitti']);
});

test('Süre eksik tarihte boş, gelecek tarihli olayda sıfır, tam günde bir gün görünür', () => {
  assert.equal(age(undefined, midnight), '—');
  assert.equal(age('2026-04-01T00:00:00Z', midnight), '0 dk');
  assert.equal(age('2026-03-30T21:00:00Z', midnight), '1 gün');
});
