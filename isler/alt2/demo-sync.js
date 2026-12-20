// isler/gr8r/src/features/workspace-merge.mjs
var same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
var object = (x) => x && typeof x === "object" && !Array.isArray(x);
var WorkspaceConflict = class extends Error {
  constructor(path) {
    super(
      "Ayn\u0131 alan ba\u015Fka bir kullan\u0131c\u0131 taraf\u0131ndan de\u011Fi\u015Ftirildi. Son kayd\u0131 yenileyip de\u011Fi\u015Fikli\u011Fi tekrar uygulay\u0131n."
    );
    this.name = "WorkspaceConflict";
    this.path = path;
  }
};
function mergeWorkspaceEdits(base, local, remote, path = "") {
  if (same(local, base)) return globalThis.structuredClone(remote);
  if (same(remote, base) || same(local, remote))
    return globalThis.structuredClone(local);
  if (/\.(updated|last)$/.test(path) && typeof local === "number" && typeof remote === "number")
    return Math.max(local, remote);
  if (Array.isArray(local) && Array.isArray(remote) && Array.isArray(base)) {
    const all = [...base, ...local, ...remote];
    if (all.every((x) => object(x) && typeof x.id === "string")) {
      const before = new Map(base.map((x) => [x.id, x])), mine = new Map(local.map((x) => [x.id, x])), theirs = new Map(remote.map((x) => [x.id, x]));
      const ids = [
        .../* @__PURE__ */ new Set([...remote.map((x) => x.id), ...local.map((x) => x.id)])
      ];
      return ids.map(
        (id) => mergeWorkspaceEdits(
          before.get(id),
          mine.get(id),
          theirs.get(id),
          `${path}[${id}]`
        )
      ).filter((x) => x !== void 0);
    }
    if (all.every((x) => typeof x === "string")) {
      const old = new Set(base), mine = new Set(local), theirs = new Set(remote);
      return [.../* @__PURE__ */ new Set([...remote, ...local])].filter(
        (x) => !old.has(x) || mine.has(x) && theirs.has(x)
      );
    }
    throw new WorkspaceConflict(path);
  }
  if (object(local) && object(remote) && (object(base) || base === void 0)) {
    const result = {};
    for (const key of /* @__PURE__ */ new Set([
      ...Object.keys(base || {}),
      ...Object.keys(local),
      ...Object.keys(remote)
    ])) {
      const value = mergeWorkspaceEdits(
        base?.[key],
        local[key],
        remote[key],
        path ? `${path}.${key}` : key
      );
      if (value !== void 0) result[key] = value;
    }
    return result;
  }
  throw new WorkspaceConflict(path);
}

// isler/alt2/demo-sync-config.js
var demoSyncConfig = Object.freeze({ url: "https://bsjkohwbtrfwrqcyhsfz.supabase.co", publishableKey: "sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE" });

