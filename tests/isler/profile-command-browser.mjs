async function ensureCommandMenu(p){const button=p.getByRole('button',{name:'Komutla görev oluştur',exact:true});if(!await button.isVisible())await p.locator('.oh-create-menu>summary').click();}
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { actors } from "./fixture.mjs";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  headless: true,
  args: ["--no-sandbox"],
});
const origin = "http://127.0.0.1:43824",
  base = origin + "/isler/app/";
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
});
const page = await ctx.newPage(),
  errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.setDefaultTimeout(10000);
const go = (route) => page.locator(`.sitem[data-r="${route}"]`).click();
const saved = () =>
  page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("ototr.isler.public-task-demo.v1")).data,
  );
const command = `**16 Aralık Çarşamba**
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
**Codex talimatı:** Bu 10 görevi ayrı ayrı kaydet. Sorumlu Volkan Korkmaz, öncelik yüksek olsun.`;
const openCommand = async (text) => {
  await ensureCommandMenu(page);
  await page
    .getByRole("button", { name: "Komutla görev oluştur", exact: true })
    .click();
  await page.locator("#command-text").fill(text);
  await page
    .getByRole("button", { name: "Talimatı analiz et", exact: true })
    .click();
};
const photoCard = async (id) => {
  await go("organization");
  await page.getByRole("button", { name: /^Çalışanlar/ }).click();
  await page.locator(`.od-person[data-id="${id}"]`).first().click();
  await page.locator("#employee-card").waitFor();
};
const openPhoto = async (p = page) => {
  await p.locator('[data-a="profilePhotoOpen"]').last().click();
  await p.locator("#profile-photo-file").waitFor({ state: "attached" });
  await p.locator('[data-a="profilePhotoChoose"]').waitFor();
  await p.waitForFunction(
    () =>
      !document.querySelector('[data-a="profilePhotoChoose"]')?.disabled &&
      !document.querySelector(".pp-body")?.disabled,
  );
};
const file = async (p = page) =>
  Buffer.from(
    await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 800;
      c.height = 600;
      const x = c.getContext("2d");
      x.fillStyle = "#167dbb";
      x.fillRect(0, 0, 800, 600);
      x.fillStyle = "#ffb12e";
      x.fillRect(260, 120, 280, 360);
      return c.toDataURL("image/png").split(",")[1];
    }),
    "base64",
  );
