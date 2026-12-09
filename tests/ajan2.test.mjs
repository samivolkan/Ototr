import assert from 'node:assert/strict';
import test from 'node:test';
import { record, sampleTask, stage } from '../ajan-ofisi/ajan2-model.mjs';

const at = '2026-12-09T02:00:00.000Z';
const apply = (task, type, overrides = {}) =>
  record(task, { taskId: task.id, revision: task.revision, type, ...overrides }, at);

test('current revision requires submission, receipt, and decision in order', () => {
  assert.throws(() => apply(sampleTask, 'receive'));
  const sent = apply(sampleTask, 'submit');
  assert.throws(() => apply(sent, 'approve'));
  assert.throws(() => apply(sent, 'submit'));
  const received = apply(sent, 'receive');
  assert.throws(() => apply(received, 'receive'));
  assert.throws(() => apply(received, 'approve', { taskId: 'another-task' }));
  const done = apply(received, 'approve');
  assert.equal(stage(done), 'approve');
  assert.throws(() => apply(done, 'return'));
  assert.deepEqual(done.events.map(({ actor, taskId, revision }) => [actor, taskId, revision]), [
    ['Yorum uzmanı', sampleTask.id, 1],
    ['Koordinatör', sampleTask.id, 1],
    ['Yetkili inceleyici', sampleTask.id, 1],
  ]);
});

test('a correction keeps prior evidence but requires a new receipt and decision', () => {
  const returned = apply(apply(apply(sampleTask, 'submit'), 'receive'), 'return');
  assert.equal(stage(returned), 'return');
  assert.throws(() => apply(returned, 'approve'));
  const revised = apply(returned, 'revise');
  const resent = apply(revised, 'submit');
  assert.equal(revised.revision, 2);
  assert.throws(() => apply(resent, 'receive', { revision: 1 }));
  assert.throws(() => apply(resent, 'approve'));
  const done = apply(apply(resent, 'receive'), 'approve');
  assert.equal(stage(done), 'approve');
  assert.deepEqual(done.events.map(event => event.revision), [1, 1, 1, 2, 2, 2, 2]);
  assert.deepEqual(sampleTask.events, []);
});
