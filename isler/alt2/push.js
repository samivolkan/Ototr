// isler/alt2/demo-sync-config.js
var demoSyncConfig = Object.freeze({ url: "https://bsjkohwbtrfwrqcyhsfz.supabase.co", publishableKey: "sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE" });

// isler/alt2/demo-sync-core.mjs
var encoder = new TextEncoder();
var decoder = new TextDecoder();
var hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
var digest = async (value) => new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value)));
var validCode = (value) => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
async function roomKeys(code) {
  if (!validCode(code)) throw Error("Ge\xE7erli e\u015Fle\u015Ftirme kodunu veya ba\u011Flant\u0131s\u0131n\u0131 girin.");
  const [room2, access, material] = await Promise.all([digest("ototr-alt2-room-v1:" + code), digest("ototr-alt2-access-v1:" + code), digest("ototr-alt2-encryption-v1:" + code)]);
  return { room: hex(room2), access: hex(access), key: await crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt", "decrypt"]) };
}
async function rpc(action, keys, values = {}) {
  const response = await fetch(`${demoSyncConfig.url}/rest/v1/rpc/alt2_demo_room_${action}`, { method: "POST", headers: { apikey: demoSyncConfig.publishableKey, "Content-Type": "application/json" }, body: JSON.stringify({ p_room: keys.room, p_access: keys.access, ...values }), signal: AbortSignal.timeout(12e3), cache: "no-store" });
  if (!response.ok) throw Error(`Ortak demo ba\u011Flant\u0131s\u0131 do\u011Frulanamad\u0131 (${response.status}).`);
  return response.json();
}

// isler/alt2/push.src.js
var roomKey = "ototr.alt2.feffb11.shared-demo.v1";
var dataKey = "ototr.alt2.feffb11.ototr.isler.public-task-demo.v1";
var bindingKey = "ototr.alt2.feffb11.push-binding.v1";
var parse = (key) => {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
};
var room = () => parse(roomKey);
var actor = () => parse(dataKey)?.data?.me;
var name = (id) => parse(dataKey)?.data?.members?.find((p) => p.id === id)?.name || id;
var binding = () => parse(bindingKey);
var decode = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
async function endpoint(keys, action, body = {}) {
  const result = await fetch(demoSyncConfig.url + "/functions/v1/alt2-demo-push", { method: "POST", headers: { apikey: demoSyncConfig.publishableKey, "Content-Type": "application/json" }, body: JSON.stringify({ room: keys.room, access: keys.access, action, ...body }), signal: AbortSignal.timeout(25e3) });
  const value = await result.json();
  if (!result.ok) throw Error(value.error || "Telefon bildirim hizmeti cevap vermedi.");
  return value;
}
async function assignmentEvents(remote, next) {
  const old = new Map(remote.data.tasks.map((t) => [t.id, t])), events = [];
  for (const t of next.data.tasks) {
    if (!t.assignee || t.lifecycle?.stage === "closed" || t.status === "done" || t.archived || !next.data.members.some((p) => p.id === t.assignee && p.status === "active")) continue;
    const prior = old.get(t.id);
    if (prior?.assignee === t.assignee) continue;
    const raw = t.id + ":" + t.assignee + ":" + (t.lifecycle?.cycle || 0) + ":" + (t.updated || t.created || 0);
    const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
    events.push({ actor: t.assignee, id: Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, "0")).join("") });
  }
  return events.slice(0, 50);
}
async function write(keys, version, ciphertext, remote, next) {
  const events = await assignmentEvents(remote, next);
  return events.length ? endpoint(keys, "write", { version, ciphertext, events }) : rpc("write", keys, { p_expected_version: version, p_ciphertext: ciphertext });
}
var flushing = false;
async function flush() {
  const current = room();
  if (!current || flushing || !navigator.onLine) return;
  flushing = true;
  try {
    await endpoint(await roomKeys(current.code), "flush");
  } catch {
  } finally {
    flushing = false;
  }
}
var available = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
async function registration() {
  const reg = await navigator.serviceWorker.register("./alt2-push-sw.js", { scope: "./" });
  const until = Date.now() + 12e3;
  while (!reg.active && Date.now() < until) await new Promise((resolve) => setTimeout(resolve, 150));
  if (!reg.active) throw Error("Telefon bildirim bile\u015Feni ba\u015Flat\u0131lamad\u0131.");
  return reg;
}
async function enable() {
  const current = room(), person = actor();
  if (!current || !person) throw Error("\xD6nce ortak demo alan\u0131na ba\u011Flan\u0131n.");
  if (!available()) throw Error("Bu taray\u0131c\u0131 Web Push desteklemiyor. iPhone\u2019da ana ekrana eklenen web uygulamas\u0131n\u0131 kullan\u0131n.");
  if (await Notification.requestPermission() !== "granted") throw Error("Telefon bildirim izni verilmedi.");
  const keys = await roomKeys(current.code), pair = await endpoint(keys, "keys", { version: current.version }), reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  const publicKey = decode(pair.publicKey);
  if (sub?.options?.applicationServerKey && String(new Uint8Array(sub.options.applicationServerKey)) !== String(publicKey)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
    } catch (e) {
      throw Error("Push aboneli\u011Fi olu\u015Fturulamad\u0131. Telefon bildirim iznini kontrol edin. (" + (e.name || "Push") + ")");
    }
  }
  if (room()?.code !== current.code || actor() !== person) throw Error("Demo odas\u0131 veya \xE7al\u0131\u015Fan de\u011Fi\u015Fti. Tekrar deneyin.");
  await endpoint(keys, "register", { actor: person, subscription: sub.toJSON(), version: current.version });
  localStorage.setItem(bindingKey, JSON.stringify({ code: current.code, actor: person, endpoint: sub.endpoint }));
}
async function disable() {
  if (!("serviceWorker" in navigator)) {
    localStorage.removeItem(bindingKey);
    return;
  }
  const current = binding();
  if (!current) return;
  const reg = await navigator.serviceWorker.getRegistration("./");
  const sub = reg?.scope === new URL("./", location.href).href ? await reg.pushManager.getSubscription() : null;
  if (sub) {
    if (current) try {
      await endpoint(await roomKeys(current.code), "remove", { actor: current.actor, subscription: sub.toJSON() });
    } catch {
    }
    await sub.unsubscribe();
  }
  localStorage.removeItem(bindingKey);
}
async function testPush() {
  const b = binding(), current = room();
  if (!b || b.code !== current?.code) throw Error("\xD6nce bu oda i\xE7in bildirimleri etkinle\u015Ftirin.");
  const reg = await navigator.serviceWorker.getRegistration("./"), sub = reg?.scope === new URL("./", location.href).href ? await reg.pushManager.getSubscription() : null;
  if (!sub) throw Error("Telefon aboneli\u011Fi bulunamad\u0131.");
  const result = await endpoint(await roomKeys(b.code), "test", { actor: b.actor, subscription: sub.toJSON(), version: current.version });
  if (!result.accepted) throw Error("Bildirim sa\u011Flay\u0131c\u0131s\u0131 teslimi hen\xFCz kabul etmedi.");
  return "Bildirim sa\u011Flay\u0131c\u0131s\u0131 g\xF6nderimi kabul etti. Telefonun kilit ekran\u0131nda bildirimi kontrol edin.";
}
function node(tag, text, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
}
function panel() {
  const root = node("section", null, "alt2-push-panel");
  root.append(node("h3", "Telefon bildirimleri"));
  const b = binding(), current = room(), active = b && b.code === current?.code;
  const text = node("p", active ? "Bildirim hesab\u0131: " + name(b.actor) : "Se\xE7ili \xE7al\u0131\u015Fan i\xE7in telefon bildirimlerini etkinle\u015Ftirin.", "alt2-sync-note");
  root.append(text);
  const status = node("p", "", "alt2-push-status");
  status.setAttribute("role", "status");
  const buttons = node("div", null, "alt2-sync-actions");
  const action = (label, fn, done) => {
    const button = node("button", label, "btn btn-secondary");
    button.type = "button";
    button.addEventListener("click", async () => {
      button.disabled = true;
      status.textContent = "\u0130\u015Flem s\xFCr\xFCyor\u2026";
      try {
        status.textContent = await fn() || done;
        text.textContent = binding() ? "Bildirim hesab\u0131: " + name(binding().actor) : "Telefon bildirimleri kapal\u0131.";
      } catch (e) {
        status.textContent = e.message;
      } finally {
        button.disabled = false;
      }
    });
    return button;
  };
  buttons.append(action(active ? "Se\xE7ili role ba\u011Fla" : "Telefon bildirimini a\xE7", enable, "Telefon bildirimleri etkinle\u015Ftirildi."), action("Test bildirimi g\xF6nder", testPush, ""), action("Bildirimleri kapat", disable, "Telefon bildirimleri kapat\u0131ld\u0131."));
  root.append(buttons, status);
  return root;
}
function openNotification() {
  const url = new URL(location.href), person = url.searchParams.get("pushActor"), b = binding();
  if (!person) return;
  url.searchParams.delete("pushActor");
  history.replaceState(null, "", url);
  if (b?.actor !== person || b.code !== room()?.code) return;
  const select = () => {
    const input = document.querySelector("#demo-persona");
    if (!input || !Array.from(input.options).some((o) => o.value === person)) return false;
    input.value = person;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    location.hash = "mytasks";
    return true;
  };
  if (!select()) {
    const timer = setInterval(() => {
      if (select()) clearInterval(timer);
    }, 300);
    setTimeout(() => clearInterval(timer), 1e4);
  }
}
if (typeof window !== "undefined") {
  window.__alt2Push = { write, panel, disable };
  setInterval(flush, 15e3);
  window.addEventListener("online", flush);
  openNotification();
}
export {
  assignmentEvents
};
