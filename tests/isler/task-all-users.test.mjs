import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { fixture, actors } from "./fixture.mjs";
import { TASK_TEST_ROSTER, seedTaskTestRoster } from "./task-user-roster.mjs";

let f;
before(async () => {
  f = await fixture();
  await seedTaskTestRoster(f.db, actors);
  await f.db.exec(
    await fs.readFile(
      new URL(
        "../../supabase/migrations/20261216003944_task2_workspace_client_identity.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await f.db.exec(
    await fs.readFile(
      new URL(
        "../../supabase/migrations/20261216014248_task2_roles_and_assignment_integrity.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await f.db.exec(
    await fs.readFile(
      new URL(
        "../../supabase/migrations/20261216014305_task2_private_visibility_and_preferences.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/20261216014713_task2_pending_account_assignment_guard.sql',import.meta.url),'utf8'));
  await f.db.exec(await fs.readFile(new URL('../../supabase/migrations/20261216020019_task2_preserve_filtered_history_on_write.sql',import.meta.url),'utf8'));
});
after(async () => f?.db.close());
const task = (id, project, who) => ({
  id,
  key: id,
  title: "Test görevi " + id,
  project,
  assignee: who,
  creator: who,
  status: "todo",
  priority: "medium",
  desc: "",
  labels: [],
  helpers: [],
  participants: [],
  observers: [],
  subtasks: [],
  attachments: [],
  deps: [],
  created: Date.now(),
  updated: Date.now(),
  order: 1,
});
const empty = (members) => ({
  me: members[0].id,
  ws: { name: "Test görev alanı" },
  projects: [
    {
      id: "p1",
      name: "Ortak proje",
      members: members.map((m) => m.id),
      private: false,
    },
  ],
  projOrder: ["p1"],
  members: members.map((p) => ({ id: p.id, name: p.name })),
  tasks: [],
  comments: [],
  activity: [],
  notifs: [],
  files: [],
});

for (const p of TASK_TEST_ROSTER)
  test(`${p.actor}: ${p.role} ${p.branch ? "şube" : "merkez"} hesabı görev oluşturur ve kendi kaydını tekrar okur`, async () => {
    const current = await f.workspace(p.actor, "GET");
    assert.notEqual(
      current.identity.role,
      "izleyici",
      `${p.role} görev çalışanı olmalı`,
    );
    const data = current.version
      ? current.data
      : empty(TASK_TEST_ROSTER.filter((m) => m.branch === p.branch));
    data.tasks.push(task("create-" + p.actor, "p1", p.id));
    const result = await f.workspace(p.actor, "PUT", {
      data,
      version: current.version,
    });
    const read = await f.workspace(p.actor, "GET");
    assert.equal(read.version, result.version);
    assert.equal(
      read.data.tasks.find((t) => t.id === "create-" + p.actor).creator,
      p.id,
    );
  });

test("an explicit assignee sees their private task without gaining access to unrelated tasks", async () => {
  const first = await f.workspace("admin", "GET");
  const data = first.version
    ? first.data
    : empty([
        { id: actors.admin, name: "Yönetici" },
        { id: actors.worker, name: "Çalışan" },
        { id: actors.viewer, name: "İzleyici" },
      ]);
  data.projects.push({
    id: "secret",
    name: "Özel proje",
    private: true,
    members: [actors.admin],
  });
  data.projOrder.push("secret");
  data.tasks.push(task("hidden-assignment", "secret", actors.worker));
  data.tasks.push(task("unrelated-private-task", "secret", actors.admin));
  await f.workspace("admin", "PUT", { data, version: first.version });
  const read = await f.workspace("worker", "GET");
  assert.ok(read.data.tasks.some((t) => t.id === "hidden-assignment"));
  assert.ok(!read.data.tasks.some((t) => t.id === "unrelated-private-task"));
  const update = structuredClone(read.data);
  update.tasks.find((t) => t.id === "hidden-assignment").status = "done";
  await f.workspace("worker", "PUT", { data: update, version: read.version });
  assert.ok(
    (await f.workspace("admin", "GET")).data.tasks.some(
      (t) => t.id === "unrelated-private-task",
    ),
  );
});
test("viewers cannot be assigned executable work and cannot create tasks through the API", async () => {
  const current = await f.workspace("admin", "GET");
  const data = structuredClone(current.data);
  data.tasks.push(task("viewer-assignment", "p1", actors.viewer));
  await assert.rejects(
    f.workspace("admin", "PUT", { data, version: current.version }),
  );
  await assert.rejects(
    f.workspace("viewer", "PUT", { data, version: current.version }),
    { code: "42501" },
  );
});
test("private observers read only their named task; participants collaborate without reading unrelated records", async () => {
  let r = await f.workspace("admin", "GET");
  let data = structuredClone(r.data);
  const t = data.tasks.find((x) => x.id === "hidden-assignment");
  t.observers = [actors.viewer];
  t.participants = [TASK_TEST_ROSTER[11].id];
  await f.workspace("admin", "PUT", { data, version: r.version });
  r = await f.workspace("viewer", "GET");
  assert.ok(r.data.tasks.some((t) => t.id === "hidden-assignment"));
  assert.ok(!r.data.tasks.some((t) => t.id === "unrelated-private-task"));
  data = structuredClone(r.data);
  data.tasks.find((t) => t.id === "hidden-assignment").status = "review";
  await assert.rejects(
    f.workspace("viewer", "PUT", { data, version: r.version }),
    { code: "42501" },
  );
  r = await f.workspace("roster12", "GET");
  data = structuredClone(r.data);
  data.tasks.find((t) => t.id === "hidden-assignment").status = "progress";
  await f.workspace("roster12", "PUT", { data, version: r.version });
  assert.equal(
    (await f.workspace("worker", "GET")).data.tasks.find(
      (t) => t.id === "hidden-assignment",
    ).status,
    "progress",
  );
});
test("personal filters do not change a colleague’s view or increment the shared task version", async () => {
  const a = await f.workspace("worker", "GET"),
    v = await f.workspace("viewer", "GET");
  const d = structuredClone(a.data);
  d._task2 = {
    prefs: { name: "Çalışan" },
    views: { tasks: { q: "yalnız benim filtrem" } },
    collapsed: true,
  };
  const saved = await f.workspace("worker", "PUT", {
    data: d,
    version: a.version,
  });
  assert.equal(saved.version, a.version);
  assert.equal(
    (await f.workspace("worker", "GET")).data._task2.views.tasks.q,
    "yalnız benim filtrem",
  );
  assert.notEqual(
    (await f.workspace("viewer", "GET")).data._task2.views?.tasks?.q,
    "yalnız benim filtrem",
  );
  const viewerData = structuredClone(v.data);
  viewerData._task2 = {
    views: { tasks: { mode: "list" } },
    prefs: { name: "İzleyici" },
  };
  const personal = await f.workspace("viewer", "PUT", {
    data: viewerData,
    version: v.version,
  });
  assert.equal(personal.version, v.version);
});
test("deactivating a former assignee preserves history and does not block other employees’ new tasks", async () => {
  const former = TASK_TEST_ROSTER[4];
  await f.db.query("update public.app_users set is_active=false where id=$1", [
    former.id,
  ]);
  try {
    const r = await f.workspace("roster1", "GET");
    const data = structuredClone(r.data);
    data.members = r.directory;
    data.tasks.push(task("after-deactivation", "p1", TASK_TEST_ROSTER[0].id));
    await f.workspace("roster1", "PUT", { data, version: r.version });
    const read = await f.workspace("roster1", "GET");
    assert.ok(
      read.data.tasks.some(
        (t) => t.id === "create-roster5" && t.assignee === former.id,
      ),
    );
    assert.equal(
      read.directory.find((p) => p.id === former.id).status,
      "deactivated",
    );
    const bad = structuredClone(read.data);
    bad.tasks.push(task("inactive-new-assignment", "p1", former.id));
    await assert.rejects(
      f.workspace("roster1", "PUT", { data: bad, version: read.version }),
    );
    await assert.rejects(f.workspace(former.actor, "GET"), { code: "42501" });
  } finally {
    await f.db.query("update public.app_users set is_active=true where id=$1", [
      former.id,
    ]);
  }
});
test("a named independent reviewer can read a private task without editing it or reading its siblings", async () => {
  let r = await f.workspace("admin", "GET");
  const data = structuredClone(r.data);
  const reviewer = TASK_TEST_ROSTER[12];
  data.tasks.find((t) => t.id === "hidden-assignment").reviewerId = reviewer.id;
  await f.workspace("admin", "PUT", { data, version: r.version });
  r = await f.workspace(reviewer.actor, "GET");
  assert.ok(r.data.tasks.some((t) => t.id === "hidden-assignment"));
  assert.ok(!r.data.tasks.some((t) => t.id === "unrelated-private-task"));
  const edited = structuredClone(r.data);
  edited.tasks.find((t) => t.id === "hidden-assignment").title =
    "Unauthorized reviewer edit";
  await assert.rejects(
    f.workspace(reviewer.actor, "PUT", { data: edited, version: r.version }),
    { code: "42501" },
  );
});
test("a filtered client cannot inject a hidden task ID or promote itself to private project membership", async () => {
  const r = await f.workspace("worker", "GET"),
    manager = await f.workspace("admin", "GET");
  const forged = structuredClone(r.data);
  forged.tasks.push({
    ...manager.data.tasks.find((t) => t.id === "unrelated-private-task"),
    title: "Forbidden overwrite",
  });
  await assert.rejects(
    f.workspace("worker", "PUT", { data: forged, version: r.version }),
    { code: "42501" },
  );
  const joined = structuredClone(r.data);
  joined.projects.find((p) => p.id === "secret").members.push(actors.worker);
  await assert.rejects(
    f.workspace("worker", "PUT", { data: joined, version: r.version }),
    { code: "42501" },
  );
  assert.equal(
    (await f.workspace("admin", "GET")).data.tasks.find(
      (t) => t.id === "unrelated-private-task",
    ).title,
    "Test görevi unrelated-private-task",
  );
});
test('a personnel record without an ERP login remains in history but cannot receive new work',async()=>{
 const pending=TASK_TEST_ROSTER[5]; await f.db.query('update public.app_users set auth_user_id=null where id=$1',[pending.id]);
 try {
  const r=await f.workspace('roster1','GET'); assert.equal(r.directory.find(p=>p.id===pending.id).status,'invited');
  assert.ok(r.data.tasks.some(t=>t.id==='create-'+pending.actor&&t.assignee===pending.id));
  const data=structuredClone(r.data);data.tasks.push(task('cannot-reach-pending-account','p1',pending.id));
  await assert.rejects(f.workspace('roster1','PUT',{data,version:r.version}),{code:'42501'});
  await assert.rejects(f.workspace(pending.actor,'GET'),{code:'42501'});
 }finally{await f.db.query('update public.app_users set auth_user_id=id where id=$1',[pending.id]);}
});

for (const actor of ['admin','worker']) test(`${actor}: permanent task deletion preserves audit history and permits the next task after reload`,async()=>{
 let r=await f.workspace(actor,'GET');
 const id='deleted-with-history-'+actor, history='kept-history-'+actor;
 r.data.tasks.push(task(id,'p1',actors[actor]));
 r.data.activity.unshift({id:history,task:id,project:'p1',verb:'created',by:actors[actor],at:Date.now(),extra:''});
 await f.workspace(actor,'PUT',{data:r.data,version:r.version});
 r=await f.workspace(actor,'GET');
 const original=structuredClone(r.data.activity.find(x=>x.id===history));
 r.data.tasks=r.data.tasks.filter(t=>t.id!==id);
 await f.workspace(actor,'PUT',{data:r.data,version:r.version});
 r=await f.workspace(actor,'GET');
 assert.ok(!r.data.activity.some(x=>x.id===history),'Deleted task history stays outside the filtered client');
 r.data.tasks.push(task('created-after-deletion-'+actor,'p1',actors[actor]));
 await f.workspace(actor,'PUT',{data:r.data,version:r.version});
 const stored=(await f.db.query("select data->'activity' as history from app_private.task2_workspace where scope=$1",['20000000-0000-0000-0000-000000000001'])).rows[0].history;
 assert.deepEqual(stored.find(x=>x.id===history),original,'Immutable audit entry must remain unchanged');
 assert.ok((await f.workspace(actor,'GET')).data.tasks.some(t=>t.id==='created-after-deletion-'+actor));
});
