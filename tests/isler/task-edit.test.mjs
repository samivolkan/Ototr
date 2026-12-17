import assert from "node:assert/strict";
import test from "node:test";
import {
  prepareTaskEdit,
  taskWriteProof,
  taskWriteConfirmed,
} from "../../isler/gr8r/src/features/task-write-proof.mjs";

const original = () => ({
  id: "task-1",
  title: "Sözleşmeyi incele",
  assignee: "worker-a",
  priority: "medium",
  updated: 100,
  subtasks: [{ id: "step", title: "Madde kontrolü", done: false }],
});
test("only fields edited in the form change; a colleague’s reassignment is retained", () => {
  const old = original(),
    latest = { ...old, assignee: "worker-b", priority: "high" };
  assert.deepEqual(
    prepareTaskEdit(old, latest, {
      title: "Sözleşme incelemesi",
      assignee: old.assignee,
      priority: old.priority,
    }),
    { title: "Sözleşme incelemesi" },
  );
});
test("editing the same field from stale data never overwrites a colleague’s change", () => {
  const old = original();
  assert.throws(
    () =>
      prepareTaskEdit(
        old,
        { ...old, title: "Başkasının düzenlemesi" },
        { title: "Benim düzenlemem" },
      ),
    /başka bir kullanıcı/,
  );
});
test("an already applied identical edit is safe to retry", () => {
  const old = original(),
    desired = { title: "Yeni başlık" };
  assert.deepEqual(
    prepareTaskEdit(old, { ...old, ...desired }, desired),
    desired,
  );
});
test("a deleted or replaced task cannot be recreated by its old edit form", () => {
  const old = original();
  assert.throws(
    () => prepareTaskEdit(old, undefined, { title: "Yeni" }),
    /bulunamıyor/,
  );
  assert.throws(
    () =>
      prepareTaskEdit(old, { ...old, id: "replacement" }, { title: "Yeni" }),
    /bulunamıyor/,
  );
});
test("a lost edit response needs the requested values, not merely an existing task ID", () => {
  const old = original(),
    changed = {
      ...old,
      title: "Yeni başlık",
      assignee: "worker-b",
      updated: 200,
    };
  const proof = taskWriteProof([old], [changed]);
  assert.equal(taskWriteConfirmed(proof, [old]), false);
  assert.equal(
    taskWriteConfirmed(proof, [{ ...changed, assignee: old.assignee }]),
    false,
  );
  assert.equal(taskWriteConfirmed(proof, [changed]), true);
});
test("a batch with edit and recurrence is confirmed only when every changed task exists and matches", () => {
  const old = original(),
    changed = { ...old, status: "done" },
    next = { ...old, id: "next", status: "todo" };
  const proof = taskWriteProof([old], [changed, next]);
  assert.equal(taskWriteConfirmed(proof, [changed]), false);
  assert.equal(taskWriteConfirmed(proof, [old, next]), false);
  assert.equal(taskWriteConfirmed(proof, [changed, next]), true);
});
test("server JSON object ordering and updated timestamps do not change the evidence", () => {
  const old = original(),
    changed = {
      ...old,
      subtasks: [{ id: "step", title: "Madde kontrolü", done: true }],
      updated: 200,
    };
  const proof = taskWriteProof([old], [changed]);
  assert.equal(
    taskWriteConfirmed(proof, [
      {
        ...changed,
        updated: 999,
        subtasks: [{ done: true, title: "Madde kontrolü", id: "step" }],
      },
    ]),
    true,
  );
  assert.equal(
    taskWriteConfirmed(proof, [{ ...changed, subtasks: old.subtasks }]),
    false,
  );
});
test("empty changes or a missing task do not falsely confirm a failed write", () => {
  const old = original();
  assert.deepEqual(taskWriteProof([old], [{ ...old, updated: 200 }]), []);
  assert.equal(taskWriteConfirmed([], [old]), false);
  assert.equal(taskWriteConfirmed([{ id: old.id, created: true }], []), false);
});
