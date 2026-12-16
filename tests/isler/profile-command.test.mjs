import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { fixture, actors } from "./fixture.mjs";
import {
  interpretTaskCommand,
  validateCommandPlan,
  commandFingerprint,
} from "../../isler/gr8r/src/features/task-command-parser.mjs";
import { createCommandPlanHandler } from "../../supabase/functions/task-command-plan/handler.mjs";

const choices = {
  now: new Date(2026, 0, 2, 12),
  members: [
    { id: "ceo", name: "Sami Volkan Korkmaz" },
    { id: "fin", name: "OTOTR Finans Müdürü" },
  ],
  projects: [{ id: "p1", name: "Franchise" }],
};
const ten = `**16 Aralık Çarşamba**
Franchise sözleşmesinin madde madde incelenmesi
Reklam ve sosyal medya yol haritasının hazırlanması
Günlük 5 dakikalık yönetim değerlendirmesinin başlatılması
**17 Aralık Perşembe**
ERP şube kârlılık raporu formatının belirlenmesi
Finansal kontrol rutininin oluşturulması
Üç kritik rolün görev tanımları ve KPI'larının hazırlanması
Müşteri şikâyet yönetim sürecinin oluşturulması
**18 Aralık Cuma**
Franchise sözleşmesinin avukata teslim edilmesi
Pazarlama koordinasyon toplantısının gerçekleştirilmesi
SEO öğrenme ve modül geliştirme planının tamamlanması
**Codex talimatı:** Bu 10 görevi belirtilen tarihlerle OtoTR Görev Takip portalına ayrı ayrı kaydet. Sorumlu Volkan Korkmaz, öncelik yüksek olsun.`;
test("the user’s ten-task directive preserves all dates and a uniquely named owner", () => {
  const p = interpretTaskCommand(ten, choices);
  assert.equal(p.tasks.length, 10);
  assert.equal(p.yearMissing, true);
  assert.deepEqual(
    p.tasks.map((t) => t.due.slice(-2)),
    ["16", "16", "16", "17", "17", "17", "17", "18", "18", "18"],
  );
  assert.ok(
    p.tasks.every(
      (t) =>
        t.assignee === "ceo" && t.priority === "high" && t.project === null,
    ),
  );
});
test("explicit years, numbered lists, ISO dates and Turkish relative dates are preserved", () => {
  const p = interpretTaskCommand(
    "18 Aralık 2027\n1. Sözleşmeyi incele\n2. Raporu hazırla\n2028-01-03: Yönetimi bilgilendir\nYarın: Toplantıyı yap",
    choices,
  );
  assert.deepEqual(
    p.tasks.map((t) => t.due),
    ["2027-12-18", "2027-12-18", "2028-01-03", "2026-01-03"],
  );
  assert.equal(p.yearMissing, false);
  assert.equal(p.tasks[0].title, "Sözleşmeyi incele");
});
test("no date or person is silently assigned; invalid calendar dates never roll over", () => {
  const p = interpretTaskCommand(
    "31 Şubat 2026\nRaporu hazırla\nPersoneli bilgilendir",
    choices,
  );
  assert.equal(p.invalidDate, true);
  assert.equal(p.tasks[0].due, null);
  assert.equal(p.tasks[0].assignee, null);
  assert.ok(p.warnings.length);
  assert.equal(interpretTaskCommand("Raporu hazırla", choices).tasks.length, 1);
});
test("ambiguous names remain unresolved and unsupported dates do not pass validation", () => {
  const p = interpretTaskCommand("Raporu hazırla\nSorumlu: OTOTR", {
    ...choices,
    members: [...choices.members, { id: "hr", name: "OTOTR İK Müdürü" }],
  });
  assert.equal(p.tasks[0].assignee, null);
  assert.throws(() =>
    validateCommandPlan(
      {
        tasks: [
          {
            title: "Rapor",
            assignee: null,
            project: null,
            priority: "high",
            due: "2026-02-31",
          },
        ],
      },
      choices,
    ),
  );
  assert.throws(() =>
    validateCommandPlan(
      {
        tasks: [
          {
            title: "Rapor",
            assignee: "unknown",
            project: null,
            priority: "high",
            due: null,
          },
        ],
      },
      choices,
    ),
  );
});
test("oversized commands and batches are rejected without truncating work", () => {
  assert.throws(() => interpretTaskCommand("a".repeat(12001), choices));
  assert.throws(() =>
    interpretTaskCommand(
      Array.from({ length: 51 }, (_, i) => `İş ${i}`).join("\n"),
      choices,
    ),
  );
  assert.equal(
    commandFingerprint({ title: " Raporu   Hazırla ", assignee: "ceo" }),
    commandFingerprint({ title: "raporu hazırla", assignee: "ceo" }),
  );
});
test("Turkish capital letters, ASCII directives and possessive priority labels retain the same meaning", () => {
  for (const priority of [
    "ÖNCELİĞİ:YÜKSEK",
    "oncelik: yuksek",
    "Önceliği yüksek olsun",
  ]) {
    const p = interpretTaskCommand(
      `18 Aralık 2026\nRaporu hazırla\nSORUMLU: SAMİ VOLKAN KORKMAZ\nPROJESİ: Franchise\n${priority}`,
      choices,
    );
    assert.equal(p.tasks.length, 1);
    assert.equal(p.tasks[0].priority, "high");
    assert.equal(p.tasks[0].assignee, "ceo");
    assert.equal(p.tasks[0].project, "p1");
  }
});
test('project and responsibility words in an ordinary task title are never treated as metadata',()=>{
  const titles=['Özel proje ataması','Yeni proje planını hazırla','Öncelik listesini düzenle','Sorumlu kişileri belirle','Proje koordinasyon toplantısını yap'];
  const plan=interpretTaskCommand('18 Aralık 2026\n'+titles.join('\n')+'\nSorumlu: Sami Volkan Korkmaz\nÖncelik: yüksek',choices);
  assert.deepEqual(plan.tasks.map(t=>t.title),titles);assert.ok(plan.tasks.every(t=>t.assignee==='ceo'&&t.priority==='high'));
});

