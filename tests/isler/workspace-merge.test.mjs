import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mergeWorkspaceEdits,
  WorkspaceConflict,
} from "../../isler/gr8r/src/features/workspace-merge.mjs";
test("parallel task creation retains both records and their authors", () => {
  const b = { tasks: [{ id: "old", title: "Eski" }] };
  const a = structuredClone(b),
    c = structuredClone(b);
  a.tasks.push({ id: "one", title: "Bir", creator: "a" });
  c.tasks.push({ id: "two", title: "İki", creator: "b" });
  const r = mergeWorkspaceEdits(b, a, c);
  assert.deepEqual(
    new Set(r.tasks.map((t) => t.id)),
    new Set(["old", "one", "two"]),
  );
});
test("different task fields merge while the latest updated timestamp is retained", () => {
  const b = { tasks: [{ id: "a", title: "Eski", status: "todo", updated: 1 }] },
    a = structuredClone(b),
    c = structuredClone(b);
  a.tasks[0].title = "Yeni";
  a.tasks[0].updated = 2;
  c.tasks[0].status = "progress";
  c.tasks[0].updated = 3;
  assert.deepEqual(mergeWorkspaceEdits(b, a, c).tasks[0], {
    id: "a",
    title: "Yeni",
    status: "progress",
    updated: 3,
  });
});
test("conflicting changes to one field never silently replace a colleague’s work", () => {
  const b = { tasks: [{ id: "a", assignee: "one" }] },
    a = structuredClone(b),
    c = structuredClone(b);
  a.tasks[0].assignee = "two";
  c.tasks[0].assignee = "three";
  assert.throws(() => mergeWorkspaceEdits(b, a, c), WorkspaceConflict);
});
test("delete versus edit conflicts; independent deletes and additions remain safe", () => {
  const b = { tasks: [{ id: "a", title: "Eski" }] };
  assert.throws(
    () =>
      mergeWorkspaceEdits(
        b,
        { tasks: [] },
        { tasks: [{ id: "a", title: "Yeni" }] },
      ),
    WorkspaceConflict,
  );
  assert.deepEqual(mergeWorkspaceEdits(b, { tasks: [] }, b), { tasks: [] });
});
test("parallel audience additions/removals retain both users’ decisions", () => {
  assert.deepEqual(
    new Set(
      mergeWorkspaceEdits(
        ["old", "keep"],
        ["keep", "one"],
        ["old", "keep", "two"],
      ),
    ),
    new Set(["keep", "one", "two"]),
  );
});
