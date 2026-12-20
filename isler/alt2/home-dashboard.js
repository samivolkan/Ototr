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
function operatingContext(data, actor, selected2) {
  const member2 = data.members?.find((p) => p.id === actor);
  if (!member2 || member2.status !== "active") return { actor, role: "employee", profiles: [], units: [], scope: "mine", unavailable: true, source: "unavailable" };
  const sample = data.demoSnapshot?.date === "\xD6rnek veri";
  const record = sample ? data.demoOperatingRoles?.[actor] || demoRoles[actor] || { role: "employee", profiles: ["employee"], units: [] } : data.operatingDirectory?.find((row2) => row2.id === actor) || (["Owner", "Admin"].includes(member2.role) ? { role: "administrator", profiles: ["administrator", "executive"], units: [] } : null);
  const valid = record && OPERATING_ROLES[record.role], profiles = valid ? (record.profiles || [record.role]).filter((r) => OPERATING_ROLES[r]) : ["employee"];
  const role = profiles.includes(selected2) ? selected2 : valid ? record.role : "employee";
  return { actor, role, profiles, units: Array.isArray(record?.units) ? record.units : [], scope: OPERATING_ROLES[role].scope, source: sample ? "demo" : valid ? "server" : "unmapped", readOnly: member2.role === "Guest", unavailable: false };
}
function istanbulDay(time = Date.now()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(time);
}
function validDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const date = /* @__PURE__ */ new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function dueTime(task) {
  if (!validDate(task.due)) return null;
  const explicit = /^([01]\d|2[0-3]):[0-5]\d$/.test(task.dueTime || ""), time = explicit ? task.dueTime : "23:59";
  return Date.parse(`${task.due}T${time}:${explicit ? "00" : "59"}+03:00`);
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
function overdue(task, now = Date.now()) {
  const end = dueTime(task);
  return taskStage(task) !== "closed" && end !== null && end < now;
}
function taskUnit(data, task) {
  return task.targetUnitId || data.projects?.find((p) => p.id === task.project)?.team || data.members?.find((p) => p.id === task.assignee)?.team || "";
}
function periodContains(task, period, now) {
  if (!period || period === "all") return true;
  const created = Number(task.created);
  if (!Number.isFinite(created)) return false;
  const day = istanbulDay(created), current = istanbulDay(now);
  if (period === "today") return day === current;
  if (period === "month") return day.slice(0, 7) === current.slice(0, 7);
  const start = /* @__PURE__ */ new Date(current + "T12:00:00+03:00");
  start.setUTCDate(start.getUTCDate() - (start.getUTCDay() + 6) % 7);
  return period === "week" && day >= istanbulDay(start) && day <= current;
}
function scopedTasks(data, actor, options = {}) {
  const member2 = data.members?.find((p) => p.id === actor), context = operatingContext(data, actor, options.profile);
  if (context.unavailable) return [];
  const scope = options.scope || context.scope, now = options.now ?? Date.now();
  return (data.tasks || []).filter((task) => {
    const project = data.projects?.find((p) => p.id === task.project);
    if (task.archived || project?.archived || !mayReadTask(task, project, member2) || !periodContains(task, options.period, now)) return false;
    if (scope === "authorized") return true;
    if (scope === "unit") return context.units.includes(taskUnit(data, task)) || task.assignee === actor || task.reviewerId === actor;
    return task.assignee === actor || task.creator === actor || task.reviewerId === actor || (task.participants || []).includes(actor) || (task.helpers || []).includes(actor) || (task.observers || []).includes(actor);
  });
}
function assignmentIssues(data, tasks) {
  const active2 = (id) => data.members?.some((p) => p.id === id && p.status === "active" && p.role !== "Guest");
  return tasks.filter((t) => taskStage(t) !== "closed").flatMap((task) => {
    const reasons = [];
    if (!active2(task.assignee)) reasons.push("Aktif sorumlu gerekli");
    if (!taskUnit(data, task)) reasons.push("Birim e\u015Flemesi gerekli");
    if (task.reviewerId && !active2(task.reviewerId)) reasons.push("Aktif onaylay\u0131c\u0131 gerekli");
    const member2 = data.members?.find((p) => p.id === task.assignee);
    if (member2 && !["Owner", "Admin"].includes(member2.role) && !active2(member2.managerId)) reasons.push(member2.managerId ? "Y\xF6netici e\u015Flemesi g\xFCncel de\u011Fil" : "\u0130K y\xF6netici e\u015Flemesi gerekli");
    if (task.workflowMeta?.blocked) reasons.push(task.workflowMeta.blocked);
    return reasons.length ? [{ task, reasons }] : [];
  });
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
var controlledKinds = /* @__PURE__ */ new Set(["finance", "hr", "legal"]);
var copy = (value) => globalThis.structuredClone(value);
var member = (data, id) => data.members.find((p) => p.id === id);
var active = (p) => p?.status === "active" && taskWriter(p);
var fail = (message) => {
  throw new Error(message);
};
function managesTask(data, task, actor) {
  const person = member(data, actor), project = data.projects.find((p) => p.id === task.project);
  if (!active(person) || !mayReadTask(task, project, person) || project.archived) return false;
  const context = operatingContext(data, actor);
  return ["Owner", "Admin"].includes(person.role) || ["branch", "department", "coordinator"].includes(context.role) && context.units.includes(taskUnit(data, task));
}
function taskKind(data, task) {
  const project = data.projects.find((p) => p.id === task.project);
  const from = project?.controlKind || project?.team;
  if (controlledKinds.has(from)) return from;
  if (["finance", "hr", "legal"].includes(task.workflowMeta?.run?.plan)) return task.workflowMeta.run.plan;
  if (task.workflowMeta?.run?.plan === "franchise" && task.workflowMeta.step === 3) return "legal";
  return ["operation", "finance", "hr", "legal"].includes(task.workKind) ? task.workKind : "operation";
}
var controlledTask = (data, task) => controlledKinds.has(taskKind(data, task));
function canReview(data, task, actor) {
  const person = member(data, actor);
  if (!active(person) || task.assignee === actor) return false;
  return managesTask(data, task, actor);
}
function evidenceRevision(task) {
  return JSON.stringify([
    task.id,
    task.title,
    task.desc || "",
    task.expectedResult || "",
    task.assignee,
    task.reviewerId || "",
    task.project,
    task.workKind || "",
    task.sourceId || task.workflowMeta?.run?.sourceRef || "",
    task.sourceRevision || 1,
    task.deps || [],
    (task.subtasks || []).map((s) => [s.id, s.title, !!s.done, s.assignee || "", s.due || ""]),
    (task.attachments || []).map((a) => [a.id, a.sha256 || a.digest || "", a.size])
  ]);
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
function latestEvidence(task) {
  return task.lifecycle?.submissions?.at(-1) || null;
}
function evidenceCurrent(task) {
  const last = latestEvidence(task);
  return !!last && !last.returnedAt && last.revision === evidenceRevision(task);
}
function lifecycleBlockers(data, task) {
  if (taskStage(task) === "closed") return [];
  const issues = [];
  if (!active(member(data, task.assignee))) issues.push("Aktif sorumlu gerekli");
  const policy = policyFor(data, task), reviewRequired = controlledTask(data, task) || !!task.workflowMeta?.managed || !policy.directCloseKinds.includes(taskKind(data, task));
  if (reviewRequired && (!task.reviewerId || !canReview(data, task, task.reviewerId))) issues.push("Ba\u011F\u0131ms\u0131z y\xF6netici onaylay\u0131c\u0131 gerekli");
  if (taskStage(task) === "review" && !evidenceCurrent(task)) issues.push("G\xFCncel teslim kan\u0131t\u0131 gerekli");
  if (task.workflowMeta?.blocked) issues.push(task.workflowMeta.blocked);
  return [...new Set(issues)];
}

// isler/alt2/home-dashboard.src.js
var app = document.querySelector("#app");
var storageKey = "ototr.alt2.feffb11.ototr.isler.public-task-demo.v1";
var previousRaw;
var packet;
var selected = "open";
var previousIdentity;
var dashboard;
var renderedSignature;
function readPacket() {
  try {
    const raw = localStorage.getItem(storageKey);
    if (raw !== previousRaw) {
      packet = JSON.parse(raw);
      previousRaw = raw;
    }
    return packet;
  } catch {
    return null;
  }
}
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== void 0) node.textContent = text;
  return node;
}
function model(state) {
  const { data, views } = state;
  const actor = data.members.find((p) => p.id === data.me);
  const preferences = views?.operating?.[data.me] || {};
  const context = operatingContext(data, data.me, preferences.profile);
  const scope = preferences.scope || context.scope;
  const tasks = scopedTasks(data, data.me, { ...preferences, profile: context.role, scope });
  const open = tasks.filter((t) => taskStage(t) !== "closed");
  const mine = open.filter((t) => t.assignee === actor.id);
  const review = open.filter((t) => taskStage(t) === "review");
  const ownReview = review.filter((t) => t.reviewerId === actor.id && canReview(data, t, actor.id));
  const late = open.filter((t) => overdue(t));
  const today = open.filter((t) => t.due === istanbulDay());
  const stage = (value) => open.filter((t) => taskStage(t) === value);
  const closed = tasks.filter((t) => taskStage(t) === "closed");
  const manager = context.role !== "employee" && actor.role !== "Guest";
  const coordinator = context.role === "coordinator";
  const guest = actor.role === "Guest";
  const focus = manager || guest ? open : mine;
  const inFocus = (rows) => rows.filter((t) => focus.includes(t));
  const relatedLabel = scope === "authorized" ? "Yetkili a\xE7\u0131k i\u015Fler" : scope === "unit" ? "Birim kapsam\u0131ndaki a\xE7\u0131k i\u015Fler" : "\u0130li\u015Fkili a\xE7\u0131k i\u015Fler";
  const roleLabel = { executive: "Y\xF6netim \xF6zeti", administrator: "Y\xF6netim ve sistem \xF6zeti", coordinator: "Koordinasyon masas\u0131", department: "Birim i\u015Flerim", branch: "\u015Eubemin i\u015Fleri", employee: guest ? "\u0130zledi\u011Fim i\u015Fler" : "Bug\xFCnk\xFC i\u015Flerim" }[context.role];
  let cards = [
    ["open", manager ? "A\xE7\u0131k i\u015Fler" : guest ? relatedLabel : "Bana atanan a\xE7\u0131k i\u015Fler", focus],
    ["today", "Bug\xFCn teslim", inFocus(today)],
    ["assigned", "Kabul bekleyen", inFocus(stage("assigned"))],
    ["review", manager ? "Onay bekleyen t\xFCm teslimler" : "Teslim onay\u0131 bekleyen", inFocus(review)],
    ["late", "Geciken i\u015Fler", inFocus(late)],
    ["correction", "D\xFCzeltme bekleyen", inFocus(stage("correction"))]
  ];
  if (manager) cards.splice(3, 0, ["mine", "Bana atanan a\xE7\u0131k i\u015Fler", mine], ["myReview", "Onay\u0131m\u0131 bekleyen", ownReview]);
  else if (!guest) cards.push(["related", relatedLabel, open]);
  if (context.role === "executive") cards.push(["critical", "Y\xFCksek ve acil \xF6ncelikli i\u015Fler", open.filter((t) => ["urgent", "high"].includes(t.priority))]);
  if (coordinator) {
    const blocked = new Set(assignmentIssues(data, tasks).map((row2) => row2.task.id));
    for (const t of open) if (t.lifecycle && lifecycleBlockers(data, t).length) blocked.add(t.id);
    const escalated = new Set((data.taskOperations?.escalations || []).filter((e) => e.state === "open" && (e.recipient === actor.id || tasks.some((t) => t.id === e.taskId))).map((e) => e.taskId));
    cards = [["incoming", "Ajanlardan gelen i\u015Fler", open.filter((t) => t.sourceType === "agent")], ["agentPending", "Ajanlarda bekleyen i\u015Fler", open.filter((t) => t.workflowMeta?.execution === "agent")], ["evaluation", "De\u011Ferlendirme bekleyen", stage("evaluation")], ["blocked", "Atama engelleri", open.filter((t) => blocked.has(t.id))], ["escalated", "A\u015Fama s\xFCresi a\u015F\u0131lm\u0131\u015F i\u015Fler", open.filter((t) => escalated.has(t.id))], ...cards];
  }
  const closedScope = manager || guest ? closed : closed.filter((t) => t.assignee === actor.id);
  const denominator = focus.length + closedScope.length;
  cards.push(["closed", "Tamamlanan i\u015Fler", closedScope, denominator ? Math.round(closedScope.length * 100 / denominator) + "%" : "\u2014"]);
  return { data, actor, context, scope, roleLabel, cards };
}
function row(task, data) {
  const item = element("button", "oh-task alt2-home-task");
  item.type = "button";
  item.dataset.a = "openTask";
  item.dataset.id = task.id;
  const content = element("span", "grow alt2-home-task-main");
  const project = data.projects.find((p) => p.id === task.project);
  const responsible = data.members.find((p) => p.id === (taskStage(task) === "review" ? task.reviewerId : task.assignee));
  content.append(element("small", "", `${task.key || ""} \xB7 ${project?.name || "Proje"}`), element("b", "", task.title), element("small", "", `${responsible?.name || (taskStage(task) === "review" ? "Onaylay\u0131c\u0131 atanmam\u0131\u015F" : "Sorumlu atanmam\u0131\u015F")} \xB7 ${task.due || "Son tarih yok"}`));
  item.append(content, element("span", "oh-stage" + (overdue(task) ? " late" : ""), (overdue(task) ? "Gecikti \xB7 " : "") + STAGE_LABELS[taskStage(task)]));
  return item;
}
function populateList(root, dataModel, filter, focus = false) {
  const card = dataModel.cards.find((c) => c[0] === filter) || dataModel.cards[0];
  selected = card[0];
  for (const button of root.querySelectorAll("[data-alt2-home-filter]")) button.setAttribute("aria-pressed", String(button.dataset.alt2HomeFilter === selected));
  const list = root.querySelector(".alt2-home-results");
  const header = element("div", "panel-h alt2-home-results-header");
  const heading = element("h2", "", card[1]);
  heading.tabIndex = -1;
  header.append(heading, element("span", "badge", String(card[2].length)));
  const body = element("div", "alt2-home-rows");
  const rows = [...card[2]].sort((a, b) => Number(overdue(b)) - Number(overdue(a)) || (a.due || "9999").localeCompare(b.due || "9999") || String(a.key).localeCompare(String(b.key)));
  if (rows.length) body.append(...rows.map((t) => row(t, dataModel.data)));
  else body.append(element("p", "alt2-home-empty", "Bu kapsamda e\u015Fle\u015Fen g\xF6rev yok."));
  list.replaceChildren(header, body);
  if (focus) {
    heading.focus({ preventScroll: true });
    list.scrollIntoView({ block: "nearest", behavior: "auto" });
  }
}
function renderHome() {
  const container = app.querySelector(".oh-home, .mo-day");
  if (!container || app.querySelector("#main-content")?.dataset.keep?.split(":")[1] !== "home") {
    dashboard = null;
    renderedSignature = null;
    previousIdentity = null;
    return;
  }
  const state = readPacket();
  if (!state?.data?.members?.some((p) => p.id === state.data.me)) return;
  const signature = previousRaw + ":" + Math.floor(Date.now() / 6e4);
  if (dashboard?.isConnected && container.contains(dashboard) && renderedSignature === signature) return;
  const dataModel = model(state);
  const identity = `${dataModel.actor.id}:${dataModel.context.role}:${dataModel.scope}:${state.views?.operating?.[dataModel.actor.id]?.period || "all"}`;
  if (identity !== previousIdentity) {
    selected = dataModel.context.role === "coordinator" ? dataModel.cards.find((c) => ["incoming", "agentPending", "evaluation", "blocked", "escalated"].includes(c[0]) && c[2].length)?.[0] || "open" : "open";
    previousIdentity = identity;
  }
  const mobile = container.classList.contains("mo-day");
  const root = element("section", "alt2-home-dashboard");
  root.setAttribute("translate", "no");
  root.dataset.actor = dataModel.actor.id;
  root.dataset.role = dataModel.context.role;
  if (mobile) {
    const title = container.querySelector(".mo-section-title h2");
    if (title && title.textContent !== dataModel.roleLabel) title.textContent = dataModel.roleLabel;
  }
  const grid = element("div", mobile ? "mo-legend alt2-home-grid" : "stats home-stats oh-stats alt2-home-grid");
  for (const [key, label, rows, percent] of dataModel.cards) {
    const button = element("button", "stat alt2-home-card");
    button.type = "button";
    button.dataset.alt2HomeFilter = key;
    button.dataset.v = key;
    button.append(element("span", "k", label), element("b", "v", String(rows.length)));
    if (percent !== void 0) button.append(element("small", "alt2-home-percent", `Tamamlanma ${percent}`));
    if (key === "late" || key === "blocked" || key === "escalated") button.classList.toggle("alt2-home-alert", rows.length > 0);
    grid.append(button);
  }
  const list = element("section", "panel alt2-home-results");
  list.setAttribute("aria-label", "G\xF6stergeye ait g\xF6revler");
  root.append(grid, list);
  if (mobile) {
    const old = container.querySelector(".mo-overview");
    if (old) {
      old.replaceWith(root);
      container.querySelector(".mo-today-title")?.remove();
      container.querySelector(".mo-task-list")?.remove();
    } else if (dashboard?.isConnected) dashboard.replaceWith(root);
    else container.append(root);
  } else {
    const old = container.querySelector(".oh-stats");
    if (dashboard?.isConnected && container.contains(dashboard)) dashboard.replaceWith(root);
    else if (old) {
      old.replaceWith(root);
      container.querySelector(".oh-panels")?.remove();
      container.querySelector(".oh-footer")?.remove();
    } else container.append(root);
  }
  dashboard = root;
  renderedSignature = signature;
  root.addEventListener("click", (event) => {
    const button = event.target.closest("[data-alt2-home-filter]");
    if (button) populateList(root, dataModel, button.dataset.alt2HomeFilter, true);
  });
  populateList(root, dataModel, selected);
}
document.addEventListener("change", (event) => {
  if (event.target.matches('[data-in="demoPersona"]') && location.hash === "#home") {
    queueMicrotask(() => {
      if (location.hash !== "#home") location.hash = "home";
    });
  }
}, true);
if (app) {
  new MutationObserver(renderHome).observe(app, { childList: true, subtree: true });
  setInterval(renderHome, 6e4);
  renderHome();
}