let db, workspace;
before(async () => {
  ({ db, workspace } = await fixture());
  await db.exec(
    await fs.readFile(
      new URL(
        "../../supabase/migrations/20261216003931_task2_profile_photos_and_command_budget.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
  await db.exec(
    await fs.readFile(
      new URL(
        "../../supabase/migrations/20261216003944_task2_workspace_client_identity.sql",
        import.meta.url,
      ),
      "utf8",
    ),
  );
});
after(async () => {
  await db?.close();
});
test("switching from a manager to an employee permits tasks while preserving shared roles and project authority", async () => {
  const data = {
    me: actors.admin,
    ws: { name: "OTOTR" },
    projects: [
      { id: "p1", name: "OTOTR", members: [actors.admin, actors.worker] },
    ],
    members: [
      { id: actors.admin, name: "Yönetici", role: "Owner" },
      { id: actors.worker, name: "Çalışan", role: "Member" },
    ],
    tasks: [],
    comments: [],
    activity: [],
  };
  const first = await workspace("admin", "PUT", { data, version: 0 });
  const incoming = structuredClone(data);
  incoming.me = actors.worker;
  incoming.members[0].role = "Member";
  incoming.members[1].role = "Owner";
  incoming.tasks.push({
    id: "command-worker-task",
    title: "Çalışan komut görevi",
    project: "p1",
    creator: actors.admin,
    assignee: actors.worker,
    desc: "",
    status: "todo",
    priority: "high",
    labels: [],
    helpers: [],
    subtasks: [],
  });
  const result = await workspace("worker", "PUT", {
    data: incoming,
    version: first.version,
  });
  assert.equal(result.data.tasks[0].creator, actors.worker);
  assert.equal(result.data.me, actors.admin);
  assert.equal(result.data.members[0].role, "Owner");
  assert.equal(result.data.members[1].role, "Member");
  const forged = structuredClone(result.data);
  forged.projects[0].name = "Yetkisiz proje değişikliği";
  await assert.rejects(
    workspace("worker", "PUT", { data: forged, version: result.version }),
    { code: "42501" },
  );
});
const rpc = (actor, action, payload = {}, role = "authenticated") =>
  db.transaction(async (tx) => {
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
      actors[actor] || "",
    ]);
    await tx.exec(
      role === "anon" ? "set local role anon" : "set local role authenticated",
    );
    return (
      await tx.query("select public.task2_profile_photo($1,$2) as data", [
        action,
        payload,
      ])
    ).rows[0].data;
  });
// JPEG-shaped bounded bytes are sufficient for database transport validation;
// real decoding, cropping and format rejection are exercised in the browser.
const jpeg =
  "data:image/jpeg;base64," +
  Buffer.from([255, 216, 255, ...Array(100).fill(0), 255, 217]).toString(
    "base64",
  );
test("photo persistence is self-service and versioned, independent of task editing privileges", async () => {
  const id = actors.worker;
  const value = await rpc("worker", "save", { id, image: jpeg, version: 0 });
  assert.equal(value.version, 1);
  assert.equal((await rpc("admin", "read", { ids: [id] }))[0].image, jpeg);
  await assert.rejects(
    rpc("worker", "save", { id, image: jpeg, version: 0 }),
    /başka bir sekmede/,
  );
  const removed = await rpc("worker", "remove", { id, version: 1 });
  assert.equal(removed.image, null);
  assert.equal(removed.version, 2);
  const viewer = await rpc("viewer", "save", {
    id: actors.viewer,
    image: jpeg,
    version: 0,
  });
  assert.equal(viewer.version, 1);
});
test("even a manager cannot overwrite someone else’s photo or read another branch", async () => {
  await assert.rejects(
    rpc("admin", "save", { id: actors.worker, image: jpeg, version: 2 }),
    /kendi profil/,
  );
  assert.deepEqual(await rpc("other", "read", { ids: [actors.worker] }), []);
  assert.deepEqual(await rpc("admin", "read", { ids: [actors.inactive] }), []);
});
test("anonymous, inactive, malformed, SVG and oversized writes fail closed", async () => {
  await assert.rejects(rpc("admin", "read", { ids: [actors.worker] }, "anon"));
  await assert.rejects(
    rpc("inactive", "read", { ids: [actors.worker] }),
    /Aktif ERP/,
  );
  await assert.rejects(
    rpc("worker", "save", {
      id: actors.worker,
      image: "data:image/svg+xml;base64,abc",
      version: 2,
    }),
  );
  await assert.rejects(
    rpc("worker", "save", {
      id: actors.worker,
      image: jpeg + "a".repeat(100000),
      version: 2,
    }),
  );
  await assert.rejects(
    rpc("worker", "read", { ids: Array(101).fill(actors.worker) }),
  );
  await assert.rejects(
    db.transaction(async (tx) => {
      await tx.exec("set local role authenticated");
      await tx.query("select * from app_private.employee_profile_photos");
    }),
  );
});
test("AI analysis budget is enforced in the database and excludes viewers", async () => {
  const reserve = (actor) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)", [
        actors[actor],
      ]);
      await tx.exec("set local role authenticated");
      return (
        await tx.query("select public.task2_command_analysis_reserve() as ok")
      ).rows[0].ok;
    });
  for (let i = 0; i < 12; i++) assert.equal(await reserve("worker"), true);
  assert.equal(await reserve("worker"), false);
  await assert.rejects(reserve("viewer"), /yetkisi gerekli/);
});

