import test from "node:test";
import assert from "node:assert/strict";
import {
  mayReadTask,
  mayWriteTask,
  taskAssignmentError,
  taskWriter,
} from "../../isler/gr8r/src/core/task-permissions.mjs";
const owner = { id: "owner", role: "Owner", status: "active" },
  worker = { id: "worker", role: "Member", status: "active" },
  viewer = { id: "viewer", role: "Guest", status: "active" };
const project = { id: "private", private: true, members: ["owner"] };
const base = {
  id: "t",
  project: "private",
  creator: "owner",
  assignee: "owner",
  helpers: [],
  participants: [],
  observers: [],
};
test("private direct assignee receives work without access to unrelated tasks", () => {
  const t = { ...base, assignee: "worker" };
  assert.equal(mayReadTask(t, project, worker), true);
  assert.equal(mayWriteTask(t, project, worker), true);
  assert.equal(mayReadTask(base, project, worker), false);
});
test("participants collaborate; observers and independent reviewers read without unrestricted task editing", () => {
  assert.equal(
    mayWriteTask({ ...base, participants: ["worker"] }, project, worker),
    true,
  );
  for (const t of [
    { ...base, observers: ["worker"] },
    { ...base, reviewerId: "worker" },
  ]) {
    assert.equal(mayReadTask(t, project, worker), true);
    assert.equal(mayWriteTask(t, project, worker), false);
  }
  assert.equal(
    mayReadTask({ ...base, observers: ["viewer"] }, project, viewer),
    true,
  );
  assert.equal(
    mayWriteTask({ ...base, assignee: "viewer" }, project, viewer),
    false,
  );
});
test("inactive and unrecognized roles fail closed; public visibility does not imply write permission", () => {
  assert.equal(taskWriter({ ...worker, status: "deactivated" }), false);
  assert.equal(taskWriter({ ...worker, role: "unknown" }), false);
  assert.equal(mayReadTask(base, { ...project, private: false }, worker), true);
  assert.equal(
    mayWriteTask(base, { ...project, private: false }, worker),
    false,
  );
});
test("creating work needs direct project access and an active executable recipient", () => {
  assert.match(
    taskAssignmentError(
      { ...base, assignee: "viewer" },
      [owner, worker, viewer],
      [project],
      owner,
    ),
    /izleyiciye/,
  );
  assert.match(
    taskAssignmentError(
      { ...base, assignee: "worker" },
      [owner, worker],
      [project],
      worker,
    ),
    /oluşturma yetkiniz/,
  );
  assert.equal(
    taskAssignmentError(
      { ...base, assignee: "worker" },
      [owner, worker],
      [project],
      owner,
    ),
    "",
  );
});
