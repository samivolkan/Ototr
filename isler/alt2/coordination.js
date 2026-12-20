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
var erpStageMode = false;
var serverStages = /* @__PURE__ */ new WeakMap();
function taskStage(task) {
  const remote = serverStages.get(task);
  if (remote && remote.signature === JSON.stringify(task)) return remote.stage;
  if (!erpStageMode && STAGE_LABELS[task.lifecycle?.stage]) return task.lifecycle.stage;
  if (task.status === "progress" && task.workflowMeta?.returnReason) return "correction";
  return { backlog: "evaluation", todo: "assigned", progress: "working", review: "review", done: "closed" }[task.status] || "unknown";
}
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
var copy = (value) => globalThis.structuredClone(value);
var member = (data, id) => data.members.find((p) => p.id === id);
var active = (p) => p?.status === "active" && taskWriter(p);
var fail = (message) => {
  throw new Error(message);
};
function managesTask(data, task, actor) {
  const person2 = member(data, actor), project = data.projects.find((p) => p.id === task.project);
  if (!active(person2) || !mayReadTask(task, project, person2) || project.archived) return false;
  const context = operatingContext(data, actor);
  return ["Owner", "Admin"].includes(person2.role) || ["branch", "department", "coordinator"].includes(context.role) && context.units.includes(taskUnit(data, task));
}
function ensureOperations(data) {
  data.taskOperations ||= { policyVersions: [copy(DEMO_POLICY)], activePolicy: DEMO_POLICY.id, ruleHistory: [], outbox: [], escalations: [] };
  for (const key of ["policyVersions", "ruleHistory", "outbox", "escalations"]) data.taskOperations[key] ||= [];
  return data.taskOperations;
}
function policyFor(data, task) {
  const operations = ensureOperations(data), key = task.lifecycle?.policyVersion || operations.activePolicy;
  const policy = operations.policyVersions.find((p) => p.id === key);
  if (!policy) fail("G\xF6revin s\xFCre politikas\u0131 bulunamad\u0131. Y\xF6netici e\u015Flemesi gerekli.");
  return policy;
}
function stageDeadline(data, task) {
  const state = task.lifecycle;
  if (!state || state.stage === "closed") return null;
  const policy = policyFor(data, task), key = { assigned: "accept", evaluation: "accept", working: "work", review: "review", correction: "correction" }[state.stage];
  const started = { assigned: state.assignedAt, evaluation: state.assignedAt, working: state.workStartedAt, review: state.submittedAt, correction: state.correctionAt }[state.stage];
  if (!key || !Number.isFinite(started)) return null;
  return { stage: key, startedAt: started, originalDueAt: started + Number(policy.hours[key]) * 36e5, dueAt: state.extensions?.[state.cycle] || started + Number(policy.hours[key]) * 36e5, policyVersion: policy.id, clock: policy.clock };
}