const validPlan = {
  tasks: [
    {
      title: "Raporu hazırla",
      assignee: "ceo",
      project: "p1",
      due: null,
      priority: "high",
      yearUnspecified: false,
    },
  ],
  questions: [],
  yearMissing: false,
  noDeadline: false,
};
const request = (body, token = "ok", origin = "https://samivolkan.github.io") =>
  new Request("https://example.invalid", {
    method: "POST",
    headers: {
      Origin: origin,
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
const handler = (overrides = {}) =>
  createCommandPlanHandler({
    origins: ["https://samivolkan.github.io"],
    configured: true,
    authorize: async (t) =>
      t === "Bearer ok" ? { role: "calisan", ...choices } : null,
    reserve: async () => true,
    complete: async () => validPlan,
    ...overrides,
  });
test("AI endpoint authenticates, checks origins and accepts only a bounded command", async () => {
  const h = handler();
  assert.equal((await h(request({ command: "Rapor" }, "bad"))).status, 403);
  assert.equal(
    (await h(request({ command: "Rapor" }, "ok", "https://untrusted.invalid")))
      .status,
    403,
  );
  assert.equal(
    (await h(request({ command: "Rapor", actor: "ceo" }))).status,
    400,
  );
  assert.equal((await h(request({ command: "a".repeat(12001) }))).status, 400);
  const r = await h(request({ command: "Rapor" }));
  assert.equal(r.status, 200);
  assert.deepEqual((await r.json()).tasks, validPlan.tasks);
});
test("AI absence is explicit, quota failures do not call the model and invalid IDs are rejected", async () => {
  const unavailable = await handler({ configured: false })(
    request({ command: "Rapor" }),
  );
  assert.equal((await unavailable.json()).code, "AI_UNAVAILABLE");
  assert.equal(
    (
      await handler({
        reserve: async () => false,
        complete: async () => {
          throw Error("must not run");
        },
      })(request({ command: "Rapor" }))
    ).status,
    429,
  );
  assert.equal(
    (
      await handler({
        complete: async () => ({
          ...validPlan,
          tasks: [{ ...validPlan.tasks[0], assignee: "outsider" }],
        }),
      })(request({ command: "Rapor" }))
    ).status,
    422,
  );
});
