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
  ...Object.fromEntries(["franchise", "finance", "hr", "reviews", "sales", "marketing"].map((unit2) => ["demo-" + unit2, { role: "department", profiles: ["department"], units: [unit2] }])),
  ...Object.fromEntries([["worker", "branch"], ["nilufer", "nilufer"], ["osmangazi", "osmangazi"], ["gebze", "gebze"]].map(([id2, unit2]) => ["demo-" + id2, { role: "branch", profiles: ["branch"], units: [unit2] }]))
};
function operatingContext(data, actor, selected) {
  const member3 = data.members?.find((p) => p.id === actor);
  if (!member3 || member3.status !== "active") return { actor, role: "employee", profiles: [], units: [], scope: "mine", unavailable: true, source: "unavailable" };
  const sample = data.demoSnapshot?.date === "\xD6rnek veri";
  const record2 = sample ? data.demoOperatingRoles?.[actor] || demoRoles[actor] || { role: "employee", profiles: ["employee"], units: [] } : data.operatingDirectory?.find((row) => row.id === actor) || (["Owner", "Admin"].includes(member3.role) ? { role: "administrator", profiles: ["administrator", "executive"], units: [] } : null);
  const valid = record2 && OPERATING_ROLES[record2.role], profiles = valid ? (record2.profiles || [record2.role]).filter((r) => OPERATING_ROLES[r]) : ["employee"];
  const role2 = profiles.includes(selected) ? selected : valid ? record2.role : "employee";
  return { actor, role: role2, profiles, units: Array.isArray(record2?.units) ? record2.units : [], scope: OPERATING_ROLES[role2].scope, source: sample ? "demo" : valid ? "server" : "unmapped", readOnly: member3.role === "Guest", unavailable: false };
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
  const member3 = data.members?.find((p) => p.id === actor), context2 = operatingContext(data, actor, options.profile);
  if (context2.unavailable) return [];
  const scope = options.scope || context2.scope, now = options.now ?? Date.now();
  return (data.tasks || []).filter((task) => {
    const project2 = data.projects?.find((p) => p.id === task.project);
    if (task.archived || project2?.archived || !mayReadTask(task, project2, member3) || !periodContains(task, options.period, now)) return false;
    if (scope === "authorized") return true;
    if (scope === "unit") return context2.units.includes(taskUnit(data, task)) || task.assignee === actor || task.reviewerId === actor;
    return task.assignee === actor || task.creator === actor || task.reviewerId === actor || (task.participants || []).includes(actor) || (task.helpers || []).includes(actor) || (task.observers || []).includes(actor);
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
var member = (data, id2) => data.members.find((p) => p.id === id2);
var active = (p) => p?.status === "active" && taskWriter(p);
var fail = (message) => {
  throw new Error(message);
};
var id = (prefix) => prefix + "-" + globalThis.crypto.randomUUID();
function transaction(data, operation) {
  const before = copy(data);
  try {
    return operation();
  } catch (error) {
    for (const key of Object.keys(data)) delete data[key];
    Object.assign(data, before);
    throw error;
  }
}
function managesTask(data, task, actor) {
  const person2 = member(data, actor), project2 = data.projects.find((p) => p.id === task.project);
  if (!active(person2) || !mayReadTask(task, project2, person2) || project2.archived) return false;
  const context2 = operatingContext(data, actor);
  return ["Owner", "Admin"].includes(person2.role) || ["branch", "department", "coordinator"].includes(context2.role) && context2.units.includes(taskUnit(data, task));
}
function taskKind(data, task) {
  const project2 = data.projects.find((p) => p.id === task.project);
  const from = project2?.controlKind || project2?.team;
  if (controlledKinds.has(from)) return from;
  if (["finance", "hr", "legal"].includes(task.workflowMeta?.run?.plan)) return task.workflowMeta.run.plan;
  if (task.workflowMeta?.run?.plan === "franchise" && task.workflowMeta.step === 3) return "legal";
  return ["operation", "finance", "hr", "legal"].includes(task.workKind) ? task.workKind : "operation";
}
var controlledTask = (data, task) => controlledKinds.has(taskKind(data, task));
function canReview(data, task, actor) {
  const person2 = member(data, actor);
  if (!active(person2) || task.assignee === actor) return false;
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
function ensureLifecycle(data, task, now = Date.now()) {
  if (task.lifecycle) return task.lifecycle;
  const operations = ensureOperations(data), stage = taskStage(task), at = Number.isFinite(task.created) ? task.created : now;
  task.lifecycle = { version: 1, stage, kind: taskKind(data, task), policyVersion: operations.activePolicy, stageEnteredAt: at, assignedAt: at, submissions: [], events: [], imported: true, cycle: 1 };
  if (stage === "closed") task.lifecycle.legacyClosure = true;
  return task.lifecycle;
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
function lifecycleActions(data, task, actor) {
  const person2 = member(data, actor), project2 = data.projects.find((p) => p.id === task.project);
  if (!active(person2) || !mayReadTask(task, project2, person2) || project2.archived) return [];
  const stage = taskStage(task), own = task.assignee === actor, reviewer = task.reviewerId === actor && canReview(data, task, actor);
  if (["assigned", "evaluation"].includes(stage) && own && lifecycleBlockers(data, task).length === 0) return ["accept"];
  if (["working", "correction"].includes(stage) && own) return ["submit"];
  if (stage === "review" && reviewer) return evidenceCurrent(task) ? ["approve", "return"] : ["return"];
  return [];
}
function record(data, task, actor, action, note, now, includeData = true) {
  const state = task.lifecycle, event = { id: id("event"), action, by: actor, at: now, note, version: state.version, policyVersion: state.policyVersion };
  state.events.push(event);
  if (!includeData) return event;
  data.activity.unshift({ id: event.id, task: task.id, project: task.project, by: actor, at: now, verb: { accept: "G\xF6revi kabul etti", submit: "Teslim kaydetti", approve: "Teslimi onaylad\u0131", return: "D\xFCzeltme istedi", configure: "\u0130\u015Fleyi\u015Fi yap\u0131land\u0131rd\u0131", reassign: "Sorumluyu de\u011Fi\u015Ftirdi", extend: "Ek s\xFCre tan\u0131d\u0131" }[action] || action, extra: note });
  const operations = ensureOperations(data);
  for (const recipient of /* @__PURE__ */ new Set([task.assignee, task.reviewerId, ...task.observers || []])) {
    if (!recipient || recipient === actor || member(data, recipient)?.status !== "active") continue;
    const noticeId = event.id + "-" + recipient;
    operations.outbox.push({ id: noticeId, eventId: event.id, taskId: task.id, recipient, channel: "in-app", state: "queued", createdAt: now, sentAt: null, seenAt: null, error: "" });
  }
  return event;
}
function advance(data, taskId, action, { version, note = "", online = true } = {}, actor, now = Date.now(), options = {}) {
  if (!online) fail("\xC7evrimd\u0131\u015F\u0131nda kabul, teslim, onay veya kapan\u0131\u015F yap\u0131lmaz. Tasla\u011F\u0131n\u0131z\u0131 saklay\u0131n.");
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task) fail("G\xF6rev bulunamad\u0131.");
  const state = ensureLifecycle(data, task, now), policy = policyFor(data, task);
  if (version !== state.version) fail("G\xF6rev g\xFCncellendi. Son durumu a\xE7\u0131p tekrar deneyin.");
  if (!lifecycleActions(data, task, actor).includes(action)) fail("Bu i\u015Flem i\xE7in g\xFCncel g\xF6rev durumu, kan\u0131t ve yetki gerekli.");
  note = String(note).trim();
  if (action !== "accept" && (!note || note.length > 4e3)) fail("Sonu\xE7, kan\u0131t veya gerek\xE7e 1\u20134000 karakter olmal\u0131.");
  const reviewRequired = controlledTask(data, task) || !!task.workflowMeta?.managed || !!task.reviewerId || !policy.directCloseKinds.includes(taskKind(data, task));
  if (action === "submit" && reviewRequired && !canReview(data, task, task.reviewerId)) fail("Ba\u011F\u0131ms\u0131z y\xF6netici onaylay\u0131c\u0131 gerekli.");
  if (action === "approve" && !evidenceCurrent(task)) fail("Teslim kan\u0131t\u0131 g\xFCncel de\u011Fil; yeniden teslim gerekli.");
  state.version++;
  state.cycle++;
  state.stageEnteredAt = now;
  if (action === "accept") {
    state.stage = "working";
    state.acceptedAt = now;
    state.workStartedAt = now;
    task.status = "progress";
  }
  if (action === "submit") {
    const submission = { id: id("evidence"), revision: evidenceRevision(task), by: actor, at: now, note, sourceRevision: task.sourceRevision || 1, attachments: (task.attachments || []).map((a) => a.id) };
    state.submissions.push(submission);
    state.submittedAt = now;
    state.stage = reviewRequired ? "review" : "closed";
    task.status = reviewRequired ? "review" : "done";
    if (!reviewRequired) {
      state.closedAt = now;
      state.directClosePolicy = policy.id;
      task.completedAt = now;
    }
  }
  if (action === "return") {
    const last = latestEvidence(task);
    if (last) last.returnedAt = now;
    state.stage = "correction";
    state.correctionAt = now;
    state.returnReason = note;
    task.status = "progress";
  }
  if (action === "approve") {
    state.stage = "closed";
    state.approvedAt = now;
    state.approvedBy = actor;
    state.closedAt = now;
    task.status = "done";
    task.completedAt = now;
  }
  task.updated = now;
  record(data, task, actor, action, note, now, options.emit !== false);
  return task;
}
function stageDeadline(data, task) {
  const state = task.lifecycle;
  if (!state || state.stage === "closed") return null;
  const policy = policyFor(data, task), key = { assigned: "accept", evaluation: "accept", working: "work", review: "review", correction: "correction" }[state.stage];
  const started = { assigned: state.assignedAt, evaluation: state.assignedAt, working: state.workStartedAt, review: state.submittedAt, correction: state.correctionAt }[state.stage];
  if (!key || !Number.isFinite(started)) return null;
  return { stage: key, startedAt: started, originalDueAt: started + Number(policy.hours[key]) * 36e5, dueAt: state.extensions?.[state.cycle] || started + Number(policy.hours[key]) * 36e5, policyVersion: policy.id, clock: policy.clock };
}
function scanEscalations(data, now = Date.now()) {
  const operations = ensureOperations(data);
  let created = 0;
  for (const task of data.tasks) {
    if (task.archived) continue;
    const state = task.lifecycle;
    if (!state) continue;
    const deadline = stageDeadline(data, task), policy = policyFor(data, task);
    for (const previous of operations.escalations.filter((e) => e.taskId === task.id && e.state === "open")) if (!deadline || previous.cycle !== state.cycle) {
      previous.state = "resolved";
      previous.resolvedAt = now;
    }
    if (!deadline || deadline.dueAt >= now) continue;
    const key = `sla:${task.id}:${state.cycle}:${deadline.stage}`;
    if (operations.escalations.some((e) => e.id === key)) continue;
    operations.escalations.push({ id: key, taskId: task.id, cycle: state.cycle, stage: deadline.stage, recipient: policy.coordinatorId, unit: taskUnit(data, task), originalDueAt: deadline.originalDueAt, dueAt: deadline.dueAt, createdAt: now, state: "open", policyVersion: policy.id, reason: task.waiting?.reason || "", reasonSource: task.waiting?.reason ? "A\u015F\u0131m an\u0131ndaki bekleme beyan\u0131" : "Neden kaydedilmedi" });
    created++;
  }
  return created;
}
var advanceLifecycle = (data, ...args) => transaction(data, () => advance(data, ...args));
function deliverNotifications(data, { failIds = [] } = {}, now = Date.now()) {
  const operations = ensureOperations(data);
  let sent = 0;
  for (const notice2 of operations.outbox.filter((n) => n.state === "queued")) {
    if (failIds.includes(notice2.recipient) || member(data, notice2.recipient)?.status !== "active") {
      notice2.state = "failed";
      notice2.error = "Al\u0131c\u0131 veya uygulama i\xE7i kay\u0131t do\u011Frulanamad\u0131.";
      continue;
    }
    const task = data.tasks.find((t) => t.id === notice2.taskId);
    if (!task) {
      notice2.state = "failed";
      notice2.error = "G\xF6rev bulunamad\u0131.";
      continue;
    }
    if (!mayReadTask(task, data.projects.find((p) => p.id === task.project), member(data, notice2.recipient))) {
      notice2.state = "failed";
      notice2.error = "Al\u0131c\u0131n\u0131n g\xFCncel g\xF6rev eri\u015Fimi do\u011Frulanamad\u0131.";
      continue;
    }
    if (!data.notifs.some((n) => n.id === notice2.id)) data.notifs.unshift({ id: notice2.id, task: task.id, project: task.project, recipient: notice2.recipient, by: null, type: "update", text: "G\xF6rev g\xFCncellendi", snippet: "Ayr\u0131nt\u0131 ve i\u015Flem ge\xE7mi\u015Fini inceleyin.", at: now, read: false });
    notice2.state = "sent";
    notice2.sentAt = now;
    notice2.error = "";
    sent++;
  }
  return sent;
}

// isler/gr8r/src/features/operations-management.mjs
function managementReport(tasks, events = [], now = Date.now()) {
  const submitted = tasks.filter((t) => t.lifecycle?.submissions?.length), returns = tasks.filter((t) => t.lifecycle?.events?.some((e) => e.action === "return")), review = tasks.filter((t) => taskStage(t) === "review" && Number.isFinite(t.lifecycle?.submittedAt));
  const timed = submitted.filter((t) => dueTime(t) !== null), onTime = timed.filter((t) => t.lifecycle.submissions.at(-1).at <= dueTime(t));
  const minutes = review.map((t) => Math.max(0, now - t.lifecycle.submittedAt) / 6e4), reasons = /* @__PURE__ */ new Map();
  for (const e of events) {
    const t = tasks.find((t2) => t2.id === e.taskId);
    if (!t) continue;
    const reason = e.reason || "Neden kaydedilmedi";
    reasons.set(reason, (reasons.get(reason) || 0) + 1);
  }
  return { cohort: tasks.length, delivered: submitted.length, corrections: returns.length, correctionRate: submitted.length ? Math.round(returns.length / submitted.length * 100) : null, reviewCount: review.length, averageReviewMinutes: minutes.length ? Math.round(minutes.reduce((a, b) => a + b, 0) / minutes.length) : null, onTime: onTime.length, timed: timed.length, onTimeRate: timed.length ? Math.round(onTime.length / timed.length * 100) : null, unknownDeadline: submitted.length - timed.length, reasons: [...reasons].map(([reason, count]) => ({ reason, count })), stages: ["accept", "work", "review", "correction"].map((stage) => ({ stage, count: events.filter((e) => e.stage === stage && tasks.some((t) => t.id === e.taskId)).length })) };
}
var DRAFT_FIELDS = Object.freeze(["title", "desc", "due", "priority", "start", "labels"]);

// isler/gr8r/src/features/operations-pilot.mjs
var BRANCH_TEMPLATES = Object.freeze({ opening: { name: "\u015Eube a\xE7\u0131l\u0131\u015F kontrol\xFC", period: "day", items: ["Ekip ve alan haz\u0131r", "Ekipman kontrol\xFC yap\u0131ld\u0131", "A\xE7\u0131l\u0131\u015F kan\u0131t\u0131 kaydedildi"] }, closing: { name: "\u015Eube kapan\u0131\u015F kontrol\xFC", period: "day", items: ["G\xFCnl\xFCk kay\u0131tlar kontrol edildi", "G\xFCvenlik ve ekipman kapat\u0131ld\u0131", "Kapan\u0131\u015F kan\u0131t\u0131 kaydedildi"] }, weekly: { name: "Haftal\u0131k \u015Fube kontrol\xFC", period: "week", items: ["Kalite ve m\xFC\u015Fteri kay\u0131tlar\u0131 incelendi", "Finans a\xE7\u0131klar\u0131 bildirildi", "Aksiyonlar ve kan\u0131tlar kaydedildi"] } });

// isler/gr8r/src/features/workflow-engine.mjs
var FLOW_PLANS = {
  legal: { name: "Hukuk ve s\xF6zle\u015Fme incelemesi", module: "legal", steps: [
    ["S\xF6zle\u015Fme ve kaynak belgeleri incele", "hq", "FRA-02", "human"],
    ["Hukuki de\u011Ferlendirme ve g\xFCncel kan\u0131t\u0131 teslim et", "hq", "FRA-02", "human"],
    ["Ba\u011F\u0131ms\u0131z y\xF6netici karar\u0131n\u0131 ve kapan\u0131\u015F\u0131 kaydet", "hq", "FRA-04", "human"]
  ] },
  franchise: { name: "Franchise ba\u015Fvurusu", module: "franchise", steps: [
    ["Ba\u015Fvuruyu s\u0131n\u0131fland\u0131r ve evraklar\u0131 incele", "franchise", "FRA-01", "agent"],
    ["Eksik evraklar\u0131 tamamla ve \xF6n g\xF6r\xFC\u015Fmeyi kaydet", "franchise", "FRA-01", "human"],
    ["Finans yeterlili\u011Fini ve tahsilat kan\u0131t\u0131n\u0131 incele", "finance", "FIN-02", "human"],
    ["S\xF6zle\u015Fme maddelerini ve imza kan\u0131t\u0131n\u0131 kontrol et", "hq", "FRA-02", "human"],
    ["Koordinat\xF6r karar\u0131n\u0131 ve a\xE7\u0131l\u0131\u015F ko\u015Fullar\u0131n\u0131 kaydet", "hq", "FRA-04", "human"],
    ["\u015Eube a\xE7\u0131l\u0131\u015F teslimini do\u011Frula", "branch", "FRA-03", "human"]
  ] },
  hr: { name: "\u0130K i\u015Fe giri\u015F ve yetki", module: "hr", steps: [
    ["Personel ve evrak kontrol\xFC haz\u0131rla", "hr", "HR-01", "agent"],
    ["\u0130\u015Fe giri\u015F bilgilerini ve rol\xFC do\u011Frula", "hr", "HR-01", "human"],
    ["Birim ve eri\u015Fim onay\u0131n\u0131 kaydet", "hq", "HR-01", "human"],
    ["E\u011Fitim ve yeterlilik teslimini kaydet", "branch", "HR-02", "human"]
  ] },
  finance: { name: "Finans belge ve mutabakat", module: "finance", steps: [
    ["Finans belgesini ve a\xE7\u0131k kalemleri incele", "finance", "FIN-02", "agent"],
    ["Mutabakat kan\u0131t\u0131n\u0131 tamamla", "finance", "FIN-03", "human"],
    ["Finans kontrol karar\u0131n\u0131 kaydet", "hq", "FIN-04", "human"]
  ] },
  sales: { name: "Sat\u0131\u015F f\u0131rsat\u0131 ve teklif", module: "saha-satis", steps: [
    ["F\u0131rsat\u0131 ve m\xFCkerrer m\xFC\u015Fteri kayd\u0131n\u0131 incele", "sales", "SALE-02", "agent"],
    ["M\xFC\u015Fteri g\xF6r\xFC\u015Fmesini ve teklifi kaydet", "sales", "SALE-01", "human"],
    ["Teklifin finans ko\u015Fullar\u0131n\u0131 do\u011Frula", "finance", "FIN-02", "human"],
    ["Sat\u0131\u015F sonucunu ve sonraki temas\u0131 kaydet", "sales", "SALE-01", "human"]
  ] },
  complaints: { name: "M\xFC\u015Fteri \u015Fik\xE2yeti ve \xE7\xF6z\xFCm", module: "complaints", steps: [
    ["\u015Eik\xE2yeti s\u0131n\u0131fland\u0131r ve \xE7\xF6z\xFCm \xF6nerisini haz\u0131rla", "complaints", "COM-01", "agent"],
    ["M\xFC\u015Fteri temas\u0131n\u0131 ve \xE7\xF6z\xFCm kan\u0131t\u0131n\u0131 kaydet", "complaints", "COM-02", "human"],
    ["\u015Eube \xE7\xF6z\xFCm\xFCn\xFC ve kalite kontrol\xFCn\xFC tamamla", "branch", "COM-02", "human"]
  ] },
  marketing: { name: "Pazarlama i\xE7erik ve yay\u0131n haz\u0131rl\u0131\u011F\u0131", module: "marketing", steps: [
    ["\u0130\xE7erik ve kanal plan\u0131 tasla\u011F\u0131n\u0131 haz\u0131rla", "marketing", "SEO-03", "agent"],
    ["\u0130\xE7erik ve kaynaklar\u0131 do\u011Frula", "marketing", "SEO-02", "human"],
    ["Yay\u0131n haz\u0131rl\u0131\u011F\u0131 onay\u0131n\u0131 kaydet", "hq", "SEO-03", "human"]
  ] }
};
var isFlowTask = (task) => {
  const meta = task?.workflowMeta, run2 = meta?.run, plan = FLOW_PLANS[run2?.plan];
  return meta?.managed === true && !!plan && Number.isInteger(meta.step) && meta.step >= 0 && meta.step < plan.steps.length && Number.isInteger(meta.version) && meta.version > 0 && Array.isArray(run2.owners) && run2.owners.length === plan.steps.length && Array.isArray(run2.observers) && typeof run2.id === "string" && typeof run2.key === "string" && typeof run2.sourceRef === "string";
};
var manager = (person2) => person2?.status === "active" && ["Owner", "Admin"].includes(person2.role);
var writable = (person2) => person2?.status === "active" && person2.role !== "Guest";
var person = (data, id2) => data.members.find((p) => p.id === id2);
var fail2 = (message) => {
  throw new Error(message);
};
var bounded = (value, max, label2) => {
  const text = String(value || "").trim();
  if (!text || text.length > max) fail2(`${label2} 1\u2013${max} karakter olmal\u0131.`);
  return text;
};
function context(data, actor) {
  const current = person(data, actor);
  if (!writable(current)) fail2("Bu i\u015Flem i\xE7in aktif bir \xE7al\u0131\u015Fan hesab\u0131 gerekli.");
  return current;
}
function canProject(data, task, actor) {
  const p = data.projects.find((p2) => p2.id === task.project && !p2.archived);
  return !!p && (manager(person(data, actor)) || !p.private || p.members.includes(actor) || task.assignee === actor || task.reviewerId === actor || task.observers?.includes(actor));
}
function flowVisible(data, task, actor) {
  if (person(data, actor)?.status !== "active") return false;
  if (!isFlowTask(task) || task.archived || !canProject(data, task, actor)) return false;
  return manager(person(data, actor)) || task.assignee === actor || task.reviewerId === actor || task.observers?.includes(actor);
}
function flowActions(data, task, actor) {
  if (!flowVisible(data, task, actor) || !writable(person(data, actor))) return [];
  if (task.workflowMeta.blocked) return [];
  if (task.status === "todo" && task.assignee === actor) return ["accept"];
  if (task.status === "progress" && task.assignee === actor) return task.workflowMeta.execution === "agent" ? task.workflowMeta.error ? ["retry"] : ["agentResult", "agentError"] : ["submit"];
  if (task.status === "review" && task.reviewerId === actor && canReview(data, task, actor)) return evidenceCurrent(task) ? ["approve", "return"] : ["return"];
  return [];
}
function emit(data, task, actor, verb, now, note = "") {
  const id2 = `flow-${task.id}-${task.workflowMeta.version}-${verb}`;
  const entry = { id: id2, by: actor, verb, task: task.id, project: task.project, at: now, extra: note };
  data.activity.unshift(entry);
  task.workflowHistory ||= [];
  task.workflowHistory.push({ ...entry });
  const recipients = /* @__PURE__ */ new Set([task.assignee, task.reviewerId, ...task.observers || []]);
  for (const recipient of recipients) {
    if (!recipient || recipient === actor || person(data, recipient)?.status !== "active") continue;
    const operations = ensureOperations(data), noticeId = `${id2}-${recipient}`;
    if (!operations.outbox.some((n) => n.id === noticeId)) operations.outbox.push({ id: noticeId, eventId: id2, taskId: task.id, recipient, channel: "in-app", state: "queued", createdAt: now, sentAt: null, seenAt: null, error: "" });
  }
  deliverNotifications(data, { failIds: data.taskOperations.deliveryFailIds || [] }, now);
  task.updated = now;
}
function projectFor(data, run2, owner, reviewer, observers, now) {
  const base = `${run2.id}-unit-${owner.team || "hq"}`;
  let project2 = data.projects.find((p) => !p.archived && (p.id === base || p.id.startsWith(base + "-")) && p.team === owner.team);
  const id2 = data.projects.some((p) => p.id === base) ? `${base}-${globalThis.crypto.randomUUID().slice(0, 8)}` : base;
  if (!project2) {
    project2 = {
      id: id2,
      key: "AKS",
      name: `${data.teams.find((t) => t.id === owner.team)?.name || "Ortak"} i\u015F ak\u0131\u015Flar\u0131`,
      desc: "Birimler aras\u0131 i\u015F ve teslim takibi",
      team: owner.team,
      lead: reviewer.id,
      members: [],
      private: true,
      access: "private",
      icon: "workflow",
      color: "teal",
      status: "active",
      milestones: [],
      last: now
    };
    data.projects.push(project2);
    data.projOrder.push(id2);
  }
  project2.members = [.../* @__PURE__ */ new Set([...project2.members, owner.id, reviewer.id, ...observers])];
  return project2;
}
function makeStep(data, run2, index, actor, now) {
  const plan = FLOW_PLANS[run2.plan], [title2, unit2, agentId, execution] = plan.steps[index];
  const owner = person(data, run2.owners[index]), reviewer = person(data, run2.reviewer);
  if (!writable(owner) || !writable(reviewer) || owner.id === reviewer.id) fail2("S\u0131radaki sorumlu ve ba\u011F\u0131ms\u0131z onaylay\u0131c\u0131 aktif olmal\u0131.");
  const id2 = `${run2.id}-step-${index}`;
  if (data.tasks.some((t) => t.id === id2)) fail2("Bu ak\u0131\u015F ad\u0131m\u0131 zaten olu\u015Fturulmu\u015F.");
  const observers = [...new Set([...run2.observers, ...run2.owners.slice(0, index)].filter((id3) => writable(person(data, id3))))];
  const project2 = projectFor(data, run2, owner, reviewer, observers, now);
  const due = new Date(now + 2 * 864e5).toISOString().slice(0, 10);
  const task = {
    id: id2,
    key: `AKS-${data.tasks.filter(isFlowTask).length + 1}`,
    project: project2.id,
    title: title2,
    desc: run2.summary,
    status: "todo",
    priority: "high",
    assignee: owner.id,
    creator: actor,
    due,
    dueTime: "18:00",
    start: new Date(now).toISOString().slice(0, 10),
    labels: [],
    subtasks: [],
    attachments: [],
    deps: [],
    helpers: [],
    participants: [],
    observers,
    observerIds: observers,
    estimate: null,
    recur: null,
    fav: false,
    order: data.tasks.length + 1,
    created: now,
    updated: now,
    agentId,
    sourceType: index ? plan.steps[index - 1][3] === "agent" ? "agent" : "workflow" : run2.origin,
    sourceId: index ? `${run2.id}-step-${index - 1}` : run2.sourceRef,
    sourceUnitId: index ? plan.steps[index - 1][1] : unit2,
    targetUnitId: unit2,
    reviewerId: reviewer.id,
    workflow: run2.plan,
    workflowStage: "assigned",
    nextAssigneeId: run2.owners[index + 1] || null,
    workflowMeta: { managed: true, version: 1, execution, run: globalThis.structuredClone(run2), step: index, error: "", blocked: "" }
  };
  data.tasks.push(task);
  ensureLifecycle(data, task, now);
  emit(data, task, actor, "G\xF6revi atad\u0131", now, `${run2.sourceRef} \xB7 ${index + 1}/${plan.steps.length} \xB7 ${owner.name}`);
  return task;
}
function startFlow(data, { plan: planId, sourceRef, summary: summary2, origin = "human", owners, reviewer, observers = [] }, actor, now = Date.now()) {
  if (!manager(context(data, actor))) fail2("Ak\u0131\u015F ba\u015Flatma yetkisi y\xF6neticide.");
  const plan = FLOW_PLANS[planId];
  if (!plan) fail2("\u0130\u015F ak\u0131\u015F\u0131 bulunamad\u0131.");
  sourceRef = bounded(sourceRef, 120, "Kaynak kay\u0131t numaras\u0131");
  summary2 = bounded(summary2, 2e3, "Talimat");
  if (!["human", "agent", "module"].includes(origin)) fail2("Ge\xE7ersiz g\xF6rev kayna\u011F\u0131.");
  if (!Array.isArray(owners) || owners.length !== plan.steps.length || owners.some((id2) => !writable(person(data, id2)))) fail2("Her ad\u0131m i\xE7in aktif sorumlu gerekli.");
  if (!writable(person(data, reviewer)) || owners.includes(reviewer)) fail2("Onaylay\u0131c\u0131 ad\u0131m sorumlular\u0131ndan farkl\u0131 olmal\u0131.");
  const reviewerPerson = person(data, reviewer), reviewerContext = operatingContext(data, reviewer);
  if (!manager(reviewerPerson) && !(plan.steps.every((step) => reviewerContext.units.includes(step[1])) && ["branch", "department", "coordinator"].includes(reviewerContext.role))) fail2("Ak\u0131\u015F i\xE7in yetkili ve ba\u011F\u0131ms\u0131z y\xF6netici onaylay\u0131c\u0131 gerekli.");
  if (!Array.isArray(observers) || observers.some((id2) => !writable(person(data, id2)))) fail2("G\xF6zlemci aktif bir \xE7al\u0131\u015Fan olmal\u0131.");
  const key = `${planId}:${sourceRef.toLocaleLowerCase("tr-TR")}`;
  const existing = data.tasks.find((t) => isFlowTask(t) && t.workflowMeta.run.key === key);
  if (existing) return { task: existing, duplicate: true };
  const run2 = { id: `wf-${globalThis.crypto.randomUUID()}`, key, plan: planId, sourceRef, summary: summary2, origin, owners: [...owners], reviewer, observers: [...observers], startedAt: now };
  return { task: makeStep(data, run2, 0, actor, now), duplicate: false };
}
function advanceFlow(data, taskId, action, { note = "", version } = {}, actor, now = Date.now()) {
  context(data, actor);
  const task = data.tasks.find((t) => t.id === taskId);
  if (!isFlowTask(task) || !flowVisible(data, task, actor)) fail2("G\xF6rev bulunamad\u0131 veya eri\u015Fiminiz yok.");
  if (version !== task.workflowMeta.version) fail2("G\xF6rev g\xFCncellendi. G\xFCncel durumu a\xE7\u0131p tekrar deneyin.");
  if (!flowActions(data, task, actor).includes(action)) fail2("Bu i\u015Flem bu kullan\u0131c\u0131 veya g\xF6rev durumu i\xE7in uygun de\u011Fil.");
  if (action !== "accept" && action !== "retry") note = bounded(note, 4e3, "Sonu\xE7 veya gerek\xE7e");
  const meta = task.workflowMeta, run2 = meta.run;
  const nextIndex = meta.step + 1;
  if (action === "approve" && FLOW_PLANS[run2.plan].steps[nextIndex]) {
    const nextOwner = person(data, run2.owners[nextIndex]), reviewer = person(data, run2.reviewer);
    if (!writable(nextOwner) || !writable(reviewer) || nextOwner.id === reviewer.id) fail2("S\u0131radaki sorumlu pasif veya onaylay\u0131c\u0131yla ayn\u0131. \xD6nce \u0130K atamas\u0131n\u0131 d\xFCzeltin.");
    if (data.tasks.some((t) => t.id === `${run2.id}-step-${nextIndex}`)) fail2("S\u0131radaki g\xF6rev zaten olu\u015Fturuldu.");
  }
  if (["accept", "submit", "agentResult", "return", "approve"].includes(action)) {
    ensureLifecycle(data, task, now);
    advanceLifecycle(data, taskId, action === "agentResult" ? "submit" : action, { version: task.lifecycle.version, note, online: true }, actor, now, { emit: false });
  }
  meta.version++;
  if (action === "accept") {
    task.status = "progress";
    task.workflowStage = "progress";
    meta.acceptedAt = now;
  }
  if (action === "submit" || action === "agentResult") {
    task.status = "review";
    task.workflowStage = "review";
    meta.result = note;
    meta.submittedAt = now;
    if (action === "agentResult") meta.agentResult = { agentId: task.agentId, text: note, at: now, simulated: true };
  }
  if (action === "agentError") {
    meta.error = note;
    task.workflowStage = "progress";
  }
  if (action === "retry") {
    meta.error = "";
    meta.attempts = (meta.attempts || 1) + 1;
  }
  if (action === "return") {
    task.status = "progress";
    task.workflowStage = "correction";
    meta.returnReason = note;
  }
  if (action === "approve") {
    task.status = "done";
    task.workflowStage = "done";
    task.completedAt = now;
    meta.approvedAt = now;
    meta.approvedBy = actor;
  }
  const verbs = { accept: "G\xF6revi kabul etti", submit: "Teslimi onaya g\xF6nderdi", agentResult: "Ajan sonucunu onaya g\xF6nderdi", agentError: "Ajan hatas\u0131n\u0131 kaydetti", retry: "Ajan i\u015Fini yeniden denedi", return: "Revizyon istedi", approve: "Teslimi onaylad\u0131" };
  emit(data, task, actor, verbs[action], now, note);
  let next = null;
  if (action === "approve" && FLOW_PLANS[run2.plan].steps[nextIndex]) {
    next = makeStep(data, run2, nextIndex, actor, now);
    task.nextTaskId = next.id;
    task.handoffReason = note;
    emit(data, task, actor, "Sonraki sorumluya devretti", now, `${person(data, next.assignee).name} \xB7 ${next.key}`);
  }
  return { task, next };
}

// isler/alt2/operations-center-core.mjs
var SOURCES = { reviews: { label: "Google yorum", unit: "reviews", agent: "REV-01" }, sales: { label: "Sat\u0131\u015F", unit: "sales", agent: "SALE-02" }, complaints: { label: "\u015Eik\xE2yet", unit: "complaints", agent: "COM-01" }, finance: { label: "Finans", unit: "finance", agent: "FIN-02" }, franchise: { label: "Franchise", unit: "franchise", agent: "FRA-01" }, hr: { label: "\u0130K", unit: "hr", agent: "HR-01" }, legal: { label: "Hukuk", unit: "hq", agent: "FRA-02" }, marketing: { label: "Pazarlama", unit: "marketing", agent: "SEO-03" }, branch: { label: "\u015Eube operasyonu", unit: "branch", agent: "OPS-01" } };
var centerState = (d) => d.taskOperations?.smartCenter || { cases: [], schedules: [], decisions: [] };
var mutable = (d) => {
  const ops = ensureOperations(d);
  return ops.smartCenter ||= { cases: [], schedules: [], decisions: [] };
};
var member2 = (d, id2) => d.members.find((p) => p.id === id2);
var active2 = (p) => p?.status === "active" && p.role !== "Guest";
var admin = (d, id2) => active2(member2(d, id2)) && ["Owner", "Admin"].includes(member2(d, id2).role);
var manager2 = (d, id2) => active2(member2(d, id2)) && operatingContext(d, id2).role !== "employee";
var coordinator = (d, id2) => active2(member2(d, id2)) && operatingContext(d, id2).role === "coordinator";
var teams = (p) => p.demoTeams || [p.team];
var uid = (prefix) => prefix + "-" + crypto.randomUUID();
var fail3 = (m) => {
  throw Error(m);
};
var project = (d, t) => d.projects.find((p) => p.id === t.project);
var readable = (d, t, actor) => !!t && !t.archived && !project(d, t)?.archived && mayReadTask(t, project(d, t), member2(d, actor));
var canUnit = (d, actor, unit2) => admin(d, actor) || coordinator(d, actor) || manager2(d, actor) && operatingContext(d, actor).units.includes(unit2);
var authority = (d, actor) => admin(d, actor) ? actor : d.members.find((p) => admin(d, p.id) && p.role === "Admin")?.id || d.members.find((p) => admin(d, p.id))?.id;
var reviewerFor = (d, owners) => d.members.filter((p) => admin(d, p.id) && !owners.includes(p.id)).sort((a, b) => Number(b.role === "Admin") - Number(a.role === "Admin") || a.id.localeCompare(b.id))[0]?.id;
var unitName = (d, id2) => d.teams.find((t) => t.id === id2)?.name || id2;
function visibleTasks(d, actor) {
  const ctx = operatingContext(d, actor), base = scopedTasks(d, actor, { scope: ctx.scope });
  if (!coordinator(d, actor)) return base;
  return d.tasks.filter((t) => readable(d, t, actor) && (base.includes(t) || flowVisible(d, t, actor) || t.operationCaseId && t.observers?.includes(actor)));
}
function rankOwners(d, unit2, excluded = []) {
  return d.members.filter((p) => active2(p) && teams(p).includes(unit2) && !excluded.includes(p.id)).map((p) => {
    const tasks = d.tasks.filter((t) => t.assignee === p.id && !t.archived && taskStage(t) !== "closed");
    const cap = d.taskOperations?.capacity?.[p.id], minutes = tasks.reduce((n, t) => n + Math.max(0, Number(t.estimateMinutes) || 0), 0);
    return { id: p.id, name: p.name, count: tasks.length, minutes, availability: cap?.availability || "Bilinmiyor", remaining: Number.isFinite(cap?.minutes) ? Math.max(0, cap.minutes - minutes) : null, supervisor: manager2(d, p.id) };
  }).filter((x) => x.availability !== "\u0130zinli").sort((a, b) => Number(a.availability === "S\u0131n\u0131rl\u0131") - Number(b.availability === "S\u0131n\u0131rl\u0131") || Number(a.remaining === 0) - Number(b.remaining === 0) || a.count - b.count || a.minutes - b.minutes || Number(b.supervisor) - Number(a.supervisor) || a.id.localeCompare(b.id));
}
function routePlan(d, source, branch) {
  const plan = FLOW_PLANS[source], unit2 = SOURCES[source].unit === "branch" ? branch : SOURCES[source].unit;
  const targetUnits = plan ? plan.steps.map((step) => step[1] === "branch" ? branch : step[1]) : [unit2];
  const candidates = d.members.filter((p) => admin(d, p.id));
  for (const reviewer of candidates) {
    const owners = targetUnits.map((u) => rankOwners(d, u, [reviewer.id])[0]?.id);
    if (owners.every(Boolean)) return { owners, reviewer: reviewer.id, targetUnits };
  }
  fail3("Aktif sorumlu ve ba\u011F\u0131ms\u0131z y\xF6netici e\u015Flemesi bulunamad\u0131.");
}
function makeTask(d, { id: id2, title: title2, unit: unit2, owner, reviewer, actor, source, sourceRef, priority, due, now, observers = [], description, recurrenceKey }) {
  const p = d.projects.find((p2) => p2.team === unit2 && !p2.archived && (!p2.private || p2.members?.includes(owner) || admin(d, actor)));
  if (!p) fail3("Yetkili birim projesi bulunamad\u0131.");
  const existing = d.tasks.find((t2) => t2.id === id2);
  if (existing) return existing;
  const prefix = p.key + "-", max = Math.max(p.seq || 200, ...d.tasks.filter((t2) => t2.key?.startsWith(prefix)).map((t2) => Number(t2.key.slice(prefix.length))).filter(Number.isSafeInteger));
  const t = { id: id2, key: prefix + (max + 1), title: title2, project: p.id, creator: actor, assignee: owner, reviewerId: reviewer, status: "todo", workKind: "operation", priority, sourceType: "agent", sourceId: sourceRef, agentId: SOURCES[source]?.agent || "OPS-01", targetUnitId: unit2, desc: description, due, created: now, updated: now, labels: [], subtasks: [], attachments: [], deps: [], helpers: [], participants: [], observers, order: now, recurrenceKey };
  if (!canReview(d, t, reviewer)) fail3("Ba\u011F\u0131ms\u0131z yetkili y\xF6netici gerekli.");
  ensureLifecycle(d, t, now);
  d.tasks.push(t);
  if (!d.notifs.some((n) => n.id === "center-" + id2)) d.notifs.unshift({ id: "center-" + id2, task: id2, project: p.id, recipient: owner, by: actor, type: "assign", text: "size g\xF6rev atad\u0131", snippet: "Ak\u0131ll\u0131 Operasyon Merkezi", at: now, read: false });
  return t;
}
function intake(d, actor, { source, reference, branch = "branch", priority = "medium" }, now = Date.now()) {
  if (!SOURCES[source] || !["low", "medium", "high", "urgent"].includes(priority)) fail3("Ge\xE7erli kaynak ve \xF6ncelik gerekli.");
  if (!d.teams.some((t) => t.id === branch && t.kind === "branch")) fail3("Ge\xE7erli \u015Fube gerekli.");
  const unit2 = SOURCES[source].unit === "branch" ? branch : SOURCES[source].unit;
  if (!canUnit(d, actor, unit2)) fail3("Bu kaynak i\xE7in y\xF6netim yetkisi gerekli.");
  if (!/^[a-zA-Z0-9_-]{3,80}$/.test(reference)) fail3("Kaynak numaras\u0131 3\u201380 harf, rakam veya tire olmal\u0131.");
  const state = mutable(d), key = source + ":" + reference.toLowerCase();
  const prior = state.cases.find((c) => c.key === key);
  if (prior) return { record: prior, duplicate: true };
  const route = routePlan(d, source, branch), managerId = authority(d, actor);
  if (!managerId) fail3("Otomatik atama i\xE7in yetkili y\xF6netici e\u015Flemesi gerekli.");
  const record2 = { id: uid("ops"), key, source, reference, unit: unit2, branch, priority, initiator: actor, authority: managerId, owners: route.owners, reviewer: route.reviewer, targetUnits: route.targetUnits, createdAt: now };
  const observers = [...new Set(["demo-volkan", actor].filter((id2) => active2(member2(d, id2)) && !route.owners.includes(id2) && id2 !== route.reviewer))];
  let task;
  if (FLOW_PLANS[source]) {
    const result = startFlow(d, { plan: source, sourceRef: reference, summary: SOURCES[source].label + " \xB7 sentetik ajan kayd\u0131 " + reference, origin: "agent", owners: route.owners, reviewer: route.reviewer, observers }, managerId, now);
    task = result.task;
    record2.runId = task.workflowMeta.run.id;
    if (result.duplicate) record2.existing = true;
    else {
      task.creator = actor;
      task.priority = priority;
      task.operationCaseId = record2.id;
      task.workflowMeta.run.operationCaseId = record2.id;
      task.workflowMeta.run.branch = branch;
      const entry = d.activity.find((e) => e.task === task.id);
      if (entry) {
        entry.by = actor;
        entry.extra = (entry.extra || "") + " \xB7 Demo otomatik atama yetkisi: " + managerId;
      }
    }
  } else task = makeTask(d, { id: uid("ops-task"), title: SOURCES[source].label + " kayd\u0131n\u0131 incele", unit: unit2, owner: route.owners[0], reviewer: route.reviewer, actor: managerId, source, sourceRef: reference, priority, due: istanbulDay(now + 864e5), now, observers, description: "Sentetik ajan kayd\u0131; kan\u0131t ve ba\u011F\u0131ms\u0131z onay gerekli." });
  task.operationCaseId = record2.id;
  record2.taskId = task.id;
  state.cases.push(record2);
  return { record: record2, duplicate: false };
}
function caseTasks(d, c) {
  return d.tasks.filter((t) => t.id === c.taskId || c.runId && t.workflowMeta?.run?.id === c.runId);
}
function caseStatus(d, c) {
  const ts = caseTasks(d, c);
  if (ts.some((t) => t.workflowMeta?.error || t.workflowMeta?.blocked)) return "Engel";
  if (ts.length && ts.every((t) => taskStage(t) === "closed") && (!c.runId || ts.length === FLOW_PLANS[c.source].steps.length)) return "Kapand\u0131";
  if (ts.some((t) => taskStage(t) === "review")) return "Onay bekliyor";
  return "A\xE7\u0131k";
}
function visibleCases(d, actor) {
  return centerState(d).cases.filter((c) => admin(d, actor) || coordinator(d, actor) || caseTasks(d, c).some((t) => readable(d, t, actor) && visibleTasks(d, actor).includes(t)) || manager2(d, actor) && operatingContext(d, actor).units.includes(c.unit));
}
function createSchedule(d, actor, { unit: unit2, frequency, title: title2 }, now = Date.now()) {
  if (!manager2(d, actor) || coordinator(d, actor) || !canUnit(d, actor, unit2) || !d.teams.some((t) => t.id === unit2)) fail3("Periyodik plan i\xE7in birim y\xF6neticisi gerekli.");
  if (!["daily", "weekly", "monthly"].includes(frequency) || !String(title2).trim() || String(title2).length > 100) fail3("Ge\xE7erli periyot ve ba\u015Fl\u0131k gerekli.");
  const owner = rankOwners(d, unit2, [actor])[0]?.id || rankOwners(d, unit2)[0]?.id, reviewer = reviewerFor(d, [owner]);
  if (!owner || !reviewer) fail3("Aktif sorumlu ve ba\u011F\u0131ms\u0131z y\xF6netici gerekli.");
  const state = mutable(d), record2 = { id: uid("schedule"), unit: unit2, frequency, title: String(title2).trim(), owner, reviewer, by: actor, createdAt: now, active: true };
  state.schedules.push(record2);
  return record2;
}
function periodInfo(frequency, now) {
  const day = istanbulDay(now), date = /* @__PURE__ */ new Date(day + "T12:00:00+03:00");
  if (frequency === "weekly") date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 6) % 7);
  if (frequency === "monthly") date.setUTCDate(1);
  const start = istanbulDay(date), end = new Date(date);
  if (frequency === "weekly") end.setUTCDate(end.getUTCDate() + 6);
  if (frequency === "monthly") end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { start, end: istanbulDay(end), at: Date.parse(start + "T00:00:00+03:00") };
}
function scanCenter(d, actor, now = Date.now()) {
  if (!manager2(d, actor)) fail3("Tarama i\xE7in y\xF6netici gerekli.");
  const state = mutable(d);
  let generated = 0, reminders = 0;
  for (const plan of state.schedules.filter((x) => x.active && (admin(d, actor) || x.by === actor))) {
    if (!active2(member2(d, plan.owner)) || !active2(member2(d, plan.reviewer))) continue;
    const authorityId = authority(d, plan.by);
    if (!authorityId) continue;
    let cursor = plan.createdAt, created = 0;
    while (cursor <= now && created < 31) {
      const period = periodInfo(plan.frequency, cursor), id2 = plan.id + ":" + period.start;
      if (!d.tasks.some((t) => t.id === id2 || t.recurrenceKey === id2)) {
        makeTask(d, { id: id2, title: plan.title, unit: plan.unit, owner: plan.owner, reviewer: plan.reviewer, actor: authorityId, source: "branch", sourceRef: id2, priority: "medium", due: period.end, now: Math.max(period.at, plan.createdAt), description: "Periyodik kontrol \xB7 " + period.start + " / " + period.end, recurrenceKey: id2 });
        generated++;
        created++;
      }
      cursor = Date.parse(period.end + "T00:00:00+03:00") + 864e5;
    }
  }
  for (const t of d.tasks.filter((t2) => !t2.archived && taskStage(t2) !== "closed" && (admin(d, actor) || managesTask(d, t2, actor)))) {
    const stage = stageDeadline(d, t), due = dueTime(t), stageTime = stage?.dueAt;
    const times = [due, stageTime].filter(Number.isFinite).filter((x) => x > now && x - now <= 24 * 36e5);
    if (!times.length) continue;
    const who = taskStage(t) === "review" ? t.reviewerId : t.assignee;
    if (!active2(member2(d, who))) continue;
    const deadline = Math.min(...times), id2 = "ops-reminder-" + t.id + "-" + (t.lifecycle?.cycle || 0) + "-" + deadline;
    if (d.notifs.some((n) => n.id === id2)) continue;
    d.notifs.unshift({ id: id2, recipient: who, task: t.id, project: t.project, by: null, type: "update", text: "S\xFCre dolmadan i\u015Flem gerekli", snippet: "24 saat i\xE7inde s\xFCre doluyor.", at: now, read: false });
    reminders++;
  }
  const escalations = admin(d, actor) ? scanEscalations(d, now) : 0;
  return { generated, reminders, escalations };
}
function decision(d, actor, taskId, reason, now = Date.now()) {
  if (!coordinator(d, actor) && !admin(d, actor)) fail3("Y\xF6netim karar\u0131 talebi i\xE7in koordinat\xF6r gerekli.");
  const target = d.tasks.find((t2) => t2.id === taskId);
  if (!readable(d, target, actor) || taskStage(target) === "closed") fail3("A\xE7\u0131k ve eri\u015Filebilir g\xF6rev gerekli.");
  if (!String(reason).trim() || String(reason).length > 500) fail3("Karar gerek\xE7esi gerekli.");
  const state = mutable(d), key = target.id + ":" + (target.lifecycle?.cycle || 0);
  const prior = state.decisions.find((x) => x.key === key);
  if (prior) return prior;
  const owner = d.members.find((p) => admin(d, p.id) && p.role === "Admin")?.id, reviewer = reviewerFor(d, [owner]);
  if (!owner || !reviewer) fail3("Y\xF6netim onay zinciri eksik.");
  const t = makeTask(d, { id: uid("decision"), title: "Y\xF6netim karar\u0131 \xB7 " + target.key, unit: "hq", owner, reviewer, actor: authority(d, actor), source: "legal", sourceRef: key, priority: "high", due: istanbulDay(now + 864e5), now, observers: [actor], description: String(reason).trim() });
  const record2 = { id: uid("decision-record"), key, sourceTaskId: target.id, taskId: t.id, by: actor, createdAt: now };
  state.decisions.push(record2);
  return record2;
}
function performance(d, actor, group = "unit", now = Date.now()) {
  const tasks = visibleTasks(d, actor), groups = /* @__PURE__ */ new Map();
  for (const t of tasks) {
    const key = group === "person" ? t.assignee || "unassigned" : taskUnit(d, t) || "unknown";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }
  return [...groups].map(([key, rows]) => ({ key, label: group === "person" ? member2(d, key)?.name || "Atanmam\u0131\u015F" : unitName(d, key), open: rows.filter((t) => taskStage(t) !== "closed").length, closed: rows.filter((t) => taskStage(t) === "closed").length, late: rows.filter((t) => overdue(t, now)).length, ...managementReport(rows, d.taskOperations?.escalations || [], now) }));
}
function agentDraft(d, actor, taskId, result, now = Date.now()) {
  const t = d.tasks.find((t2) => t2.id === taskId);
  if (!readable(d, t, actor) || t.assignee !== actor || taskStage(t) !== "working") fail3("G\xF6revi \xF6nce ilgili sorumlu kabul etmeli.");
  if (t.workflowMeta?.managed && !flowActions(d, t, actor).includes("agentResult")) fail3("Bu ad\u0131m ajan teslimi beklemiyor.");
  if (!result?.text || result.text.length > 3500 || result.mode !== "ai") fail3("Do\u011Frulanm\u0131\u015F YZ \xF6nerisi gerekli.");
  t.operationAiDraft = { text: result.text, mode: "ai", model: result.model, by: actor, at: now, version: t.lifecycle.version };
  t.updated = now;
}
function deliverAgentDraft(d, actor, id2, now = Date.now()) {
  const t = d.tasks.find((t2) => t2.id === id2), draft = t?.operationAiDraft;
  if (!draft || draft.version !== t.lifecycle.version || t.assignee !== actor) fail3("G\xFCncel ajan tasla\u011F\u0131 ve sorumlu gerekli.");
  const note = "YZ \xF6nerisi sorumlu taraf\u0131ndan incelendi: " + draft.text;
  if (t.workflowMeta?.managed) return advanceFlow(d, id2, "agentResult", { note, version: t.workflowMeta.version }, actor, now);
  return advanceLifecycle(d, id2, "submit", { note, version: t.lifecycle.version, online: true }, actor, now);
}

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
  const [room, access, material] = await Promise.all([digest("ototr-alt2-room-v1:" + code), digest("ototr-alt2-access-v1:" + code), digest("ototr-alt2-encryption-v1:" + code)]);
  return { room: hex(room), access: hex(access), key: await crypto.subtle.importKey("raw", material, "AES-GCM", false, ["encrypt", "decrypt"]) };
}

// isler/alt2/operations-center.src.js
var app = document.querySelector("#app");
var storage = "ototr.alt2.feffb11.ototr.isler.public-task-demo.v1";
var session = "ototr.alt2.feffb11.shared-demo.v1";
var bridge = () => window.__alt2Operations;
var root;
var signature;
var actorId;
var tab = "summary";
var summaryFilter = "open";
var notice = "";
var noticeError = false;
var busy = false;
var el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text !== void 0 && text !== null) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
var button = (text, fn, primary = false) => {
  const b = el("button", text, "btn " + (primary ? "btn-primary" : "btn-secondary"));
  b.type = "button";
  if (fn) b.addEventListener("click", fn);
  return b;
};
var native = (text, route, id2) => {
  const b = button(text);
  b.dataset.a = id2 ? "openTask" : "go";
  if (id2) b.dataset.id = id2;
  else b.dataset.r = route;
  return b;
};
var title = (text) => el("h2", text);
var label = (d, id2) => d.members.find((p) => p.id === id2)?.name || id2 || "Atanmam\u0131\u015F";
var unit = (d, id2) => d.teams.find((t) => t.id === id2)?.name || id2;
var role = (d) => operatingContext(d, d.me).role;
var manager3 = (d) => d.members.find((p) => p.id === d.me)?.role !== "Guest" && role(d) !== "employee";
var coord = (d) => role(d) === "coordinator";
var admin2 = (d) => ["Owner", "Admin"].includes(d.members.find((p) => p.id === d.me)?.role);
var opts = (values) => values.map(([v, t]) => {
  const o = el("option", t);
  o.value = v;
  return o;
});
function select(name, values) {
  const s = el("select", null, "input");
  s.name = name;
  s.append(...opts(values));
  return s;
}
function field(name, input2) {
  const l = el("label", name);
  l.append(input2);
  return l;
}
function input(name, placeholder, max = 100) {
  const i = el("input", null, "input");
  i.name = name;
  i.placeholder = placeholder;
  i.maxLength = max;
  i.required = true;
  return i;
}
function paragraph(t) {
  return el("p", t, "alt2-ops-muted");
}
function section(name) {
  const p = el("section", null, "alt2-ops-panel");
  p.append(title(name));
  return p;
}
function run(fn, success) {
  try {
    const result = bridge().mutate(fn);
    notice = typeof success === "function" ? success(result) : success;
    noticeError = false;
    signature = null;
    render();
    return result;
  } catch (e) {
    notice = e.message;
    noticeError = true;
    signature = null;
    render();
    return null;
  }
}
function form(fields, caption, callback) {
  const f = el("form", null, "alt2-ops-form");
  f.append(...fields);
  const s = el("button", caption, "btn btn-primary");
  s.type = "submit";
  f.append(s);
  f.addEventListener("submit", (e) => {
    e.preventDefault();
    e.stopPropagation();
    callback(new FormData(f));
  });
  return f;
}
var table = (headers, rows) => {
  const wrap = el("div", null, "alt2-ops-table");
  const t = el("table");
  const head = el("thead"), tr = el("tr");
  tr.append(...headers.map((h) => el("th", h)));
  head.append(tr);
  const body = el("tbody");
  for (const row of rows) {
    const r = el("tr");
    for (const value of row) {
      const c = el("td");
      if (value instanceof Node) c.append(value);
      else c.textContent = String(value ?? "\u2014");
      r.append(c);
    }
    body.append(r);
  }
  t.append(head, body);
  wrap.append(t);
  return wrap;
};
function taskButton(t) {
  return native((t.key || "") + " \xB7 " + t.title, null, t.id);
}
function taskTable(d, tasks) {
  return table(["G\xF6rev", "Sorumlu", "Durum", "Son tarih"], tasks.map((t) => [taskButton(t), label(d, t.assignee), STAGE_LABELS[taskStage(t)], t.due || "\u2014"]));
}
async function aiRequest(source, priority, phase, step, open) {
  let meta;
  try {
    meta = JSON.parse(localStorage.getItem(session));
  } catch {
  }
  if (!meta?.code) throw Error("Ger\xE7ek YZ \xF6nerisi i\xE7in \xF6nce Cihaz ba\u011Fla \u2192 Ortak demo ba\u015Flat.");
  const keys = await roomKeys(meta.code);
  const response = await fetch(demoSyncConfig.url + "/functions/v1/alt2-operations-ai", { method: "POST", headers: { apikey: demoSyncConfig.publishableKey, "Content-Type": "application/json" }, body: JSON.stringify({ room: keys.room, access: keys.access, requestId: crypto.randomUUID(), source, priority, phase, step, open }), signal: AbortSignal.timeout(25e3) });
  const result = await response.json();
  if (!response.ok || result.mode !== "ai") throw Error(result.error || "YZ yan\u0131t\u0131 do\u011Frulanamad\u0131.");
  return result;
}
async function analyzeCase(record2, actor) {
  if (busy) return;
  busy = true;
  notice = "YZ ajan\u0131 \xF6neri haz\u0131rl\u0131yor\u2026";
  noticeError = false;
  signature = null;
  render();
  try {
    const data = bridge().snapshot(), result = await aiRequest(record2.source, record2.priority, "intake", 0, data.tasks.filter((t) => t.assignee === record2.owners[0] && taskStage(t) !== "closed").length);
    if (bridge().snapshot().me !== actor) throw Error("Rol de\u011Fi\u015Fti; \xF6neri kaydedilmedi.");
    run((d) => {
      const c = centerState(d).cases.find((x) => x.id === record2.id);
      if (!c || !visibleCases(d, d.me).includes(c) || !manager3(d)) throw Error("Ajan kayd\u0131 yetkisi de\u011Fi\u015Fti.");
      c.analysis = { text: result.text, model: result.model, mode: result.mode, at: Date.now(), by: d.me };
    }, "YZ \xF6nerisi ortak demo kayd\u0131na i\u015Flendi.");
  } catch (e) {
    notice = e.message;
    noticeError = true;
  } finally {
    busy = false;
    signature = null;
    render();
  }
}
async function analyzeTask(d, t) {
  if (busy) return;
  busy = true;
  notice = "YZ ajan\u0131 ad\u0131m\u0131 haz\u0131rlan\u0131yor\u2026";
  noticeError = false;
  signature = null;
  render();
  const actor = d.me, version = t.lifecycle.version, source = centerState(d).cases.find((c) => caseTasks(d, c).some((x) => x.id === t.id))?.source || t.workflowMeta?.run?.plan || "branch";
  try {
    const result = await aiRequest(SOURCES[source] ? source : "branch", ["low", "medium", "high", "urgent"].includes(t.priority) ? t.priority : "medium", "agent-step", t.workflowMeta?.step || 0, d.tasks.filter((x) => x.assignee === actor && taskStage(x) !== "closed").length);
    run((data) => {
      if (data.me !== actor || data.tasks.find((x) => x.id === t.id)?.lifecycle?.version !== version) throw Error("G\xF6rev veya rol de\u011Fi\u015Fti; \xF6neri kaydedilmedi.");
      return agentDraft(data, actor, t.id, result);
    }, "Ajan tasla\u011F\u0131 haz\u0131r; sorumlu incelemesinden sonra teslim edilebilir.");
  } catch (e) {
    notice = e.message;
    noticeError = true;
  } finally {
    busy = false;
    signature = null;
    render();
  }
}
function summary(d, tasks) {
  const p = section("Operasyon \xF6zeti"), open = tasks.filter((t) => taskStage(t) !== "closed"), alerts2 = open.filter((t) => overdue(t) || (stageDeadline(d, t)?.dueAt || Infinity) - Date.now() < 864e5);
  const grid = el("div", null, "alt2-ops-kpis");
  for (const [name, value, target] of [["A\xE7\u0131k i\u015Fler", open.length, "open"], ["Onay bekleyen", open.filter((t) => taskStage(t) === "review").length, "review"], ["S\xFCre riski", alerts2.length, "alerts"], ["Ajan kay\u0131tlar\u0131", visibleCases(d, d.me).length, "agents"], ["Y\xF6netim kararlar\u0131", centerState(d).decisions.filter((c) => tasks.some((t) => t.id === c.taskId && taskStage(t) !== "closed")).length, "decisions"], ["Kapand\u0131", tasks.length - open.length, "closed"]]) {
    const b = button("", () => {
      if (["open", "review", "closed"].includes(target)) summaryFilter = target;
      else tab = target;
      signature = null;
      render();
    });
    b.className = "alt2-ops-kpi";
    b.append(el("small", name), el("strong", value));
    grid.append(b);
  }
  p.append(grid);
  if (manager3(d)) p.append(button("S\xFCreleri ve periyodik i\u015Fleri tara", () => run((data) => scanCenter(data, data.me), (r) => `${r.generated} d\xF6nem g\xF6revi, ${r.reminders} uyar\u0131, ${r.escalations} s\xFCre olay\u0131.`)));
  const selection = summaryFilter === "review" ? open.filter((t) => taskStage(t) === "review") : summaryFilter === "closed" ? tasks.filter((t) => taskStage(t) === "closed") : open;
  p.append(paragraph(summaryFilter === "review" ? "Onay bekleyen i\u015Fler" : summaryFilter === "closed" ? "Kapanan i\u015Fler" : "\xD6ncelikli a\xE7\u0131k i\u015Fler"), taskTable(d, [...selection].sort((a, b) => Number(overdue(b)) - Number(overdue(a)) || (a.due || "9999").localeCompare(b.due || "9999"))));
  return p;
}
function agents(d, tasks) {
  const p = section("Ajan kay\u0131tlar\u0131 ve i\u015F ak\u0131\u015Flar\u0131");
  if (manager3(d)) {
    const sources = Object.entries(SOURCES).filter(([id2, s]) => admin2(d) || coord(d) || operatingContext(d, d.me).units.includes(s.unit));
    if (sources.length) {
      const ref = input("reference", "\xD6rn. DEMO-001", 80);
      ref.pattern = "[a-zA-Z0-9_-]{3,80}";
      p.append(form([field("Kaynak", select("source", sources.map(([id2, s]) => [id2, s.label]))), field("Kaynak numaras\u0131", ref), field("\u015Eube", select("branch", d.teams.filter((t) => t.kind === "branch").map((t) => [t.id, t.name]))), field("\xD6ncelik", select("priority", [["medium", "Normal"], ["high", "Y\xFCksek"], ["urgent", "Acil"], ["low", "D\xFC\u015F\xFCk"]]))], "Ajan kayd\u0131 olu\u015Ftur ve ata", (values) => {
        const actor = d.me, r = run((data) => intake(data, actor, Object.fromEntries(values)), (x) => x.duplicate ? "Bu kaynak zaten g\xF6revle ili\u015Fkilendirilmi\u015F." : "G\xF6rev uygun birime y\xF6nlendirildi.");
        if (r && !r.duplicate && localStorage.getItem(session)) void analyzeCase(r.record, actor);
      }));
    }
  }
  const cases = visibleCases(d, d.me);
  if (cases.length) {
    const list = el("div", null, "alt2-ops-cases");
    for (const c of cases.slice().reverse().slice(0, 40)) {
      const box = el("article", null, "alt2-ops-case");
      box.append(el("b", SOURCES[c.source]?.label + " \xB7 " + c.reference), paragraph(caseStatus(d, c) + " \xB7 " + unit(d, c.unit)));
      const linked = caseTasks(d, c).filter((t) => tasks.some((v) => v.id === t.id));
      if (linked.length) box.append(taskTable(d, linked));
      if (c.analysis && (admin2(d) || coord(d) || manager3(d) && linked.length)) {
        box.append(paragraph("YZ \xF6nerisi \xB7 " + c.analysis.model), el("p", c.analysis.text, "alt2-ops-ai"));
      } else if (manager3(d) && (admin2(d) || coord(d) || linked.length)) box.append(button("YZ ajan\u0131 analiz et", () => analyzeCase(c, d.me)));
      list.append(box);
    }
    p.append(list);
  } else p.append(paragraph("Bu kapsamda ajan kayd\u0131 bulunmuyor."));
  const owned = tasks.filter((t) => t.assignee === d.me && taskStage(t) === "working" && (t.workflowMeta?.managed ? flowActions(d, t, d.me).includes("agentResult") : t.sourceType === "agent"));
  if (owned.length) {
    p.append(title("\u0130ncelenecek ajan ad\u0131mlar\u0131"));
    for (const t of owned) {
      const item = el("div", null, "alt2-ops-case");
      item.append(taskButton(t));
      if (t.operationAiDraft) {
        item.append(paragraph(t.operationAiDraft.model), el("p", t.operationAiDraft.text, "alt2-ops-ai"), button("\u0130nceledim, teslim et", () => run((data) => deliverAgentDraft(data, d.me, t.id), "Ajan teslimi ba\u011F\u0131ms\u0131z onaya g\xF6nderildi."), true));
      } else item.append(button("YZ tasla\u011F\u0131 olu\u015Ftur", () => analyzeTask(d, t)));
      p.append(item);
    }
  }
  if (manager3(d)) p.append(native("Mod\xFCl i\u015F ak\u0131\u015Flar\u0131", "agent-center"));
  return p;
}
function recurring(d, tasks) {
  const p = section("Periyodik operasyonlar");
  if (manager3(d) && !coord(d)) {
    const units = d.teams.filter((t) => admin2(d) || operatingContext(d, d.me).units.includes(t.id));
    p.append(form([field("Birim", select("unit", units.map((t) => [t.id, t.name]))), field("Kontrol ba\u015Fl\u0131\u011F\u0131", input("title", "\xD6rn. A\xE7\u0131l\u0131\u015F kontrol\xFC")), field("Periyot", select("frequency", [["daily", "G\xFCnl\xFCk"], ["weekly", "Haftal\u0131k"], ["monthly", "Ayl\u0131k"]]))], "Periyodik plan\u0131 olu\u015Ftur", (v) => run((data) => {
      createSchedule(data, d.me, Object.fromEntries(v));
      return scanCenter(data, d.me);
    }, (r) => "Plan kaydedildi; " + r.generated + " d\xF6nem g\xF6revi olu\u015Fturuldu.")));
  }
  const plans = centerState(d).schedules.filter((s) => admin2(d) || s.by === d.me || s.owner === d.me || s.reviewer === d.me || manager3(d) && operatingContext(d, d.me).units.includes(s.unit));
  p.append(table(["Ba\u015Fl\u0131k", "Birim", "Periyot", "Sorumlu", "Durum"], plans.map((s) => [s.title, unit(d, s.unit), { daily: "G\xFCnl\xFCk", weekly: "Haftal\u0131k", monthly: "Ayl\u0131k" }[s.frequency], label(d, s.owner) + (s.active ? "" : " (pasif plan)"), admin2(d) || s.by === d.me ? button(s.active ? "Durdur" : "Etkinle\u015Ftir", () => run((data) => {
    const p2 = centerState(data).schedules.find((x) => x.id === s.id);
    if (!p2 || !admin2(data) && p2.by !== data.me) throw Error("Plan yetkisi yok.");
    p2.active = !p2.active;
  }, "Plan g\xFCncellendi.")) : s.active ? "Etkin" : "Durdu"])));
  p.append(taskTable(d, tasks.filter((t) => t.recurrenceKey)));
  return p;
}
function alerts(d, tasks) {
  const p = section("S\xFCre uyar\u0131lar\u0131");
  const rows = tasks.filter((t) => taskStage(t) !== "closed").map((t) => {
    let times = [dueTime(t), stageDeadline(d, t)?.dueAt].filter(Number.isFinite);
    return { task: t, deadline: times.length ? Math.min(...times) : null };
  }).filter((x) => x.deadline !== null && x.deadline - Date.now() <= 864e5).sort((a, b) => a.deadline - b.deadline);
  p.append(table(["G\xF6rev", "S\xFCre", "Sorumlu"], rows.map((x) => [taskButton(x.task), x.deadline < Date.now() ? "S\xFCre a\u015F\u0131ld\u0131" : Math.max(1, Math.ceil((x.deadline - Date.now()) / 36e5)) + " saat kald\u0131", label(d, taskStage(x.task) === "review" ? x.task.reviewerId : x.task.assignee)])));
  if (manager3(d)) p.append(native("Koordinasyon kuyru\u011Funu a\xE7", "coordination"));
  return p;
}
function perf(d) {
  const p = section("Birim ve \xE7al\u0131\u015Fan performans\u0131");
  for (const [key, name] of [["unit", "Birime g\xF6re"], ["person", "\xC7al\u0131\u015Fana g\xF6re"]]) {
    p.append(title(name));
    const rows = performance(d, d.me, key);
    p.append(table(["Kapsam", "A\xE7\u0131k", "Kapand\u0131", "Geciken", "Zaman\u0131nda teslim", "D\xFCzeltme"], rows.map((r) => [r.label, r.open, r.closed, r.late, r.onTimeRate === null ? "\u2014" : r.onTimeRate + "% (" + r.timed + ")", r.correctionRate === null ? "\u2014" : r.correctionRate + "% (" + r.delivered + ")"])));
  }
  p.append(paragraph("Oranlar do\u011Frulanm\u0131\u015F teslim ve son tarih kay\u0131tlar\u0131ndan hesaplan\u0131r. Parantez, \xF6l\xE7\xFCme giren g\xF6rev say\u0131s\u0131d\u0131r."));
  return p;
}
function decisions(d, tasks) {
  const p = section("Y\xF6netim karar\u0131 gerektiren i\u015Fler");
  if (admin2(d) || coord(d)) {
    const open = tasks.filter((t) => taskStage(t) !== "closed");
    if (open.length) p.append(form([field("\u0130\u015F", select("task", open.map((t) => [t.id, t.key + " \xB7 " + t.title]))), field("Karar talebi", input("reason", "\xC7\xF6z\xFClemeyen konu ve gerek\xE7e", 500))], "Y\xF6netime karar g\xF6revi a\xE7", (v) => run((data) => decision(data, d.me, v.get("task"), v.get("reason")), "Y\xF6netim karar g\xF6revi olu\u015Fturuldu.")));
  }
  const rows = centerState(d).decisions.filter((c) => admin2(d) || c.by === d.me || tasks.some((t) => t.id === c.taskId));
  p.append(table(["Talep", "Karar g\xF6revi", "Durum"], rows.map((c) => {
    const t = tasks.find((x) => x.id === c.taskId);
    return [label(d, c.by), t ? taskButton(t) : "K\u0131s\u0131tl\u0131 g\xF6rev", t ? STAGE_LABELS[taskStage(t)] : "K\u0131s\u0131tl\u0131"];
  })));
  return p;
}
function render() {
  const d = bridge()?.snapshot(), main = app?.querySelector("#main-content");
  if (!d?.me || !main) return;
  const route = main.dataset.keep?.split(":")[1], raw = localStorage.getItem(storage);
  if (route === "home") {
    const home = main.querySelector(".alt2-home-dashboard");
    if (home && !home.querySelector(".alt2-ops-entry")) {
      const link = native("Ak\u0131ll\u0131 Operasyon Merkezi", "overview");
      link.classList.add("alt2-ops-entry");
      home.prepend(link);
    }
    return;
  }
  if (route !== "overview") return;
  const host = main.querySelector(".page") || main;
  if (!host) return;
  if (actorId !== d.me) {
    actorId = d.me;
    tab = "summary";
    summaryFilter = "open";
    notice = "";
    noticeError = false;
  }
  const sig = raw + ":" + tab + ":" + notice + ":" + busy;
  if (root?.isConnected && signature === sig && host.contains(root)) return;
  const tasks = visibleTasks(d, d.me), next = el("section", null, "alt2-operations-center");
  next.dataset.actor = d.me;
  next.dataset.role = role(d);
  next.setAttribute("translate", "no");
  const header = el("header", null, "alt2-ops-header");
  header.append(el("h1", "Ak\u0131ll\u0131 Operasyon Merkezi"), paragraph("G\xF6rev, ajan ve y\xF6netim takibi \xB7 " + label(d, d.me)));
  next.append(header);
  const tabs = el("nav", null, "alt2-ops-tabs");
  for (const [id2, text] of [["summary", "\xD6zet"], ["agents", "Ajanlar ve i\u015Fler"], ["recurring", "Periyodik"], ["alerts", "Uyar\u0131lar"], ["performance", "Performans"], ["decisions", "Y\xF6netim kararlar\u0131"]]) {
    const b = button(text, () => {
      tab = id2;
      signature = null;
      render();
    });
    b.dataset.tab = id2;
    b.setAttribute("aria-pressed", String(tab === id2));
    tabs.append(b);
  }
  next.append(tabs);
  if (notice) {
    const n = el("p", notice, noticeError ? "alt2-ops-message error" : "alt2-ops-message");
    n.setAttribute("role", "status");
    next.append(n);
  }
  next.append(({ summary, agents, recurring, alerts, performance: perf, decisions }[tab] || summary)(d, tasks));
  host.classList.add("alt2-ops-host");
  if (root?.isConnected && host.contains(root)) root.replaceWith(next);
  else host.prepend(next);
  root = next;
  signature = sig;
}
function automaticScan() {
  const d = bridge()?.snapshot();
  if (!d?.me || !manager3(d) || !navigator.onLine || document.querySelector(".drawer,.modal")) return;
  try {
    const now = Date.now(), result = scanCenter(structuredClone(d), d.me, now);
    if (result.generated || result.reminders || result.escalations) bridge().mutate((data) => scanCenter(data, data.me, now));
  } catch {
  }
}
if (app) {
  new MutationObserver(render).observe(app, { childList: true, subtree: true });
  setInterval(automaticScan, 6e4);
  render();
  setTimeout(automaticScan, 1500);
}