// isler/alt2/coordination.src.js
var app = document.querySelector("#app");
var demoKey = "ototr.alt2.feffb11.ototr.isler.public-task-demo.v1";
var handoffKey = "ototr.alt2.feffb11.coordination-handoffs.v1";
var stageNames = { accept: "Kabul", work: "Teslim", review: "Onay", correction: "D\xFCzeltme" };
var statusNames = { new: "Y\xF6nlendirme bekliyor", routed: "Y\xF6neticiye iletildi", accepted: "Takip kabul edildi", responded: "Yan\u0131t verildi", resolved: "S\xFCre olay\u0131 sona erdi" };
var cachedRaw;
var cachedData;
var queueRoot;
var homeRoot;
var queueSignature;
var homeSignature;
var filter = "active";
var filterActor;
var drafts = /* @__PURE__ */ new Map();
function readData() {
  try {
    const raw = localStorage.getItem(demoKey);
    if (raw !== cachedRaw) {
      cachedData = JSON.parse(raw)?.data;
      cachedRaw = raw;
    }
    return cachedData;
  } catch {
    return null;
  }
}
function readHandoffs() {
  try {
    const value = JSON.parse(localStorage.getItem(handoffKey) || "{}");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}
function node(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== void 0) el.textContent = text;
  return el;
}
function button(text, action) {
  const el = node("button", "btn btn-secondary", text);
  el.type = "button";
  if (action) el.dataset.alt2CoordAction = action;
  return el;
}
function person(data, id) {
  return data.members.find((p) => p.id === id);
}
function name(data, id) {
  return person(data, id)?.name || "Atanmam\u0131\u015F";
}
function date(value) {
  return Number.isFinite(value) ? new Intl.DateTimeFormat("tr-TR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Istanbul" }).format(value) : "Do\u011Frulanmad\u0131";
}
function eventTask(data, event) {
  return data.tasks.find((t) => t.id === event.taskId);
}
function isResolved(event, task) {
  return event.state !== "open" || !task || task.archived || taskStage(task) === "closed" || task.lifecycle && task.lifecycle.cycle !== event.cycle;
}
function eligibleManagers(data, task, actor) {
  if (!task) return [];
  return data.members.filter((p) => p.id !== actor && managesTask(data, task, p.id)).sort((a, b) => {
    const unit = task.targetUnitId || data.projects.find((p) => p.id === task.project)?.team;
    const local = (p) => operatingContext(data, p.id).units.includes(unit) && !["Owner", "Admin"].includes(p.role);
    return Number(local(b)) - Number(local(a)) || a.name.localeCompare(b.name, "tr");
  });
}
function rowsFor(data, records) {
  const actor = person(data, data.me);
  if (!actor || actor.status !== "active" || actor.role === "Guest") return [];
  return (data.taskOperations?.escalations || []).flatMap((event) => {
    const task = eventTask(data, event), record = records[event.id];
    const coordinator = event.recipient === actor.id;
    const routed = record?.target === actor.id && task && managesTask(data, task, actor.id);
    const supervisor = !!task && managesTask(data, task, actor.id);
    if (!coordinator && !routed && !supervisor) return [];
    const resolved = isResolved(event, task), readable = !!task && mayReadTask(task, data.projects.find((p) => p.id === task.project), actor);
    return [{ event, task, record, coordinator, routed, readable, resolved, followupLate: !resolved && Number.isFinite(record?.targetDueAt) && record.targetDueAt < Date.now() && ["routed", "accepted"].includes(record.status), status: resolved ? "resolved" : record?.status || "new" }];
  }).sort((a, b) => Number(a.resolved) - Number(b.resolved) || (a.event.originalDueAt || 0) - (b.event.originalDueAt || 0));
}
function updateHandoff(eventId, action, values) {
  const data = readData(), records = readHandoffs();
  if (!data || !navigator.onLine) throw Error("Ba\u011Flant\u0131 kapal\u0131yken y\xF6nlendirme kaydedilemez.");
  const row = rowsFor(data, records).find((r) => r.event.id === eventId);
  if (!row || row.resolved) throw Error("Bu s\xFCre olay\u0131 art\u0131k i\u015Flem beklemiyor.");
  const old = row.record, actor = data.me;
  const note = String(values.get("note") || "").trim();
  if (!note || note.length > 1e3) throw Error("\u0130\u015Flem gerek\xE7esi veya yan\u0131t\u0131 1\u20131000 karakter olmal\u0131d\u0131r.");
  let target = old?.target, status;
  if (action === "route" || action === "reroute") {
    if (!row.coordinator || action === "route" && old || action === "reroute" && !old) throw Error("Bu olay i\xE7in y\xF6nlendirme yetkiniz yok.");
    target = String(values.get("target") || "");
    if (target === old?.target || !eligibleManagers(data, row.task, actor).some((p) => p.id === target)) throw Error("G\xF6rev \xFCzerinde i\u015Flem yapabilen aktif y\xF6netici se\xE7in.");
    status = "routed";
  } else if (action === "accept") {
    if (!row.routed || old?.status !== "routed") throw Error("Takip kabul\xFC yaln\u0131zca atanm\u0131\u015F y\xF6netici taraf\u0131ndan yap\u0131labilir.");
    status = "accepted";
  } else if (action === "respond") {
    if (!row.routed || old?.status !== "accepted") throw Error("\xD6nce y\xF6nlendirmeyi kabul edin.");
    status = "responded";
  } else if (action === "request") {
    if (!row.coordinator || old?.status !== "responded") throw Error("Yan\u0131t bekleyen bir y\xF6netici y\xF6nlendirmesi gerekli.");
    status = "routed";
  } else throw Error("Ge\xE7ersiz i\u015Flem.");
  const now = Date.now();
  const policy = data.taskOperations?.policyVersions?.find((p) => p.id === row.event.policyVersion);
  const hours = Number(status === "routed" ? policy?.hours?.accept : status === "accepted" ? policy?.hours?.review : NaN);
  const targetDueAt = Number.isFinite(hours) && hours > 0 ? now + hours * 36e5 : null;
  const next = { target, status, targetDueAt, history: [...old?.history || [], { by: actor, action, note, target, at: now, targetDueAt }] };
  localStorage.setItem(handoffKey, JSON.stringify({ ...records, [eventId]: next }));
}
function history(data, row) {
  if (!row.record?.history?.length) return null;
  const details = node("details", "alt2-coord-history");
  details.append(node("summary", "", `Y\xF6nlendirme ge\xE7mi\u015Fi \xB7 ${row.record.history.length}`));
  for (const entry of row.record.history) {
    const line = node("p", "");
    line.append(node("b", "", `${name(data, entry.by)} \xB7 ${{ route: "Y\xF6nlendirdi", reroute: "Yeniden y\xF6nlendirdi", accept: "Kabul etti", respond: "Yan\u0131t verdi", request: "Yeniden bilgi istedi" }[entry.action]}`), node("small", "", date(entry.at) + (entry.target ? " \xB7 Takip sorumlusu: " + name(data, entry.target) : "")), node("span", "", entry.note));
    details.append(line);
  }
  return details;
}
function actionForm(data, row, action) {
  const form = node("form", "alt2-coord-form");
  form.dataset.event = row.event.id;
  form.dataset.action = action;
  const draftKey = data.me + ":" + row.event.id + ":" + action;
  const prior = drafts.get(draftKey) || {};
  if (action === "route" || action === "reroute") {
    const options = eligibleManagers(data, row.task, data.me).filter((p) => p.id !== row.record?.target);
    if (!options.length) return node("p", "muted", "Bu g\xF6rev i\xE7in i\u015Flem yetkisi olan aktif y\xF6netici bulunamad\u0131.");
    const label2 = node("label", "", "\u0130lgili y\xF6netici");
    const select = node("select", "select");
    select.name = "target";
    select.required = true;
    for (const p of options) {
      const option = node("option", "", `${p.name} \xB7 ${p.title || p.role}`);
      option.value = p.id;
      select.append(option);
    }
    if (options.some((p) => p.id === prior.target)) select.value = prior.target;
    label2.append(select);
    form.append(label2);
  }
  const label = node("label", "", action === "respond" ? "Al\u0131nan aksiyon / sonu\xE7" : "Y\xF6nlendirme veya i\u015Flem notu");
  const input = node("input", "input");
  input.name = "note";
  input.required = true;
  input.maxLength = 1e3;
  input.value = prior.note || "";
  input.placeholder = action === "respond" ? "Belge veya \xF6zel bilgi payla\u015Fmadan al\u0131nan aksiyonu yaz\u0131n" : "K\u0131sa i\u015Flem gerek\xE7esi";
  label.append(input);
  const submit = node("button", "btn btn-primary", { route: "Y\xF6neticiye ilet", reroute: "Yeni y\xF6neticiye ilet", accept: "Takibi kabul et", respond: "Koordinat\xF6re yan\u0131tla", request: "Yeniden bilgi iste" }[action]);
  submit.type = "submit";
  form.append(label, submit);
  const error = node("p", "alt2-coord-error");
  error.setAttribute("role", "alert");
  form.append(error);
  form.addEventListener("input", () => drafts.set(draftKey, Object.fromEntries(new FormData(form))));
  form.addEventListener("change", () => drafts.set(draftKey, Object.fromEntries(new FormData(form))));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    event.stopPropagation();
    try {
      updateHandoff(row.event.id, action, new FormData(form));
      drafts.delete(draftKey);
      render(true);
    } catch (e) {
      error.textContent = e.message;
    }
  });
  return form;
}
function eventRow(data, row) {
  const { event, task, record } = row;
  const article = node("article", "alt2-coord-row");
  article.dataset.event = event.id;
  article.dataset.status = row.status;
  const title = node("div", "alt2-coord-row-title");
  const unit = data.teams.find((t) => t.id === event.unit)?.name || "Birim e\u015Flemesi gerekli";
  title.append(node("b", "", `${unit} \xB7 ${stageNames[event.stage] || "A\u015Fama"} s\xFCresi`), node("span", "alt2-coord-status", statusNames[row.status]));
  article.append(title);
  const meta = node("p", "alt2-coord-meta", `\u0130lk s\xFCre: ${date(event.originalDueAt)} \xB7 S\xFCre olay\u0131: ${date(event.createdAt)}`);
  article.append(meta);
  if (row.readable) {
    const open = button(`${task.key || "G\xF6rev"} \xB7 ${task.title}`);
    open.dataset.a = "openTask";
    open.dataset.id = task.id;
    open.classList.add("alt2-coord-open");
    article.append(open, node("small", "", `Sorumlu: ${name(data, task.assignee)} \xB7 ${STAGE_LABELS[taskStage(task)]}`));
  } else article.append(node("p", "alt2-coord-private", "G\xF6rev i\xE7eri\u011Fi k\u0131s\u0131tl\u0131. S\xFCre olay\u0131 ve birim \xFCzerinden y\xF6nlendirebilirsiniz."));
  if (record) article.append(node("p", "alt2-coord-meta", `Takip sorumlusu: ${name(data, record.target)} \xB7 Son i\u015Flem: ${date(record.history?.at(-1)?.at)}`));
  if (!row.resolved && ["routed", "accepted"].includes(row.status)) article.append(node("p", row.followupLate ? "alt2-coord-late" : "alt2-coord-meta", `${row.followupLate ? "Takip s\xFCresi a\u015F\u0131ld\u0131" : "Takip son tarihi"} \xB7 ${date(record.targetDueAt)}`));
  const trail = history(data, row);
  if (trail) article.append(trail);
  if (!row.resolved) {
    if (row.coordinator && !record) article.append(actionForm(data, row, "route"));
    else if (row.routed && row.status === "routed") article.append(actionForm(data, row, "accept"));
    else if (row.routed && row.status === "accepted") article.append(actionForm(data, row, "respond"));
    else if (row.coordinator && row.status === "responded") article.append(actionForm(data, row, "request"));
    if (row.coordinator && record) {
      const details = node("details", "alt2-coord-history");
      details.append(node("summary", "", "Takip sorumlusunu de\u011Fi\u015Ftir"), actionForm(data, row, "reroute"));
      article.append(details);
    }
  }
  return article;
}
function render(force = false) {
  const data = readData(), main = app?.querySelector("#main-content");
  if (!data || !main) return;
  const route = main.dataset.keep?.split(":")[1], records = readHandoffs(), rows = rowsFor(data, records);
  const actor = person(data, data.me), manager = actor && actor.role !== "Guest" && operatingContext(data, actor.id).role !== "employee";
  const signature = cachedRaw + JSON.stringify(records) + Math.floor(Date.now() / 6e4);
  if (route === "home" && manager) {
    const container = main.querySelector(".alt2-home-dashboard");
    if (container && (!homeRoot?.isConnected || homeSignature !== signature)) {
      const active2 = rows.filter((r) => !r.resolved);
      const root2 = node("div", "alt2-coord-home");
      root2.setAttribute("translate", "no");
      const link = button(`Koordinasyon takibi \xB7 ${active2.length} a\xE7\u0131k s\xFCre olay\u0131`);
      link.dataset.a = "go";
      link.dataset.r = "coordination";
      link.addEventListener("click", () => {
        filter = "active";
        filterActor = data.me;
      });
      root2.append(link);
      const assigned = active2.filter((r) => r.routed);
      if (assigned.length) {
        const mine = button(`Bana iletilen takip \xB7 ${assigned.length}`);
        mine.dataset.a = "go";
        mine.dataset.r = "coordination";
        mine.addEventListener("click", () => {
          filter = "mine";
          filterActor = data.me;
        });
        root2.append(mine);
      }
      if (homeRoot?.isConnected) homeRoot.replaceWith(root2);
      else container.prepend(root2);
      homeRoot = root2;
      homeSignature = signature;
    }
  }
  if (route !== "coordination" || !manager) return;
  const page = main.querySelector(".op-page");
  if (!page) return;
  if (!force && queueRoot?.isConnected && (queueSignature === signature || queueRoot.contains(document.activeElement) && document.activeElement.matches("input,select,textarea"))) return;
  if (filterActor !== data.me) {
    filter = "active";
    filterActor = data.me;
  }
  const root = node("section", "panel alt2-coord-queue");
  root.setAttribute("translate", "no");
  root.dataset.actor = data.me;
  const head = node("div", "panel-h");
  head.append(node("h2", "", "S\xFCre a\u015F\u0131m\u0131 ve y\xF6netici takibi"), node("span", "badge", String(rows.filter((r) => !r.resolved).length)));
  root.append(head, node("p", "alt2-coord-meta alt2-coord-note", "A\xE7\u0131k s\xFCre olaylar\u0131 t\xFCm d\xF6nemlerden gelir. Takip kabul\xFC ve yan\u0131t s\xFCreleri olay\u0131n ba\u011Fl\u0131 oldu\u011Fu g\xF6rev kural\u0131ndan hesaplan\u0131r."));
  const tabs = node("div", "alt2-coord-tabs");
  for (const [key, label, count] of [["active", "A\xE7\u0131k", rows.filter((r) => !r.resolved).length], ["new", "Y\xF6nlendirme bekleyen", rows.filter((r) => r.status === "new").length], ["mine", "Bana iletilen", rows.filter((r) => r.routed && !r.resolved).length], ["late", "Takip s\xFCresi a\u015F\u0131lan", rows.filter((r) => r.followupLate).length], ["responded", "Yan\u0131tlanan", rows.filter((r) => r.status === "responded").length], ["resolved", "Ge\xE7mi\u015F", rows.filter((r) => r.resolved).length]]) {
    const tab = button(`${label} \xB7 ${count}`);
    tab.dataset.filter = key;
    tab.setAttribute("aria-pressed", String(filter === key));
    tab.addEventListener("click", () => {
      filter = key;
      render(true);
    });
    tabs.append(tab);
  }
  root.append(tabs);
  const visible = rows.filter((r) => filter === "active" ? !r.resolved : filter === "mine" ? r.routed && !r.resolved : filter === "late" ? r.followupLate : r.status === filter);
  if (visible.length) root.append(...visible.map((row) => eventRow(data, row)));
  else root.append(node("p", "alt2-home-empty", "Bu g\xF6r\xFCn\xFCmde s\xFCre olay\u0131 yok."));
  if (queueRoot?.isConnected) queueRoot.replaceWith(root);
  else {
    const legacy = [...page.querySelectorAll(".oh-panels > .panel")].find((panel) => panel.querySelector("h2")?.textContent.includes("A\u015Fama s\xFCresi"));
    if (legacy) {
      const panels = legacy.parentElement;
      legacy.remove();
      panels.classList.add("alt2-coord-secondary");
      panels.before(root);
    } else page.prepend(root);
  }
  queueRoot = root;
  queueSignature = signature;
}
function simplifyManageForm(form) {
  if (!form || form.dataset.alt2ManageReady) return;
  const action = form.querySelector("select[name=action]");
  if (!action) return;
  const update = () => {
    const extend = action.value === "extend";
    const hours = form.querySelector("[name=hours]");
    const target = form.querySelector("[name=to]");
    if (hours) {
      hours.closest("label").hidden = !extend;
      hours.required = extend;
    }
    if (target) {
      target.closest("label").hidden = extend;
      target.required = !extend;
    }
  };
  form.dataset.alt2ManageReady = "true";
  action.addEventListener("change", update);
  update();
}
function taskControls() {
  const data = readData();
  if (!data) return;
  for (const drawer of document.querySelectorAll(".drawer")) {
    const id = drawer.querySelector("[data-lifecycle]")?.dataset.lifecycle;
    const task = data.tasks.find((t) => t.id === id);
    if (!task || taskStage(task) === "closed" || !managesTask(data, task, data.me)) continue;
    const panel = drawer.querySelector(".op-lifecycle");
    if (!panel) continue;
    const managed = !!task.workflowMeta?.managed;
    const configure = panel.querySelector("[data-submit=lifecycleConfigure]")?.closest("details");
    if (managed && configure) configure.hidden = true;
    let form = drawer.querySelector("[data-submit=lifecycleManage]");
    if (managed) {
      if (form) {
        const option = form.querySelector("option[value=reassign]");
        if (option) option.remove();
        simplifyManageForm(form);
      }
      if (!panel.querySelector(".alt2-flow-management")) {
        const link = button("\u0130\u015F ak\u0131\u015F\u0131 sorumluluk y\xF6netimini a\xE7");
        link.classList.add("alt2-flow-management");
        link.dataset.a = "flowSelect";
        link.dataset.id = task.id;
        panel.querySelector(".panel-b")?.append(link);
      }
      continue;
    }
    if (!form && !stageDeadline(data, task)) {
      const details = node("details", "op-setup alt2-legacy-transfer");
      details.append(node("summary", "", "Sorumluyu devret"));
      form = node("form", "");
      form.dataset.submit = "lifecycleManage";
      form.dataset.id = task.id;
      const action = node("input");
      action.type = "hidden";
      action.name = "action";
      action.value = "reassign";
      form.append(action);
      const label = node("label", "", "Yeni sorumlu");
      const select = node("select", "select");
      select.name = "to";
      select.required = true;
      for (const p of data.members.filter((p2) => p2.status === "active" && p2.role !== "Guest" && p2.id !== task.assignee && p2.id !== task.reviewerId)) {
        const option = node("option", "", p.name);
        option.value = p.id;
        select.append(option);
      }
      label.append(select);
      const why = node("label", "", "Devir gerek\xE7esi");
      const input = node("input", "input");
      input.name = "reason";
      input.required = true;
      input.maxLength = 1e3;
      why.append(input);
      const save = node("button", "btn btn-secondary", "Sorumluyu devret");
      save.type = "submit";
      form.append(label, why, save);
      details.append(form, node("p", "muted", "Yeni sorumlu i\xE7in kabul s\xFCresi yeniden ba\u015Flar. \xD6nceki i\u015F ge\xE7mi\u015Fi saklan\u0131r."));
      panel.querySelector(".panel-b")?.append(details);
    }
    simplifyManageForm(form);
    if (form && drawer.classList.contains("mo-drawer")) {
      const details = form.closest("details");
      const advanced = panel.closest(".mo-advanced");
      if (details && advanced && advanced.contains(details)) {
        advanced.before(details);
        details.classList.add("mo-advanced", "alt2-mobile-management");
      }
    }
  }
}
if (app) {
  const refresh = () => {
    render();
    taskControls();
  };
  new MutationObserver(refresh).observe(app, { childList: true, subtree: true });
  const layer = document.querySelector("#layer");
  if (layer) new MutationObserver(taskControls).observe(layer, { childList: true, subtree: true });
  setInterval(refresh, 15e3);
  refresh();
}