// isler/alt2/demo-sync-core.mjs
var encoder = new TextEncoder();
var decoder = new TextDecoder();
var base64url = (bytes) => {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 16384) binary += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
var fromBase64 = (value) => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
var hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
var digest = async (value) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
var validCode = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
var createCode = () => base64url(crypto.getRandomValues(new Uint8Array(32)));
async function roomKeys(code) {
  if (!validCode(code)) throw Error("Ge\xE7erli e\u015Fle\u015Ftirme kodunu veya ba\u011Flant\u0131s\u0131n\u0131 girin.");
  const [room, access, material] = await Promise.all([digest("ototr-alt2-room-v1:" + code), digest("ototr-alt2-access-v1:" + code), digest("ototr-alt2-encryption-v1:" + code)]);
  return { room: hex(room), access: hex(access), key: await crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt", "decrypt"]) };
}
async function seal(keys, state) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const bytes = encoder.encode(JSON.stringify(state));
  if (bytes.length > 1e6) throw Error("Demo alan\u0131 saklama boyutunu a\u015Ft\u0131.");
  const encrypted = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: encoder.encode(keys.room) }, keys.key, bytes);
  return `${base64url(iv)}.${base64url(new Uint8Array(encrypted))}`;
}
async function unseal(keys, ciphertext) {
  const [iv, encrypted] = String(ciphertext).split(".");
  if (!iv || !encrypted) throw Error("Ortak demo verisi do\u011Frulanamad\u0131.");
  const clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv: fromBase64(iv), additionalData: encoder.encode(keys.room) }, keys.key, fromBase64(encrypted));
  const state = JSON.parse(decoder.decode(clear));
  if (state?.schema !== 1 || !Array.isArray(state.data?.tasks) || !Array.isArray(state.data?.members) || !Array.isArray(state.data?.projects) || !state.handoffs || typeof state.handoffs !== "object") throw Error("Ortak demo veri bi\xE7imi uyumsuz.");
  return state;
}
async function rpc(action2, keys, values = {}) {
  const response = await fetch(`${demoSyncConfig.url}/rest/v1/rpc/alt2_demo_room_${action2}`, { method: "POST", headers: { apikey: demoSyncConfig.publishableKey, "Content-Type": "application/json" }, body: JSON.stringify({ p_room: keys.room, p_access: keys.access, ...values }), signal: AbortSignal.timeout(12e3), cache: "no-store" });
  if (!response.ok) throw Error(`Ortak demo ba\u011Flant\u0131s\u0131 do\u011Frulanamad\u0131 (${response.status}).`);
  return response.json();
}
var localFields = ["me", "sessions", "recentSearches", "notifPrefs", "tfa", "invoices"];
function sharedState(packet, handoffs = {}) {
  const data = structuredClone(packet.data);
  for (const key of localFields) delete data[key];
  return { schema: 1, data, handoffs: structuredClone(handoffs) };
}
function localPacket(packet, shared) {
  const data = structuredClone(shared.data);
  for (const key of localFields) if (Object.hasOwn(packet.data, key)) data[key] = structuredClone(packet.data[key]);
  if (!data.members.some((p) => p.id === data.me && p.status === "active")) data.me = data.members.find((p) => p.status === "active" && p.role === "Owner")?.id || data.members.find((p) => p.status === "active")?.id;
  return { ...packet, data, prefs: { ...packet.prefs, name: data.members.find((p) => p.id === data.me)?.name || packet.prefs?.name } };
}
var same2 = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function rejectRecordConflict(base, local, remote, label) {
  for (const id of /* @__PURE__ */ new Set([...Object.keys(base), ...Object.keys(local), ...Object.keys(remote)])) if (!same2(local[id], base[id]) && !same2(remote[id], base[id]) && !same2(local[id], remote[id])) throw Error(`${label} ayn\u0131 anda de\u011Fi\u015Ftirildi. \u0130ki s\xFCr\xFCm de korunuyor.`);
}
var index = (rows) => Object.fromEntries(rows.map((t) => [t.id, t]));
function uniqueNewTaskKeys(base, local, remote, merged) {
  const old = index(base.data.tasks), theirs = index(remote.data.tasks), mine = index(local.data.tasks);
  const used = new Set(remote.data.tasks.map((t) => t.key).filter(Boolean));
  const allKeys = new Set(merged.data.tasks.map((t) => t.key).filter(Boolean));
  for (const task of merged.data.tasks) {
    if (!mine[task.id] || theirs[task.id]?.key === task.key || old[task.id]?.key === task.key || !task.key) continue;
    if (!used.has(task.key)) {
      used.add(task.key);
      continue;
    }
    const match = task.key.match(/^(.*-)(\d+)$/);
    if (!match) throw Error("G\xF6rev numaras\u0131 \xE7ak\u0131\u015Ft\u0131. \u0130ki s\xFCr\xFCm de korunuyor.");
    const prefix = match[1];
    let number = Math.max(Number(match[2]), ...Array.from(allKeys).filter((k) => k.startsWith(prefix)).map((k) => Number(k.slice(prefix.length))).filter(Number.isSafeInteger));
    do {
      number++;
      task.key = prefix + number;
    } while (allKeys.has(task.key));
    allKeys.add(task.key);
    used.add(task.key);
  }
  return merged;
}
function mergeShared(base, local, remote) {
  rejectRecordConflict(index(base.data.tasks), index(local.data.tasks), index(remote.data.tasks), "Ayn\u0131 g\xF6rev");
  rejectRecordConflict(base.handoffs, local.handoffs, remote.handoffs, "Ayn\u0131 koordinasyon takibi");
  return uniqueNewTaskKeys(base, local, remote, mergeWorkspaceEdits(base, local, remote));
}

