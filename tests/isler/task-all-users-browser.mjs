async function ensureCommandMenu(p){const button=p.getByRole('button',{name:'Komutla görev oluştur',exact:true});if(!await button.isVisible())await p.locator('.oh-create-menu>summary').click();}
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";
import { TASK_TEST_ROSTER } from "./task-user-roster.mjs";

// Only synthetic sessions on the isolated server. Never accept a production URL.
const origin = "http://127.0.0.1:43825";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
const cases = [],
  contexts = [],
  errors = [],
  stamp = Date.now();
const record = (name, extra = {}) => {
  cases.push({ check: name, ...extra, status: "passed" });
  console.log("PASS " + name + (extra.user ? " · " + extra.user : ""));
};
const token = (id) =>
  `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ sub: id, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.test`;
const session = async (person) => {
  const ctx = await browser.newContext({
    viewport: { width: 1440, height: 980 },
    locale: "tr-TR",
  });
  contexts.push(ctx);
  if (person)
    await ctx.addInitScript(
      (p) =>
        localStorage.setItem(
          "ototr-dealer-supabase-session-v1",
          JSON.stringify({
            access_token: p.token,
            refresh_token: p.actor,
            email: p.actor + "@example.invalid",
            expires_at: Date.now() + 3600000,
          }),
        ),
      { token: token(person.id), actor: person.actor },
    );
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(
    origin + "/isler/app/" + (person ? "#home" : "?demo=task#home"),
  );
  await page.locator(".home-stats").waitFor();
  return page;
};
const read = async (page, actor) => {
  const r = await page.request.get(origin + "/api/workspace", {
    headers: { Authorization: "Bearer " + actor },
  });
  assert.equal(r.status(), 200);
  return r.json();
};
const put = async (page, actor, data, version) => {
  const r = await page.request.put(origin + "/api/workspace", {
    headers: { Authorization: "Bearer " + actor, "X-Kokpit-Request": "1" },
    data: { data, version },
  });
  assert.equal(r.status(), 200, await r.text());
  return r.json();
};
const refresh = async (page) => {
  const done = page.waitForResponse(
    (r) => r.url().endsWith("/api/workspace") && r.request().method() === "GET",
  );
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await done;
};
const openForm = async (page, title) => {
  await page.locator('.sitem[data-r="home"]').click();
  await page.locator('.home-actions [data-a="newTask"]').click();
  await page.locator("#f-title").fill(title);
};
const submit = async (page) => {
  await page.locator("#f-submit").click();
  await page.locator("#f-submit").waitFor({ state: "detached" });
};
const myTasks = async (page, title) => {
  await page.locator('.sitem[data-r="mytasks"]').click();
  await page.locator('[data-a=todayTab][data-v=all]').click();
  await page
    .locator('[data-a="openTask"]')
    .filter({ hasText: title })
    .first()
    .waitFor();
};