try {
  await page.goto(base + "?demo=task#home");
  await page.locator("#demo-persona").selectOption("demo-yonetici");
  await go("home");
  const commandButton = page.locator('.home-actions [data-a="openTaskCommand"]');
  assert.equal(await commandButton.isVisible(),false,'Komut oluşturma isteğe bağlı menüde olmalı');
  const before = (await saved()).tasks.length;
  await openCommand(command);
  assert.equal(await page.locator(".tc-table tbody tr").count(), 10);
  assert.equal(
    (await saved()).tasks.length,
    before,
    "Analiz görev kaydetmemeli",
  );
  await page
    .getByRole("button", { name: "10 görevi oluştur", exact: true })
    .click();
  assert.match(await page.locator(".tc-error").innerText(), /yılını onaylayın/);
  await page.locator("#tc-common-year").selectOption("2026");
  await page
    .locator("#tc-common-project")
    .selectOption({ label: "Franchise · Demo" });
  await page.screenshot({ path: "/workspace/work/task-command-review.png" });
  assert.equal(
    await page
      .locator('.tc-table select[name="assignee"]')
      .first()
      .inputValue(),
    "demo-yonetici",
  );
  // Two click events in one task must still create exactly one batch.
  await page.locator('[data-a="commandConfirm"]').evaluate((el) => {
    el.click();
    el.click();
  });
  await page
    .getByRole("heading", { name: "10 görev kaydedildi", exact: true })
    .waitFor();
  const stored = await saved(),
    newTasks = stored.tasks.slice(-10);
  assert.equal(stored.tasks.length, before + 10);
  assert.ok(
    newTasks.every(
      (t) => t.assignee === "demo-yonetici" && t.priority === "high",
    ),
  );
  assert.deepEqual(
    newTasks.map((t) => t.due.slice(-2)),
    ["16", "16", "16", "17", "17", "17", "17", "18", "18", "18"],
  );
  await page.getByRole("button", { name: "Tamam", exact: true }).click();
  await page.reload();
  await go("home");
  await commandButton.waitFor({state:"attached"});
  assert.equal((await saved()).tasks.length, before + 10);
  await openCommand(command);
  await page.locator("#tc-common-year").selectOption("2026");
  await page
    .locator("#tc-common-project")
    .selectOption({ label: "Franchise · Demo" });
  await page
    .getByText(
      "10 görev aynı başlık, sorumlu, proje ve tarihle zaten mevcut. Tekrar oluşturulmayacak.",
      { exact: true },
    )
    .waitFor();
  assert.ok(await page.locator('[data-a="commandConfirm"]').isDisabled());
  await page.locator('.tc-modal [data-a="closeModal"]').first().click();
  await openCommand("Raporu hazırla\nYönetimi bilgilendir");
  await page.locator("#tc-common-assignee").selectOption("demo-yonetici");
  await page
    .locator("#tc-common-project")
    .selectOption({ label: "Genel Merkez · Demo" });
  await page.locator('input[name="noDeadline"]').check();
  await page.locator('.tc-modal [data-a="closeModal"]').first().click();
  assert.equal(
    (await saved()).tasks.length,
    before + 10,
    "Vazgeçilen görevler kaydedilmemeli",
  );
  await openCommand("Depolama hatası denemesi");
  await page.locator("#tc-common-assignee").selectOption("demo-yonetici");
  await page
    .locator("#tc-common-project")
    .selectOption({ label: "Genel Merkez · Demo" });
  await page.locator('input[name="noDeadline"]').check();
  await page.evaluate(() => {
    window.__setItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k === "ototr.isler.public-task-demo.v1")
        throw new DOMException("Quota", "QuotaExceededError");
      return window.__setItem.call(this, k, v);
    };
  });
  await page.locator('[data-a="commandConfirm"]').click();
  await page.locator(".tc-error").waitFor();
  assert.equal((await saved()).tasks.length, before + 10);
  await page.evaluate(() => {
    Storage.prototype.setItem = window.__setItem;
    delete window.__setItem;
  });
  await page.locator('[data-a="commandBack"]').click();
  await page.locator('.tc-modal [data-a="closeModal"]').first().click();
  console.log(
    "PASS demo command: placement, ten tasks, questions, year, preview, cancel, duplicate clicks, duplicates, reload, quota rollback",
  );

  await photoCard("demo-finance");
  await openPhoto();
  await page.locator("#profile-photo-file").setInputFiles({
    name: "unsafe.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await page
    .getByText("JPG, PNG veya WebP biçiminde bir fotoğraf seçin.", {
      exact: true,
    })
    .waitFor();
  await page.locator("#profile-photo-file").setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("not a picture"),
  });
  await page
    .getByText(
      "Görsel açılamadı. Geçerli bir JPG, PNG veya WebP dosyası seçin.",
      { exact: true },
    )
    .waitFor();
  await page.locator("#profile-photo-file").setInputFiles({
    name: "huge.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.alloc(5 * 1024 * 1024 + 1),
  });
  await page
    .getByText("Fotoğraf 5 MB veya daha küçük olmalı.", { exact: true })
    .waitFor();
  const png = await file();
  await page.locator("#profile-photo-file").setInputFiles({
    name: "portrait.png",
    mimeType: "image/png",
    buffer: png,
  });
  await page.locator("#pp-zoom").waitFor();
  await page.locator("#pp-zoom").fill("1.5");
  await page.locator("#pp-x").fill("65");
  const portrait = await page
    .locator("#profile-photo-preview img")
    .getAttribute("src");
  await page.screenshot({ path: "/workspace/work/task-profile-photo.png" });
  assert.ok(
    portrait.startsWith("data:image/jpeg;base64,") && portrait.length < 100000,
  );
  await page.locator('[data-a="profilePhotoSave"]').click();
  await page.locator(".pp-modal").waitFor({ state: "detached" });
  assert.equal(
    await page.locator(".ep-portrait img").getAttribute("src"),
    portrait,
  );
  const data = await saved();
  assert.ok(
    !JSON.stringify(data).includes("data:image/"),
    "Fotoğraf görev JSON’una girmemeli",
  );
  await page.locator(".ep-close").click();
  assert.ok(
    await page
      .locator('.od-person[data-id="demo-finance"] .profile-photo-img')
      .count(),
  );
  await go("tasks");
  assert.ok(
    await page
      .locator('.task-person[data-id="demo-finance"] .profile-photo-img')
      .count(),
  );
  await page.reload();
  await page
    .locator('.task-person[data-id="demo-finance"] .profile-photo-img')
    .first()
    .waitFor();
  await page.locator("#demo-persona").selectOption("demo-finance");
  await go("organization");
  await page.getByRole("button", { name: /^Çalışanlar/ }).click();
  await page.locator('.od-person[data-id="demo-franchise"]').first().click();
  assert.equal(
    await page.locator('#employee-card [data-a="profilePhotoOpen"]').count(),
    0,
    "Çalışan başka kişinin fotoğrafını değiştirememeli",
  );
  await page.locator(".ep-close").click();
  await page.locator('.od-person[data-id="demo-finance"]').first().click();
  await openPhoto();
  await page
    .getByRole("button", { name: "Fotoğrafı kaldır", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Kaldırmaktan vazgeç", exact: true })
    .click();
  assert.equal(
    await page.locator("#profile-photo-preview img").getAttribute("src"),
    portrait,
  );
  await page
    .getByRole("button", { name: "Fotoğrafı kaldır", exact: true })
    .click();
  await page.locator('[data-a="profilePhotoSave"]').click();
  await page.locator(".pp-modal").waitFor({ state: "detached" });
  assert.equal(await page.locator(".ep-portrait img").count(), 0);
  console.log(
    "PASS demo photo: file validation, re-encoding, crop, save, all surfaces, reload, self permissions, remove/cancel",
  );

  const live = await browser.newContext({
    viewport: { width: 1280, height: 900 },
  });
  const token = `eyJhbGciOiJub25lIn0.${Buffer.from(JSON.stringify({ sub: actors.worker, exp: Math.floor(Date.now() / 1000) + 3600 })).toString("base64url")}.test`;
  await live.addInitScript(
    (token) =>
      localStorage.setItem(
        "ototr-dealer-supabase-session-v1",
        JSON.stringify({
          access_token: token,
          refresh_token: "worker",
          email: "worker@example.invalid",
          expires_at: Date.now() + 3600000,
        }),
      ),
    token,
  );
  const lp = await live.newPage();
  lp.on("pageerror", (e) => errors.push(e.message));
  await lp.goto(base + "#home");
  await ensureCommandMenu(lp);
  await lp
    .getByRole("button", { name: "Komutla görev oluştur", exact: true })
    .click();
  const liveTitle = "Canlı kapsam komut denemesi " + Date.now();
  await lp
    .locator("#command-text")
    .fill(
      "2030-12-18\n" + liveTitle + "\nSorumlu: Çalışan, öncelik yüksek olsun.",
    );
  await lp
    .getByRole("button", { name: "Talimatı analiz et", exact: true })
    .click();
  await lp.locator(".tc-table").waitFor();
  if (await lp.locator("#tc-common-project").count())
    await lp
      .locator("#tc-common-project")
      .selectOption({ label: "Genel Görevler" });
  await lp.locator('[data-a="commandConfirm"]').click();
  await lp
    .getByRole("heading", { name: "1 görev kaydedildi", exact: true })
    .waitFor();
  await lp.getByRole("button", { name: "Tamam", exact: true }).click();
  await lp.reload();
  await lp.locator('.sitem[data-r="tasks"]').click();
  await lp.getByText(liveTitle, { exact: true }).first().waitFor();
  await lp.locator(`.task-person[data-id="${actors.worker}"]`).first().click();
  await openPhoto(lp);
  await lp.locator("#profile-photo-file").setInputFiles({
    name: "employee.png",
    mimeType: "image/png",
    buffer: png,
  });
  await lp.locator("#pp-zoom").waitFor();
  const liveImage = await lp
    .locator("#profile-photo-preview img")
    .getAttribute("src");
  await lp.locator('[data-a="profilePhotoSave"]').click();
  await lp.locator(".pp-modal").waitFor({ state: "detached" });
  assert.equal(
    await lp.locator(".ep-portrait img").getAttribute("src"),
    liveImage,
  );
  await lp.locator(".ep-close").click();
  await lp.reload();
  await lp
    .locator(`.task-person[data-id="${actors.worker}"] .profile-photo-img`)
    .first()
    .waitFor();
  // Exercise an AI follow-up without sending fixture data to an external model.
  let analyzed = 0,
    followup = "";
  const aiTitle = "Soru yanıt akışı " + Date.now();
  await lp.route("**/functions/v1/task-command-plan", async (route) => {
    analyzed++;
    followup = route.request().postDataJSON().command;
    await route.fulfill({
      json: {
        tasks: [
          {
            title: aiTitle,
            assignee: actors.worker,
            project: "p1",
            due: "2031-01-02",
            priority: "high",
            yearUnspecified: false,
          },
        ],
        questions:
          analyzed === 1 ? ["Rapor hangi şube için hazırlanacak?"] : [],
        warnings: [],
        yearMissing: false,
        noDeadline: false,
      },
    });
  });
  await lp.locator('.sitem[data-r="home"]').click();
  await ensureCommandMenu(lp);
  await lp
    .getByRole("button", { name: "Komutla görev oluştur", exact: true })
    .click();
  await lp.locator("#command-text").fill("Şube raporunu hazırla");
  await lp.locator('[data-a="commandAnalyze"]').click();
  await lp
    .getByText("Rapor hangi şube için hazırlanacak?", { exact: true })
    .waitFor();
  await lp.locator("#command-followup").fill("Bursa şubesi");
  await lp.locator("#tc-common-priority").selectOption("high");
  assert.equal(
    await lp.locator("#command-followup").inputValue(),
    "Bursa şubesi",
  );
  await lp
    .getByRole("button", { name: "Yanıtla ve yeniden analiz et", exact: true })
    .click();
  await lp.locator(".tc-table").waitFor();
  assert.ok(followup.includes("Ek açıklama: Bursa şubesi"));
  // The server commits, but the browser loses the HTTP response. Reconciliation
  // must recognize the stable IDs and show success without creating a duplicate.
  await lp.route("**/api/workspace", async (route) => {
    if (
      route.request().method() === "PUT" &&
      route.request().postData().includes(aiTitle)
    ) {
      await route.fetch();
      await route.abort("connectionreset");
    } else await route.continue();
  });
  await lp.locator('[data-a="commandConfirm"]').click();
  await lp
    .getByRole("heading", { name: "1 görev kaydedildi", exact: true })
    .waitFor();
  await lp.unroute("**/api/workspace");
  const result = await (
    await lp.request.get(origin + "/api/workspace", {
      headers: { Authorization: `Bearer ${token}` },
    })
  ).json();
  assert.equal(result.data.tasks.filter((t) => t.title === aiTitle).length, 1);
  // A colleague's workspace save carries that colleague's UI identity. Refresh
  // must keep the authenticated employee and their self-service photo rights.
  const managerData = structuredClone(result.data);
  managerData.me = actors.admin;
  managerData.members.find((m) => m.id === actors.admin).role = 'Owner';
  managerData._task2 = { ...(managerData._task2 || {}), prefs: { ...(managerData._task2?.prefs || {}), name: 'Yönetici' } };
  const changed = await lp.request.put(origin + '/api/workspace', { headers: { Authorization: 'Bearer admin', 'X-Kokpit-Request': '1' }, data: { data: managerData, version: result.version } });
  assert.equal(changed.status(), 200);
  await lp.getByRole('button', { name: 'Tamam', exact: true }).click();
  const refreshed = lp.waitForResponse((r) => r.url().endsWith('/api/workspace') && r.request().method() === 'GET' && r.status() === 200);
  await lp.evaluate(() => window.dispatchEvent(new Event('focus'))); await refreshed;
  await lp.locator('.sitem[data-r="tasks"]').click();
  await lp.locator(`.task-person[data-id="${actors.worker}"]`).first().click();
  await lp.locator('#employee-card [data-a="profilePhotoOpen"]').waitFor();
  await live.close();
  console.log(
    "PASS authenticated ERP fixture: command fallback, follow-up questions, server persistence, lost response reconciliation, self photo save, reload",
  );
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    locale: "tr-TR",
  });
  const mp = await mobile.newPage();
  mp.on("pageerror", (e) => errors.push(e.message));
  await mp.goto(base + "?demo=task#home");
  await ensureCommandMenu(mp);
  await mp
    .getByRole("button", { name: "Komutla görev oluştur", exact: true })
    .click();
  await mp.locator("#command-text").fill(command);
  await mp.locator('[data-a="commandAnalyze"]').click();
  await mp.locator(".tc-table").waitFor();
  const mf = await mp.locator(".tc-modal .modal-f").boundingBox();
  assert.ok(
    mf.y >= 0 && mf.y + mf.height <= 844,
    "Mobilde görev onay düğmesi ekranda kalmalı",
  );
  assert.ok(
    await mp
      .locator(".tc-body")
      .evaluate((e) => e.scrollHeight > e.clientHeight),
    "Görev önizlemesi kendi içinde kaydırılmalı",
  );
  await mp.screenshot({ path: "/workspace/work/task-command-mobile.png" });
  await mp.locator('.tc-modal [data-a="closeModal"]').first().click();
  await mp.goto(base + "?demo=task#organization");
  await mp.getByRole("button", { name: /^Çalışanlar/ }).click();
  await mp.locator('.od-person[data-id="demo-finance"]').first().click();
  await openPhoto(mp);
  await mp
    .locator("#profile-photo-file")
    .setInputFiles({ name: "mobile.png", mimeType: "image/png", buffer: png });
  await mp.locator("#pp-zoom").waitFor();
  const pf = await mp.locator(".pp-modal .modal-f").boundingBox();
  assert.ok(
    pf.y >= 0 && pf.y + pf.height <= 844,
    "Mobilde fotoğraf kaydet düğmesi ekranda kalmalı",
  );
  await mobile.close();
  console.log(
    "PASS mobile: home button, questions, internal preview scrolling, photo crop and visible confirmation controls",
  );
  assert.deepEqual(errors, []);
  console.log("PASS zero browser runtime errors");
} finally {
  await ctx.close();
  await browser.close();
}