// isler/alt2/demo-sync.src.js
var dataKey = "ototr.alt2.feffb11.ototr.isler.public-task-demo.v1";
var handoffKey = "ototr.alt2.feffb11.coordination-handoffs.v1";
var sessionKey = "ototr.alt2.feffb11.shared-demo.v1";
var backupKey = "ototr.alt2.feffb11.local-demo-backup.v1";
var conflictKey = "ototr.alt2.feffb11.sync-conflict.v1";
var pendingKey = "ototr.alt2.feffb11.pending-pair";
var busy = false;
var status = "local";
var message = "Bu cihazdaki yerel demo.";
var lastSync = null;
var dialog;
var conflict = null;
var derivedCode;
var derivedKeys;
var unavailableCode;
var app = document.querySelector("#app");
var parse = (key, fallback = null) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
var write = (key, value) => localStorage.setItem(key, JSON.stringify(value));
var meta = () => parse(sessionKey);
function current() {
  const packet = parse(dataKey);
  return packet?.data ? { packet, shared: sharedState(packet, parse(handoffKey, {})) } : null;
}
function node(tag, className, text) {
  const e = document.createElement(tag);
  if (className) e.className = className;
  if (text !== void 0) e.textContent = text;
  return e;
}
function setStatus(next, detail) {
  status = next;
  message = detail;
  renderControls();
  renderDialogStatus();
}
async function keysFor(code) {
  if (derivedCode !== code) {
    derivedKeys = await roomKeys(code);
    derivedCode = code;
  }
  return derivedKeys;
}
function editing() {
  return !!document.querySelector(".modal,.mo-drawer,.drawer") || !!document.activeElement?.matches("input:not([readonly]),textarea,[contenteditable=true],select");
}
function rememberLocal() {
  const state = current();
  if (state) write(backupKey, { packet: state.packet, handoffs: state.shared.handoffs, at: Date.now() });
}
function install(shared) {
  const state = current();
  if (!state) throw Error("Demo hen\xFCz haz\u0131rlanmad\u0131.");
  const oldData = localStorage.getItem(dataKey), oldHandoff = localStorage.getItem(handoffKey);
  const packet = localPacket(state.packet, shared), newData = JSON.stringify(packet), newHandoff = JSON.stringify(shared.handoffs);
  try {
    localStorage.setItem(dataKey, newData);
    localStorage.setItem(handoffKey, newHandoff);
  } catch (e) {
    if (oldData !== null) localStorage.setItem(dataKey, oldData);
    if (oldHandoff === null) localStorage.removeItem(handoffKey);
    else localStorage.setItem(handoffKey, oldHandoff);
    throw e;
  }
  window.dispatchEvent(new StorageEvent("storage", { key: dataKey, oldValue: oldData, newValue: newData, storageArea: localStorage, url: location.href }));
}
function saveMeta(code, version, base, expiresAt) {
  write(sessionKey, { code, version, base, expiresAt });
  lastSync = Date.now();
}
async function startRoom() {
  if (meta()) throw Error("Yeni bir demo alan\u0131 olu\u015Fturmadan mevcut ba\u011Flant\u0131y\u0131 kesin.");
  if (editing() && !dialog?.open) throw Error("\xD6nce a\xE7\u0131k g\xF6rev formunu tamamlay\u0131n.");
  const original = current();
  if (!original) throw Error("Demo haz\u0131rlan\u0131yor.");
  const code = createCode(), keys = await keysFor(code);
  const result = await rpc("create", keys, { p_ciphertext: await seal(keys, original.shared) });
  const remote = await unseal(keys, result.ciphertext);
  rememberLocal();
  saveMeta(code, result.version, remote, result.expires_at);
  setStatus("ready", "Ortak demo alan\u0131 olu\u015Fturuldu. Ba\u011Flant\u0131y\u0131 di\u011Fer cihazda a\xE7\u0131n.");
  renderDialog();
}
function codeFrom(value) {
  const v = String(value).trim();
  if (validCode(v)) return v;
  try {
    const url = new URL(v);
    const match = url.hash.match(/^#pair=([A-Za-z0-9_-]{43})$/);
    if (match) return match[1];
  } catch {
  }
  throw Error("Ge\xE7erli e\u015Fle\u015Ftirme kodunu veya ba\u011Flant\u0131s\u0131n\u0131 girin.");
}
async function joinRoom(value) {
  if (meta()) throw Error("\xD6nce mevcut demo ba\u011Flant\u0131s\u0131n\u0131 kesin.");
  const code = codeFrom(value), keys = await keysFor(code), result = await rpc("read", keys, { p_known_version: -1 });
  if (!result.found) throw Error("Demo alan\u0131 bulunamad\u0131 veya ba\u011Flant\u0131 s\xFCresi doldu.");
  const remote = await unseal(keys, result.ciphertext);
  rememberLocal();
  saveMeta(code, result.version, remote, result.expires_at);
  try {
    install(remote);
  } catch (e) {
    localStorage.removeItem(sessionKey);
    throw e;
  }
  sessionStorage.removeItem(pendingKey);
  setStatus("ready", "Ortak demo alan\u0131na ba\u011Fland\u0131n\u0131z.");
  renderDialog();
}
async function synchronize() {
  const room = meta();
  if (!room || conflict) return;
  if (!navigator.onLine) {
    setStatus("offline", "\xC7evrimd\u0131\u015F\u0131: g\xF6revler bu cihazda korunuyor.");
    return;
  }
  const state = current();
  if (!state) return;
  const keys = await keysFor(room.code);
  const result = await rpc("read", keys, { p_known_version: room.version });
  if (!result.found) {
    unavailableCode = room.code;
    setStatus("error", "Ortak demo alan\u0131 kapat\u0131lm\u0131\u015F veya s\xFCresi dolmu\u015F. Yerel kay\u0131tlar korunuyor.");
    return;
  }
  if (meta()?.code !== room.code) return;
  const latest = current();
  if (!latest) return;
  const remote = result.ciphertext ? await unseal(keys, result.ciphertext) : room.base;
  const local = latest.shared;
  const changed = !same2(local, room.base), remoteChanged = !same2(remote, room.base);
  let next = local;
  if (remoteChanged) {
    if (changed && !same2(local, remote)) {
      try {
        next = mergeShared(room.base, local, remote);
      } catch (e) {
        conflict = { remote, version: result.version, expiresAt: result.expires_at };
        write(conflictKey, { roomCode: room.code, pending: true, local, remote, version: result.version, expiresAt: result.expires_at, at: Date.now() });
        setStatus("conflict", e.message);
        renderDialogStatus();
        return;
      }
    } else next = remote;
    if (!same2(next, local) && editing()) {
      setStatus("waiting", "Yeni g\xF6rev g\xFCncellemesi geldi. A\xE7\u0131k formu veya g\xF6rev detay\u0131n\u0131 kapat\u0131nca e\u015Fitlenecek.");
      return;
    }
  }
  if (!same2(next, remote)) {
    const ciphertext = await seal(keys, next);
    if (!same2(current()?.shared, local)) return;
    const saved = window.__alt2Push ? await window.__alt2Push.write(keys, result.version, ciphertext, remote, next) : await rpc("write", keys, { p_expected_version: result.version, p_ciphertext: ciphertext });
    if (!saved.found) throw Error("Ortak demo alan\u0131 art\u0131k eri\u015Filebilir de\u011Fil.");
    if (saved.conflict) {
      setStatus("waiting", "Ba\u015Fka cihazda g\xFCncelleme yap\u0131ld\u0131. Yeniden kar\u015F\u0131la\u015Ft\u0131r\u0131l\u0131yor.");
      return;
    }
    if (meta()?.code !== room.code) return;
    if (!same2(next, local) && editing()) {
      setStatus("waiting", "Ortak de\u011Fi\u015Fiklik kaydedildi. A\xE7\u0131k g\xF6rev tamamlan\u0131nca bu cihaz g\xFCncellenecek.");
      return;
    }
    saveMeta(room.code, saved.version, next, saved.expires_at);
    const now = current()?.shared;
    if (!same2(next, local)) {
      if (same2(now, local)) install(next);
      else {
        try {
          install(mergeShared(local, now, next));
        } catch (e) {
          conflict = { remote: next, version: saved.version, expiresAt: saved.expires_at };
          write(conflictKey, { roomCode: room.code, pending: true, local: now, remote: next, version: saved.version, expiresAt: saved.expires_at, at: Date.now() });
          setStatus("conflict", e.message);
          return;
        }
      }
    }
  } else {
    if (!same2(current()?.shared, local)) return;
    if (!same2(remote, local)) install(remote);
    if (result.version !== room.version || !same2(remote, room.base)) saveMeta(room.code, result.version, remote, result.expires_at);
    else lastSync = Date.now();
  }
  setStatus("ready", "G\xF6revler ortak demo alan\u0131yla g\xFCncel.");
}
async function tick() {
  if (busy || !meta() || unavailableCode === meta().code) return;
  busy = true;
  try {
    if (navigator.locks) await navigator.locks.request("ototr-alt2-demo-sync", { ifAvailable: true }, (lock) => lock ? synchronize() : void 0);
    else await synchronize();
  } catch (e) {
    setStatus("error", e.message || "E\u015Fitleme ba\u015Far\u0131s\u0131z; yerel g\xF6revler korunuyor.");
  } finally {
    busy = false;
  }
}
function disconnect(restore = false) {
  if (restore) {
    const backup = parse(backupKey);
    if (!backup?.packet) throw Error("\xD6nceki yerel demo bulunamad\u0131.");
    const before = current();
    if (before) write(conflictKey, { local: before.shared, at: Date.now() });
    const old = localStorage.getItem(dataKey), next = JSON.stringify(backup.packet);
    localStorage.setItem(dataKey, next);
    write(handoffKey, backup.handoffs || {});
    window.dispatchEvent(new StorageEvent("storage", { key: dataKey, oldValue: old, newValue: next, storageArea: localStorage, url: location.href }));
  }
  localStorage.removeItem(sessionKey);
  conflict = null;
  derivedCode = null;
  derivedKeys = null;
  unavailableCode = null;
  setStatus("local", "Ortak ba\u011Flant\u0131 kesildi. Bu cihazdaki kay\u0131tlar korunuyor.");
  renderDialog();
}
function shareLink(code) {
  const url = new URL(location.href), version = url.searchParams.get("v");
  url.search = "?demo=task";
  if (version) url.searchParams.set("v", version);
  url.hash = "pair=" + code;
  return url.href;
}
function renderControls() {
  const candidate = app?.querySelector(".topbar") || app?.querySelector(".mo-workspace > .mo-header");
  if (!candidate) return;
  let control = candidate.querySelector(".alt2-sync-control");
  if (!control) {
    control = node("button", "btn btn-secondary alt2-sync-control");
    control.type = "button";
    control.addEventListener("click", openDialog);
    const connection = candidate.querySelector(".op-connection:not(.problem)");
    if (connection) {
      connection.classList.add("alt2-sync-native");
      connection.append(control);
    } else candidate.append(control);
  }
  const labels = { local: "Cihaz ba\u011Fla", ready: "Ortak demo \u2713", offline: "\xC7evrimd\u0131\u015F\u0131", waiting: "E\u015Fitleme bekliyor", error: "Ba\u011Flant\u0131 sorunu", conflict: "Kay\u0131t \xE7ak\u0131\u015Fmas\u0131" };
  const label = labels[status] || labels.local;
  if (control.textContent !== label) control.textContent = label;
  control.dataset.status = status;
  control.title = message;
  control.setAttribute("aria-label", "Cihaz senkronizasyonu: " + label);
}
function renderDialogStatus() {
  if (!dialog?.open) return;
  const line = dialog.querySelector(".alt2-sync-message");
  if (line) {
    line.textContent = message + (lastSync ? " \xB7 Son kontrol " + new Date(lastSync).toLocaleTimeString("tr-TR") : "");
    line.dataset.status = status;
  }
  const resolve = dialog.querySelector("[data-sync-resolve]");
  if (resolve) resolve.hidden = !conflict;
  const exportButton = dialog.querySelector("[data-sync-export]");
  if (exportButton) exportButton.hidden = !conflict;
}
function action(label, operation, primary = false) {
  const button = node("button", `btn ${primary ? "btn-primary" : "btn-secondary"}`, label);
  button.type = "button";
  button.addEventListener("click", async () => {
    button.disabled = true;
    const until = Date.now() + 12e3;
    while (busy && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 100));
    if (busy) {
      setStatus("waiting", "E\u015Fitleme s\xFCr\xFCyor. Tekrar deneyin.");
      button.disabled = false;
      return;
    }
    busy = true;
    try {
      await operation();
    } catch (e) {
      setStatus("error", e.message);
    } finally {
      busy = false;
      button.disabled = false;
    }
  });
  return button;
}
function renderDialog() {
  if (!dialog) return;
  const room = meta(), header = node("div", "alt2-sync-head");
  const close = node("button", "btn btn-secondary", "Kapat");
  close.type = "button";
  close.addEventListener("click", () => dialog.close());
  header.append(node("h2", "", "Ortak demo ve cihaz e\u015Fle\u015Ftirme"), close);
  const detail = node("p", "alt2-sync-note", "Bu alan yaln\u0131z \xF6rnek TASK2 verileri i\xE7indir. Ba\u011Flant\u0131s\u0131 olan cihazlar ayn\u0131 demo alan\u0131n\u0131 kullan\u0131r. Ger\xE7ek m\xFC\u015Fteri bilgisi girmeyin.");
  const line = node("p", "alt2-sync-message");
  line.setAttribute("role", "status");
  const body = node("div", "alt2-sync-body");
  if (room) {
    const label = node("label", "", "Di\u011Fer cihazda a\xE7\u0131lacak e\u015Fle\u015Ftirme ba\u011Flant\u0131s\u0131");
    const input = node("input", "input");
    input.type = "text";
    input.readOnly = true;
    input.value = shareLink(room.code);
    input.dataset.syncShare = "";
    input.addEventListener("focus", () => input.select());
    label.append(input);
    body.append(label, action("Ba\u011Flant\u0131y\u0131 kopyala", async () => {
      try {
        await navigator.clipboard.writeText(input.value);
        setStatus("ready", "Ba\u011Flant\u0131 kopyaland\u0131. Di\u011Fer cihazda a\xE7\u0131n.");
      } catch {
        input.focus();
        input.select();
        setStatus("ready", "Ba\u011Flant\u0131 se\xE7ildi. Cihaz\u0131n\u0131z\u0131n kopyalama se\xE7ene\u011Fini kullan\u0131n.");
      }
    }, true), node("p", "alt2-sync-note", "Ba\u011Flant\u0131y\u0131 yaln\u0131z demo testine kat\u0131lacak ki\u015Fiye g\xF6nderin. Kan\u0131t dosyalar\u0131 \u015Fifreli e\u015Fitlenir. Cihaz ayarlar\u0131 yerel kal\u0131r. Son yaz\u0131mdan 30 g\xFCn sonra oda s\xFCresi dolar."));
    const controls = node("div", "alt2-sync-actions");
    const resolve = action("Sunucu s\xFCr\xFCm\xFCn\xFC y\xFCkle", async () => {
      if (!conflict) return;
      if (!confirm("\xC7ak\u0131\u015Fan yerel s\xFCr\xFCm ayr\u0131 yedek olarak saklanacak. Ortak s\xFCr\xFCm\xFC y\xFCklemek istiyor musunuz?")) return;
      const keys = await keysFor(room.code);
      const latest = await rpc("read", keys, { p_known_version: -1 });
      if (!latest.found) throw Error("Ortak demo alan\u0131 bulunamad\u0131.");
      const remote = await unseal(keys, latest.ciphertext);
      const backup = parse(conflictKey, {});
      write(conflictKey, { ...backup, pending: false, local: current()?.shared || backup.local });
      install(remote);
      saveMeta(room.code, latest.version, remote, latest.expires_at);
      conflict = null;
      setStatus("ready", "Ortak s\xFCr\xFCm y\xFCklendi.");
    });
    resolve.dataset.syncResolve = "";
    resolve.hidden = !conflict;
    const exportButton = action("\xC7ak\u0131\u015Fan yerel kopyay\u0131 indir", () => {
      const backup = parse(conflictKey);
      if (!backup?.local) throw Error("Yerel \xE7ak\u0131\u015Fma kopyas\u0131 bulunamad\u0131.");
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup.local, null, 2)], { type: "application/json" }));
      const link = node("a");
      link.href = url;
      link.download = "ototr-alt2-cakisma-kopyasi.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1e3);
    });
    exportButton.dataset.syncExport = "";
    exportButton.hidden = !conflict;
    controls.append(resolve, exportButton, action("\u015Eimdi e\u015Fitle", async () => {
      unavailableCode = null;
      await synchronize();
    }), action("Ba\u011Flant\u0131y\u0131 kes", async () => {
      await window.__alt2Push?.disable();
      disconnect();
    }), action("\xD6nceki yerel demoya d\xF6n", async () => {
      if (confirm("Bu cihazdaki \xF6nceki yerel demoya d\xF6n\xFCls\xFCn m\xFC? Ortak oda di\u011Fer cihazlarda kal\u0131r.")) {
        await window.__alt2Push?.disable();
        disconnect(true);
      }
    }), action("Ortak oday\u0131 kapat", async () => {
      if (!confirm("Bu ortak demo odas\u0131 t\xFCm e\u015Fle\u015Fen cihazlar i\xE7in kapat\u0131ls\u0131n m\u0131? Bu cihazdaki g\xF6revler korunur.")) return;
      const keys = await keysFor(room.code);
      await rpc("close", keys);
      await window.__alt2Push?.disable();
      disconnect();
    }));
    body.append(controls);
    if (window.__alt2Push) body.append(window.__alt2Push.panel());
  } else {
    body.append(action("Ortak demo ba\u015Flat", startRoom, true));
    const label = node("label", "", "Mevcut demo ba\u011Flant\u0131s\u0131 veya kodu");
    const input = node("input", "input");
    input.type = "text";
    input.autocomplete = "off";
    input.placeholder = "E\u015Fle\u015Ftirme ba\u011Flant\u0131s\u0131n\u0131 yap\u0131\u015Ft\u0131r\u0131n";
    input.dataset.syncPair = "";
    input.value = sessionStorage.getItem(pendingKey) || "";
    label.append(input);
    body.append(label, action("Ba\u011Flan", () => joinRoom(input.value), true), node("p", "alt2-sync-note", "Ba\u015Fka bir cihazdaki ortak alana ba\u011Fland\u0131\u011F\u0131n\u0131zda bu cihaz\u0131n \xF6nceki demosu ayr\u0131 bir yerel yedekte saklan\u0131r."));
  }
  dialog.replaceChildren(header, detail, line, body);
  renderDialogStatus();
}
function openDialog() {
  if (!dialog) {
    dialog = node("dialog", "alt2-sync-dialog");
    dialog.setAttribute("translate", "no");
    document.body.append(dialog);
  }
  renderDialog();
  if (!dialog.open) dialog.showModal();
  renderDialogStatus();
}
if (app) {
  new MutationObserver(renderControls).observe(app, { childList: true, subtree: true });
  setInterval(tick, 1800);
  window.addEventListener("online", tick);
  window.addEventListener("focus", tick);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void tick();
  });
  renderControls();
  if (meta()) {
    const stored = parse(conflictKey);
    if (stored?.pending && stored.roomCode === meta().code) {
      conflict = { remote: stored.remote, version: stored.version, expiresAt: stored.expiresAt };
      setStatus("conflict", "\xC7ak\u0131\u015Fan yerel ve ortak kay\u0131tlar korunuyor.");
    } else {
      status = "waiting";
      void tick();
    }
  }
  if (sessionStorage.getItem(pendingKey)) {
    setTimeout(openDialog, 400);
  }
}
