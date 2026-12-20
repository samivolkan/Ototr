// isler/alt2/demo-sync-config.js
var demoSyncConfig = Object.freeze({ url: "https://bsjkohwbtrfwrqcyhsfz.supabase.co", publishableKey: "sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE" });

// isler/alt2/demo-sync-core.mjs
var encoder = new TextEncoder();
var decoder = new TextDecoder();
var fromBase64 = (value) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
var hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
var digest = async (value) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
var validCode = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
async function roomKeys(code) {
  if (!validCode(code)) throw Error("Ge\xE7erli e\u015Fle\u015Ftirme kodunu veya ba\u011Flant\u0131s\u0131n\u0131 girin.");
  const [room, access, material] = await Promise.all([digest("ototr-alt2-room-v1:" + code), digest("ototr-alt2-access-v1:" + code), digest("ototr-alt2-encryption-v1:" + code)]);
  return { room: hex(room), access: hex(access), key: await crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt", "decrypt"]) };
}
async function unseal(keys, ciphertext) {
  const [iv, encrypted] = String(ciphertext).split(".");
  if (!iv || !encrypted) throw Error("Ortak demo verisi do\u011Frulanamad\u0131.");
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(iv), additionalData: encoder.encode(keys.room) }, keys.key, fromBase64(encrypted));
  const state = JSON.parse(decoder.decode(clear));
  if (state?.schema !== 1 || !Array.isArray(state.data?.tasks) || !Array.isArray(state.data?.members) || !Array.isArray(state.data?.projects) || !state.handoffs || typeof state.handoffs !== "object") throw Error("Ortak demo veri bi\xE7imi uyumsuz.");
  return state;
}
async function rpc(action, keys, values = {}) {
  const response = await fetch(`${demoSyncConfig.url}/rest/v1/rpc/alt2_demo_room_${action}`, { method: "POST", headers: { apikey: demoSyncConfig.publishableKey, "Content-Type": "application/json" }, body: JSON.stringify({ p_room: keys.room, p_access: keys.access, ...values }), signal: AbortSignal.timeout(12e3), cache: "no-store" });
  if (!response.ok) throw Error(`Ortak demo ba\u011Flant\u0131s\u0131 do\u011Frulanamad\u0131 (${response.status}).`);
  return response.json();
}

// isler/gr8r/src/core/task-permissions.mjs
var activeAccount = (a) => !!a && (!a.status || a.status === "active");
var taskManager = (a) => activeAccount(a) && ["Owner", "Admin"].includes(a.role);
var taskWriter = (a) => activeAccount(a) && ["Owner", "Admin", "Member"].includes(a.role);
var directProjectAccess = (p, a) => !!p && activeAccount(a) && (taskManager(a) || !p.private || (p.members || []).includes(a.id));
var taskAudience = (t) => [
  t?.creator,
  t?.assignee,
  t?.reviewerId,
  ...t?.helpers || [],
  ...t?.participants || [],
  ...t?.observers || []
].filter(Boolean);
var mayReadTask = (t, p, a) => !!t && !!p && activeAccount(a) && (directProjectAccess(p, a) || taskAudience(t).includes(a.id));