try {
  const demo = await session();
  const roster = await demo
    .locator("#demo-persona option")
    .evaluateAll((opts) =>
      opts.map((o) => ({ id: o.value, name: o.textContent })),
    );
  assert.equal(roster.length, 19);
  for (const person of roster) {
    await demo.locator("#demo-persona").selectOption(person.id);
    await demo.locator('.sitem[data-r="home"]').click();
    if (person.id === "demo-viewer") {
      assert.equal(
        await demo.locator('.home-actions [data-a="newTask"]').count(),
        0,
      );
      await demo.keyboard.press("n");
      assert.equal(await demo.locator("#f-title").count(), 0);
      record("Demo izleyici görev oluşturamaz", { user: person.id });
      continue;
    }
    const title = `Kişi bazlı demo ${person.id} ${stamp}`;
    await openForm(demo, title);
    await submit(demo);
    await myTasks(demo, title);
    await demo.reload();
    await demo
      .locator('[data-a="openTask"]')
      .filter({ hasText: title })
      .first()
      .waitFor();
    const stored = await demo.evaluate(
      (title) =>
        JSON.parse(
          localStorage.getItem("ototr.isler.public-task-demo.v1"),
        ).data.tasks.find((t) => t.title === title),
      title,
    );
    assert.equal(stored.assignee, person.id);
    assert.equal(stored.creator, person.id);
    record("Demo oluşturma → Görevlerim → yenileme", {
      user: person.id,
      name: person.name,
    });
  }
  await demo.locator("#demo-persona").selectOption("demo-yonetici");
  await demo.locator('.sitem[data-r="home"]').click();
  await ensureCommandMenu(demo);
  await demo
    .getByRole("button", { name: "Komutla görev oluştur", exact: true })
    .click();
  const receivers = roster.filter((p) => p.id !== "demo-viewer");
  const titles = receivers.map((p) => `Özel proje ataması ${p.id} ${stamp}`);
  await demo.locator("#command-text").fill("2030-12-18\n" + titles.join("\n"));
  await demo.locator('[data-a="commandAnalyze"]').click();
  await demo.locator(".tc-table").waitFor();
  await demo
    .locator("#tc-common-project")
    .selectOption({ label: "Genel Merkez · Demo" });
  for (let i = 0; i < receivers.length; i++)
    await demo
      .locator('.tc-table [name="assignee"]')
      .nth(i)
      .selectOption(receivers[i].id);
  await demo.locator('[data-a="commandConfirm"]').click();
  await demo
    .getByRole("heading", {
      name: `${receivers.length} görev kaydedildi`,
      exact: true,
    })
    .waitFor();
  await demo.getByRole("button", { name: "Tamam", exact: true }).click();
  for (let i = 0; i < receivers.length; i++) {
    const person = receivers[i];
    await demo.locator("#demo-persona").selectOption(person.id);
    await myTasks(demo, titles[i]);
    if (!["demo-yonetici", "demo-coord"].includes(person.id))
      assert.equal(
        await demo
          .getByText(titles[(i + 1) % titles.length], { exact: true })
          .count(),
        0,
      );
    await demo
      .locator('[data-a="openTask"]')
      .filter({ hasText: titles[i] })
      .first()
      .click();
    await demo.locator('[data-a=lifecycleAction][data-action=accept]').click();
    await demo.locator('[data-in=lifecycleNote]').fill('Kişi bazlı güncel sonuç kanıtı');
    await demo.locator('[data-a=lifecycleAction][data-action=submit]').click();
    const status = await demo.evaluate(
      (title) =>
        JSON.parse(
          localStorage.getItem("ototr.isler.public-task-demo.v1"),
        ).data.tasks.find((t) => t.title === title).status,
      titles[i],
    );
    assert.equal(status, "done");
    await demo.locator('[data-a="closeDrawer"]').click();
    record("Demo özel projedeki atama → sorumlu görür ve tamamlar", {
      user: person.id,
    });
  }
  const pages = new Map();
  for (const person of TASK_TEST_ROSTER) {
    const p = await session(person);
    pages.set(person.actor, p);
    const title = `Canlı rol matrisi ${person.actor} ${stamp}`;
    await openForm(p, title);
    await submit(p);
    await myTasks(p, title);
    const stored = (await read(p, person.actor)).data.tasks.find(
      (t) => t.title === title,
    );
    assert.ok(stored);
    assert.equal(stored.assignee, person.id);
    assert.equal(stored.creator, person.id);
    await p.reload();
    await p
      .locator('[data-a="openTask"]')
      .filter({ hasText: title })
      .first()
      .waitFor();
    record("ERP oluşturma → sunucu → Görevlerim → yenileme", {
      user: person.actor,
      role: person.role,
      scope: person.branch || "hq",
    });
    await p
      .locator('[data-a="openTask"]')
      .filter({ hasText: title })
      .first()
      .click();
    const completed = p.waitForResponse(
      (r) =>
        r.url().endsWith("/api/workspace") && r.request().method() === "PUT",
    );
    await p.locator('.drawer [data-a="toggleDone"]').click();
    assert.equal((await completed).status(), 200);
    assert.equal(
      (await read(p, person.actor)).data.tasks.find((t) => t.title === title)
        .status,
      "done",
    );
    await p.locator('[data-a="closeDrawer"]').click();
    record("ERP sorumlusu görevi tamamlar; kapanış sunucuda kalır", {
      user: person.actor,
      role: person.role,
    });
  }
  const a = pages.get("roster4"),
    b = pages.get("roster5");
  await Promise.all([refresh(a), refresh(b)]);
  const ta = `Eşzamanlı A ${stamp}`,
    tb = `Eşzamanlı B ${stamp}`;
  await Promise.all([openForm(a, ta), openForm(b, tb)]);
  await Promise.all([submit(a), submit(b)]);
  const both = (await read(a, "roster1")).data.tasks;
  assert.equal(both.filter((t) => t.title === ta).length, 1);
  assert.equal(both.filter((t) => t.title === tb).length, 1);
  assert.notEqual(
    both.find((t) => t.title === ta).key,
    both.find((t) => t.title === tb).key,
  );
  record(
    "İki ayrı ERP oturumu eşzamanlı görev oluşturur; iki kayıt ve görev numarası korunur",
  );

  const failed = `Reddedilen kayıt ${stamp}`;
  await openForm(a, failed);
  await a.route("**/api/workspace", async (route) => {
    if (route.request().method() === "PUT")
      await route.fulfill({
        status: 403,
        json: { error: "İzole kayıt reddi testi" },
      });
    else await route.continue();
  });
  await a.locator("#f-submit").click();
  await a.locator("#toasts").getByText("İzole kayıt reddi testi", { exact: true }).waitFor();
  assert.equal(await a.locator("#f-title").inputValue(), failed);
  assert.equal(
    (await read(a, "roster4")).data.tasks.filter((t) => t.title === failed)
      .length,
    0,
  );
  await a.unroute("**/api/workspace");
  await submit(a);
  assert.equal(
    (await read(a, "roster4")).data.tasks.filter((t) => t.title === failed)
      .length,
    1,
  );
  record(
    "Sunucu reddi sahte başarı üretmez; form korunur ve tekrar deneme tek kayıt oluşturur",
  );

  const lost = `Kaybolan yanıt ${stamp}`;
  await openForm(a, lost);
  await a.route("**/api/workspace", async (route) => {
    if (route.request().method() === "PUT") {
      await route.fetch();
      await route.abort("connectionreset");
    } else await route.continue();
  });
  await submit(a);
  await a.unroute("**/api/workspace");
  assert.equal(
    (await read(a, "roster4")).data.tasks.filter((t) => t.title === lost)
      .length,
    1,
  );
  record("Sunucu yanıtı kesilse de kayıt doğrulanır; mükerrer görev oluşmaz");

  // Assign a private task across project membership, not across ERP branches.
  const manager = pages.get("roster10"),
    worker = pages.get("roster12");
  let state = await read(manager, "roster10");
  const privateTitle = `Özel görev teslimi ${stamp}`,
    secret = `secret-${stamp}`;
  state.data.projects.push({
    id: secret,
    key: "GIZ",
    name: "Özel test projesi",
    private: true,
    members: [TASK_TEST_ROSTER[9].id],
  });
  state.data.projOrder.push(secret);
  const template = structuredClone(state.data.tasks[0]);
  state.data.tasks.push({
    ...template,
    id: `private-${stamp}`,
    title: privateTitle,
    project: secret,
    assignee: TASK_TEST_ROSTER[11].id,
    creator: TASK_TEST_ROSTER[9].id,
    status: "todo",
    observers: ["10000000-0000-0000-0000-000000000003"],
  });
  state.data.tasks.push({
    ...template,
    id: `private-other-${stamp}`,
    title: `Görülmemeli ${stamp}`,
    project: secret,
    assignee: TASK_TEST_ROSTER[9].id,
    creator: TASK_TEST_ROSTER[9].id,
    status: "todo",
  });
  await put(manager, "roster10", state.data, state.version);
  await refresh(worker);
  await myTasks(worker, privateTitle);
  await worker
    .locator('[data-a="openTask"]')
    .filter({ hasText: privateTitle })
    .first()
    .click();
  await worker.locator('.drawer [data-a="toggleDone"]').click();
  await worker.waitForResponse(
    (r) =>
      r.url().endsWith("/api/workspace") &&
      r.request().method() === "PUT" &&
      r.status() === 200,
  );
  assert.equal(
    (await read(manager, "roster10")).data.tasks.find(
      (t) => t.title === privateTitle,
    ).status,
    "done",
  );
  assert.ok(
    !(await read(worker, "roster12")).data.tasks.some(
      (t) => t.title === `Görülmemeli ${stamp}`,
    ),
  );
  record(
    "Özel görev sorumlunun ayrı oturumuna düşer; tamamlanma yöneticide görünür ve diğer özel görev gizli kalır",
  );
  const viewer = await session({
    id: "10000000-0000-0000-0000-000000000003",
    actor: "viewer",
  });
  assert.equal(
    await viewer.locator('.home-actions [data-a="newTask"]').count(),
    0,
  );
  await viewer.locator('.sitem[data-r="tasks"]').click();
  await viewer
    .locator('[data-a="openTask"]')
    .filter({ hasText: privateTitle })
    .first()
    .click();
  assert.ok(
    await viewer
      .locator('.drawer [data-a="toggleDone"]')
      .evaluateAll(
        (nodes) => nodes.length > 0 && nodes.every((n) => n.disabled),
      ),
  );
  assert.ok(
    !(await read(viewer, "viewer")).data.tasks.some(
      (t) => t.title === `Görülmemeli ${stamp}`,
    ),
  );
  record("ERP gözlemci özel görevi görür; görev oluşturamaz veya tamamlayamaz");
  assert.ok(
    !(await read(pages.get("roster18"), "roster18")).data.tasks.some(
      (t) => t.title === privateTitle,
    ),
  );
  record("Başka şubedeki hesap görev verisini alamaz");
  await worker.locator('[data-a="closeDrawer"]').click();
  await worker.route("**/api/workspace", async (route) => {
    if (route.request().method() !== "GET") return route.continue();
    const response = await route.fetch(),
      data = await response.json();
    data.identity.role = "izleyici";
    data.directory.find((p) => p.id === TASK_TEST_ROSTER[11].id).role = "Guest";
    await route.fulfill({ response, json: data });
  });
  await refresh(worker);
  await worker.locator('.sitem[data-r="home"]').click();
  await worker.waitForFunction(
    () => !document.querySelector('.home-actions [data-a="newTask"]'),
  );
  await worker.unroute("**/api/workspace");
  await refresh(worker);
  await worker.locator('.home-actions [data-a="newTask"]').waitFor();
  record("Görev sürümü değişmese de İK rol değişikliği açık oturuma yansır");
  await worker.route("**/api/workspace", (route) =>
    route.request().method() === "GET"
      ? route.fulfill({
          status: 403,
          json: { error: "Aktif ERP hesabı gerekli." },
        })
      : route.continue(),
  );
  await worker.evaluate(() => window.dispatchEvent(new Event("focus")));
  await worker.getByLabel("Parola", { exact: true }).waitFor();
  record("Pasif veya yetkisi kaldırılmış oturum eski görev ekranında kalmaz");
  assert.deepEqual(errors, []);
  record("Tüm kullanıcı geçişlerinde sıfır tarayıcı çalışma hatası");
} catch (error) {
  console.error(error);
  cases.push({
    name: "Test kesintisi",
    status: "failed",
    error: error.message,
  });
  throw error;
} finally {
  await fs.writeFile(
    "/workspace/work/task-all-users-results.json",
    JSON.stringify({ date: new Date().toISOString(), cases, errors }, null, 2),
  );
  await Promise.all(contexts.map((c) => c.close()));
  await browser.close();
}
