import assert from "node:assert/strict";
import { chromium } from "playwright";
import { actors } from "./fixture.mjs";

// A dedicated synthetic database; never accept an ERP or public service URL.
const origin = "http://127.0.0.1:43975",
  stamp = Date.now(),
  errors = [],
  checks = [];
const pass = (label) => {
  checks.push(label);
  console.log("PASS " + label);
};
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  args: ["--no-sandbox"],
});
const contexts = [];
const token = (actor) =>
  `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ sub: actors[actor], exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.test`;
async function session(actor) {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    locale: "tr-TR",
  });
  contexts.push(ctx);
  await ctx.addInitScript(
    (s) =>
      localStorage.setItem(
        "ototr-dealer-supabase-session-v1",
        JSON.stringify(s),
      ),
    {
      access_token: token(actor),
      refresh_token: actor,
      email: actor + "@example.invalid",
      expires_at: Date.now() + 3600000,
    },
  );
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(origin + "/isler/app/#home");
  await p.locator(".home-stats").waitFor();
  return p;
}
async function read(p, actor = "admin") {
  const r = await p.request.get(origin + "/api/workspace", {
    headers: {
      Authorization: "Bearer " + token(actor),
      "X-Kokpit-Request": "1",
    },
  });
  assert.equal(r.status(), 200);
  return r.json();
}
async function update(p, actor, change) {
  const current = await read(p, actor);
  change(current.data);
  const r = await p.request.put(origin + "/api/workspace", {
    headers: {
      Authorization: "Bearer " + token(actor),
      "X-Kokpit-Request": "1",
    },
    data: { version: current.version, data: current.data },
  });
  assert.equal(r.status(), 200, await r.text());
  return r.json();
}
async function edit(p, title) {
  const close = p.locator(".drawer [data-a=closeDrawer]");
  if (await close.count()) await close.click();
  await p.locator(".sitem[data-r=tasks]").click();
  await p
    .locator("[data-a=openTask]")
    .filter({ hasText: title })
    .first()
    .click();
  await p.locator(".drawer [data-a=ctxBtn][data-ctx=task]").click();
  await p.locator("[data-a=editTask]").click();
  await p.locator("#f-title").waitFor();
}
try {
  const admin = await session("admin");
  const original = "Düzenleme kaydı " + stamp,
    rejected = "Reddedilen düzenleme " + stamp;
  await admin.locator(".home-actions [data-a=newTask]").click();
  await admin.locator("#f-title").fill(original);
  await admin.locator("#f-submit").click();
  await admin.locator("#f-submit").waitFor({ state: "detached" });
  const created = (await read(admin)).data.tasks.find(
    (t) => t.title === original,
  );
  assert.ok(created);
  await edit(admin, original);
  await admin.locator("#f-title").fill(rejected);
  await admin.route("**/api/workspace", (route) =>
    route.request().method() === "PUT"
      ? route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "Sentetik kayıt reddi" }),
        })
      : route.continue(),
  );
  const failed = admin.waitForResponse(
    (r) =>
      r.url().endsWith("/api/workspace") &&
      r.request().method() === "PUT" &&
      r.status() === 503,
  );
  await admin.locator("#f-submit").click();
  await failed;
  await admin.locator("#f-title").waitFor({ state: "visible", timeout: 2000 });
  assert.equal(
    await admin.locator("#f-title").inputValue(),
    rejected,
    "Reddedilen formdaki taslak korunmalı",
  );
  assert.equal(
    (await read(admin)).data.tasks.find((t) => t.id === created.id).title,
    original,
  );
  pass("rejected edit keeps form and server task unchanged");
  await admin.unroute("**/api/workspace");
  await admin.locator(".task-form [data-pop=assignee]").click();
  await admin
    .getByLabel("Şube", { exact: true })
    .selectOption({ label: "Test Bursa Şubesi" });
  await admin
    .locator(`[data-pop-root] [data-a=popPick][data-v="${actors.worker}"]`)
    .click();
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await admin.route("**/api/workspace", async (route) => {
    if (route.request().method() === "PUT") await held;
    await route.continue();
  });
  const pending = admin.waitForRequest(
    (r) => r.url().endsWith("/api/workspace") && r.method() === "PUT",
  );
  const countBefore = (await read(admin)).data.activity.filter(
    (a) => a.task === created.id,
  ).length;
  await admin.locator("#f-submit").evaluate((el) => {
    el.click();
    el.click();
  });
  await pending;
  assert.equal(await admin.locator("#f-submit").isDisabled(), true);
  await admin.keyboard.press("Escape");
  assert.equal(
    await admin.locator("#f-title").count(),
    1,
    "Kayıt beklerken form kapanmamalı",
  );
  release();
  await admin.locator("#f-submit").waitFor({ state: "detached" });
  await admin.unroute("**/api/workspace");
  let saved = await read(admin);
  assert.equal(saved.data.tasks.filter((t) => t.id === created.id).length, 1);
  assert.equal(
    saved.data.tasks.find((t) => t.id === created.id).assignee,
    actors.worker,
  );
  assert.equal(
    saved.data.activity.filter((a) => a.task === created.id).length,
    countBefore + 2,
    "Çift tıklama aynı düzenlemeyi tekrar uygulamamalı",
  );
  pass(
    "retry and reassignment wait for server acknowledgement; double click and Escape are safe",
  );

  const worker = await session("worker"),
    workerTitle = "Çalışan düzenlemesi " + stamp;
  await edit(worker, rejected);
  await worker.locator("#f-title").fill(workerTitle);
  await worker.locator("#f-desc").fill("Çalışan tarafından kontrol edildi.");
  await worker.locator("#f-submit").click();
  await worker.locator("#f-submit").waitFor({ state: "detached" });
  saved = await read(admin);
  assert.equal(
    saved.data.tasks.find((t) => t.id === created.id).title,
    workerTitle,
  );
  assert.equal(
    saved.data.tasks.find((t) => t.id === created.id).desc,
    "<p>Çalışan tarafından kontrol edildi.</p>",
  );
  await worker.reload();
  await worker
    .locator("[data-a=openTask]")
    .filter({ hasText: workerTitle })
    .first()
    .waitFor();
  pass(
    "recipient edits an assigned task in a separate session; manager and reload read the saved values",
  );

  const recoveredTitle = "Yanıt kaybı sonrası doğrulama " + stamp;
  await edit(worker, workerTitle);
  await worker.locator("#f-title").fill(recoveredTitle);
  const oldHistory = (await read(admin)).data.activity.filter(
    (a) => a.task === created.id,
  ).length;
  await worker.route("**/api/workspace", async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    const r = await route.fetch();
    assert.equal(r.status(), 200);
    await route.abort("failed");
  });
  await worker.locator("#f-submit").click();
  await worker.locator("#f-submit").waitFor({ state: "detached" });
  await worker.unroute("**/api/workspace");
  saved = await read(admin);
  assert.equal(
    saved.data.tasks.find((t) => t.id === created.id).title,
    recoveredTitle,
  );
  assert.equal(
    saved.data.activity.filter((a) => a.task === created.id).length,
    oldHistory + 1,
  );
  pass(
    "lost response is confirmed by changed field values without replaying the edit",
  );

  await admin.reload();
  await admin.locator(".sitem[data-r=tasks]").waitFor();
  await edit(admin, recoveredTitle);
  const mergedTitle = "Ayrı alanlar korundu " + stamp;
  await admin.locator("#f-title").fill(mergedTitle);
  await update(worker, "worker", (data) => {
    data.tasks.find((t) => t.id === created.id).priority = "high";
  });
  await admin.locator("#f-submit").click();
  await admin.locator("#f-submit").waitFor({ state: "detached" });
  saved = await read(admin);
  assert.equal(
    saved.data.tasks.find((t) => t.id === created.id).title,
    mergedTitle,
  );
  assert.equal(
    saved.data.tasks.find((t) => t.id === created.id).priority,
    "high",
  );
  pass("stale edit keeps a colleague’s independent priority change");

  await edit(admin, mergedTitle);
  const draft = "Korunacak yerel taslak " + stamp,
    remoteTitle = "Diğer oturumun başlığı " + stamp;
  await admin.locator("#f-title").fill(draft);
  await update(worker, "worker", (data) => {
    data.tasks.find((t) => t.id === created.id).title = remoteTitle;
  });
  const conflict = admin.waitForResponse(
    (r) =>
      r.url().endsWith("/api/workspace") &&
      r.request().method() === "PUT" &&
      r.status() === 409,
  );
  await admin.locator("#f-submit").click();
  await conflict;
  await admin
    .getByText(
      /Aynı alan başka bir kullanıcı|Düzenlediğiniz alan başka bir kullanıcı/,
    )
    .first()
    .waitFor();
  assert.equal(await admin.locator("#f-title").inputValue(), draft);
  assert.equal(
    (await read(admin)).data.tasks.find((t) => t.id === created.id).title,
    remoteTitle,
  );
  pass(
    "same-field conflict preserves the draft and never overwrites the colleague",
  );
  await admin.locator(".modal-f [data-a=closeModal]").click();
  await admin.reload();
  await admin.locator(".sitem[data-r=tasks]").waitFor();
  await edit(admin, remoteTitle);
  await admin.locator("#f-title").fill("Silinen görev taslağı " + stamp);
  await update(admin, "admin", (data) => {
    data.tasks = data.tasks.filter((t) => t.id !== created.id);
  });
  await admin.locator("#f-submit").click();
  await admin
    .getByText(
      /Aynı alan başka bir kullanıcı|Görev artık bulunamıyor|Görev silinmiş/,
    )
    .first()
    .waitFor();
  assert.equal(await admin.locator("#f-title").count(), 1);
  assert.ok(!(await read(admin)).data.tasks.some((t) => t.id === created.id));
  pass("a deleted task cannot be recreated by its old form");

  const demoCtx = await browser.newContext();
  contexts.push(demoCtx);
  const demo = await demoCtx.newPage();
  demo.on("pageerror", (e) => errors.push(e.message));
  await demo.goto(origin + "/isler/app/?demo=task#home");
  await demo.locator(".home-actions [data-a=newTask]").click();
  const demoTitle = "Yerel düzenleme " + stamp;
  await demo.locator("#f-title").fill(demoTitle);
  await demo.locator("#f-submit").click();
  await demo.locator("#f-submit").waitFor({ state: "detached" });
  await edit(demo, demoTitle);
  await demo.locator("#f-title").fill("Kota hatasında kalan taslak " + stamp);
  await demo.evaluate(() => {
    const native = Storage.prototype.setItem;
    window.__restoreStorage = () => (Storage.prototype.setItem = native);
    Storage.prototype.setItem = function (key, value) {
      if (key === "ototr.isler.public-task-demo.v1")
        throw new DOMException("Full", "QuotaExceededError");
      return native.call(this, key, value);
    };
  });
  await demo.locator("#f-submit").click();
  await demo
    .getByText(/Görev tarayıcıya kaydedilemedi/)
    .first()
    .waitFor();
  assert.equal(
    await demo.locator("#f-title").inputValue(),
    "Kota hatasında kalan taslak " + stamp,
  );
  const persisted = await demo.evaluate(
    (title) =>
      JSON.parse(
        localStorage.getItem("ototr.isler.public-task-demo.v1"),
      ).data.tasks.find((t) => t.title === title),
    demoTitle,
  );
  assert.ok(persisted);
  await demo.evaluate(() => window.__restoreStorage());
  pass("demo storage failure keeps the edit draft and original saved task");
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({ checks: checks.length, browserErrors: errors.length }),
  );
} finally {
  await Promise.all(contexts.map((ctx) => ctx.close()));
  await browser.close();
}