// isler/gr8r/src/features/operations-context.mjs
var OPERATING_ROLES = Object.freeze({
  employee: { label: "\xC7al\u0131\u015Fan", title: "Bug\xFCnk\xFC i\u015Flerim", description: "Yapaca\u011F\u0131n\u0131z i\u015Fler, bekledi\u011Finiz sonu\xE7lar ve s\u0131radaki i\u015Flem.", scope: "mine" },
  branch: { label: "\u015Eube m\xFCd\xFCr\xFC", title: "\u015Eubemin i\u015Fleri", description: "\u015Eubenizin atamalar\u0131, teslimleri ve bekleyen onaylar\u0131.", scope: "unit" },
  department: { label: "Departman y\xF6neticisi", title: "Birim i\u015Flerim ve onaylar", description: "Biriminizin i\u015F y\xFCk\xFC, teslimleri ve karar bekleyen i\u015Fleri.", scope: "unit" },
  coordinator: { label: "Koordinat\xF6r", title: "Koordinasyon masas\u0131", description: "Yetki kapsam\u0131n\u0131zdaki gelen i\u015Fler, atama engelleri ve gecikmeler.", scope: "unit" },
  executive: { label: "Genel y\xF6netim", title: "Operasyon ve karar \xF6zeti", description: "Yetkili oldu\u011Funuz i\u015Fler, geciken teslimler ve karar bekleyen konular.", scope: "authorized" },
  administrator: { label: "Sistem y\xF6neticisi", title: "E\u015Fleme ve ba\u011Flant\u0131 sa\u011Fl\u0131\u011F\u0131", description: "Kullan\u0131c\u0131, birim ve ba\u011Flant\u0131 haz\u0131rl\u0131\u011F\u0131n\u0131 kontrol edin.", scope: "authorized" }
});
var demoRoles = {
  "demo-yonetici": { role: "executive", profiles: ["executive", "administrator"], units: ["hq"] },
  "demo-coord": { role: "executive", profiles: ["executive"], units: ["hq"] },
  "demo-volkan": { role: "coordinator", profiles: ["coordinator"], units: ["hq"] },
  ...Object.fromEntries(["franchise", "finance", "hr", "reviews", "sales", "marketing"].map((unit) => ["demo-" + unit, { role: "department", profiles: ["department"], units: [unit] }])),
  ...Object.fromEntries([["worker", "branch"], ["nilufer", "nilufer"], ["osmangazi", "osmangazi"], ["gebze", "gebze"]].map(([id, unit]) => ["demo-" + id, { role: "branch", profiles: ["branch"], units: [unit] }]))
};
function operatingContext(data, actor, selected) {
  const member2 = data.members?.find((p) => p.id === actor);
  if (!member2 || member2.status !== "active") return { actor, role: "employee", profiles: [], units: [], scope: "mine", unavailable: true, source: "unavailable" };
  const sample = data.demoSnapshot?.date === "\xD6rnek veri";
  const record = sample ? data.demoOperatingRoles?.[actor] || demoRoles[actor] || { role: "employee", profiles: ["employee"], units: [] } : data.operatingDirectory?.find((row) => row.id === actor) || (["Owner", "Admin"].includes(member2.role) ? { role: "administrator", profiles: ["administrator", "executive"], units: [] } : null);
  const valid = record && OPERATING_ROLES[record.role], profiles = valid ? (record.profiles || [record.role]).filter((r) => OPERATING_ROLES[r]) : ["employee"];
  const role = profiles.includes(selected) ? selected : valid ? record.role : "employee";
  return { actor, role, profiles, units: Array.isArray(record?.units) ? record.units : [], scope: OPERATING_ROLES[role].scope, source: sample ? "demo" : valid ? "server" : "unmapped", readOnly: member2.role === "Guest", unavailable: false };
}
var STAGE_LABELS = Object.freeze({ evaluation: "De\u011Ferlendirme", assigned: "Kabul bekliyor", working: "\xC7al\u0131\u015F\u0131l\u0131yor", review: "Onay bekliyor", correction: "D\xFCzeltme istendi", closed: "Kapand\u0131", unknown: "Durum do\u011Frulanamad\u0131" });
function taskUnit(data, task) {
  return task.targetUnitId || data.projects?.find((p) => p.id === task.project)?.team || data.members?.find((p) => p.id === task.assignee)?.team || "";
}

// isler/gr8r/src/features/task-lifecycle.mjs
var DEMO_POLICY = Object.freeze({
  id: "demo-v1",
  label: "\xD6rnek takvim politikas\u0131 v1",
  timeZone: "Europe/Istanbul",
  clock: "calendar",
  demoOnly: true,
  hours: { accept: 24, work: 48, review: 24, correction: 24 },
  minimumEvidence: 1,
  directCloseKinds: ["operation"],
  coordinatorId: "demo-volkan"
});
var member = (data, id) => data.members.find((p) => p.id === id);
var active = (p) => p?.status === "active" && taskWriter(p);
function managesTask(data, task, actor) {
  const person = member(data, actor), project = data.projects.find((p) => p.id === task.project);
  if (!active(person) || !mayReadTask(task, project, person) || project.archived) return false;
  const context = operatingContext(data, actor);
  return ["Owner", "Admin"].includes(person.role) || ["branch", "department", "coordinator"].includes(context.role) && context.units.includes(taskUnit(data, task));
}

// isler/alt2/file-sync.src.js
var sessionKey = "ototr.alt2.feffb11.shared-demo.v1";
var encoder2 = new TextEncoder();
var chunkSize = 256 * 1024;
var hex2 = (bytes) => Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
var digest2 = async (bytes) => hex2(await crypto.subtle.digest("SHA-256", bytes));
var encode = (bytes) => {
  let b = "";
  for (let i = 0; i < bytes.length; i += 16384) b += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(b).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
var decode = (value) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
var roomCode = () => {
  try {
    return JSON.parse(localStorage.getItem(sessionKey))?.code;
  } catch {
    return null;
  }
};
var vault = () => window.__alt2FileVault;
var running = false;
var cachedCode;
var cachedKeys;
var uploaded = /* @__PURE__ */ new Set();
async function keysFor(code) {
  if (cachedCode !== code) {
    cachedKeys = await roomKeys(code);
    cachedCode = code;
    uploaded.clear();
  }
  return cachedKeys;
}
async function fileId(keys, attachment) {
  return digest2(encoder2.encode(keys.room + ":" + attachment.id + ":" + attachment.sha256));
}
var aad = (keys, id, part) => encoder2.encode(keys.room + ":file:" + id + ":" + part);
async function sealPart(keys, id, part, bytes) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const result = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(keys, id, part) }, keys.key, bytes);
  return encode(iv) + "." + encode(new Uint8Array(result));
}
async function openPart(keys, id, part, ciphertext) {
  const [iv, cipher] = ciphertext.split(".");
  return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(iv), additionalData: aad(keys, id, part) }, keys.key, decode(cipher)));
}
var exchange = (keys, id, part = -1, total = 0, ciphertext = null) => rpc("file", keys, { p_file: id, p_part: part, p_total: total, p_ciphertext: ciphertext });
function permitted(data, taskId, attachmentId, actor) {
  const t = data.tasks.find((x) => x.id === taskId);
  return !!t && t.attachments?.some((a) => a.id === attachmentId) && mayReadTask(t, data.projects.find((p) => p.id === t.project), data.members.find((p) => p.id === actor)) && (t.assignee === actor || t.reviewerId === actor || managesTask(data, t, actor));
}
async function verifyRemote(keys, taskId, attachment, actor) {
  const result = await rpc("read", keys, { p_known_version: -1 });
  if (!result.found) throw Error("Ortak demo alan\u0131 bulunamad\u0131.");
  const state = await unseal(keys, result.ciphertext);
  if (!permitted(state.data, taskId, attachment.id, actor)) throw Error("G\xFCncel g\xF6revde dosya eri\u015Fim yetkisi yok.");
  const remote = state.data.tasks.find((t) => t.id === taskId).attachments.find((a) => a.id === attachment.id);
  if (remote.sha256 !== attachment.sha256 || remote.size !== attachment.size) throw Error("Dosya kayd\u0131 de\u011Fi\u015Fti.");
}
function stillAllowed(code, actor, taskId, id) {
  return roomCode() === code && vault()?.actor() === actor && vault()?.allowed(taskId, id);
}
async function uploadPending() {
  const code = roomCode();
  if (running || !code || !navigator.onLine || !vault()) return;
  running = true;
  try {
    const keys = await keysFor(code), actor = vault().actor();
    for (const { taskId, attachment } of vault().list()) {
      const cache = code + ":" + attachment.id;
      if (uploaded.has(cache)) continue;
      if (!stillAllowed(code, actor, taskId, attachment.id)) break;
      const id = await fileId(keys, attachment), status = await exchange(keys, id);
      if (status.complete) {
        uploaded.add(cache);
        continue;
      }
      let bytes;
      try {
        bytes = await vault().read(taskId, attachment.id);
      } catch {
        continue;
      }
      if (!bytes || bytes.length !== attachment.size || await digest2(bytes) !== attachment.sha256) continue;
      const total = Math.ceil(bytes.length / chunkSize);
      for (let part = 0; part < total; part++) {
        if (!stillAllowed(code, actor, taskId, attachment.id)) throw Error("Dosya aktar\u0131m\u0131 i\xE7in oturum de\u011Fi\u015Fti.");
        const result = await exchange(keys, id, part, total, await sealPart(keys, id, part, bytes.slice(part * chunkSize, (part + 1) * chunkSize)));
        if (!result.stored) throw Error("Dosya par\xE7as\u0131 kaydedilemedi.");
      }
      if ((await exchange(keys, id)).complete) uploaded.add(cache);
    }
  } catch (e) {
    console.warn("Alt 2 dosya e\u015Fitleme:", e.message);
  } finally {
    running = false;
  }
}
async function download(taskId, attachment) {
  const code = roomCode();
  if (!code || !navigator.onLine) return false;
  const actor = vault().actor();
  if (!stillAllowed(code, actor, taskId, attachment.id)) throw Error("K\u0131s\u0131tl\u0131 dosya eri\u015Fimi yok.");
  const keys = await keysFor(code), id = await fileId(keys, attachment), status = await exchange(keys, id);
  if (!status.complete) return false;
  await verifyRemote(keys, taskId, attachment, actor);
  const total = Math.ceil(attachment.size / chunkSize);
  if (status.total !== total) throw Error("Dosya par\xE7a say\u0131s\u0131 uyu\u015Fmuyor.");
  const bytes = new Uint8Array(attachment.size);
  for (let part = 0; part < total; part++) {
    if (!stillAllowed(code, actor, taskId, attachment.id)) throw Error("Dosya eri\u015Fimi de\u011Fi\u015Fti.");
    const result = await exchange(keys, id, part);
    if (!result.found) throw Error("Dosya par\xE7as\u0131 bulunamad\u0131.");
    const clear = await openPart(keys, id, part, result.ciphertext);
    if (clear.length !== Math.min(chunkSize, attachment.size - part * chunkSize)) throw Error("Dosya par\xE7a boyutu uyu\u015Fmuyor.");
    bytes.set(clear, part * chunkSize);
  }
  if (await digest2(bytes) !== attachment.sha256) throw Error("Dosya b\xFCt\xFCnl\xFC\u011F\xFC do\u011Frulanamad\u0131.");
  await verifyRemote(keys, taskId, attachment, actor);
  if (!stillAllowed(code, actor, taskId, attachment.id)) throw Error("Dosya eri\u015Fimi de\u011Fi\u015Fti.");
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" })), link = document.createElement("a");
  link.href = url;
  link.download = attachment.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
  return true;
}
window.__alt2SharedFiles = { download, kick: uploadPending, connected: () => !!roomCode() };
setInterval(uploadPending, 2e3);
window.addEventListener("online", uploadPending);
void uploadPending();
