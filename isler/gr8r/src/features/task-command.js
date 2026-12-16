import { ic } from "../core/icons.js";
import { esc, uid } from "../core/utils.js";
import { D, S, me, canSee, visibleProjects, save } from "../core/store.js";
import { A, IN, createTask } from "../actions/actions.js";
import { openModal } from "../overlays/modals.js";
import { render } from "../shell/render.js";
import { toast } from "../ui/toast.js";
import { isMemberDemo } from "../data/member-demo.js";
import {
  analyzeTaskDirective,
  flushWorkspace,
  reconcileCommandWrite,
} from "../erp-bridge.js";
import {
  interpretTaskCommand,
  validateCommandPlan,
  validCommandDate,
  commandPriorities,
  commandFingerprint,
} from "./task-command-parser.mjs";
import "./task-command.css";

const allowed = () => me()?.status === "active" && me().role !== "Guest";
const catalog = () => ({
  members: D().members.filter((m) => m.status === "active"),
  projects: visibleProjects().filter(canSee),
});
const current = () => {
  const c = S.ui.modals.at(-1);
  return c?.type === "taskCommand" &&
    c.actor === D().me &&
    c.route === S.ui.route &&
    allowed()
    ? c
    : null;
};
const options = (items, value, placeholder) =>
  `<option value="">${esc(placeholder)}</option>${items.map((x) => `<option value="${esc(x.id)}" ${value === x.id ? "selected" : ""}>${esc(x.name)}</option>`).join("")}`;
const priorityOptions = (value) =>
  commandPriorities
    .map(
      ([v, label]) =>
        `<option value="${v}" ${value === v ? "selected" : ""}>${label}</option>`,
    )
    .join("");
function pending(c) {
  const seen = new Set(
    D()
      .tasks.filter((t) => !t.archived)
      .map(commandFingerprint),
  );
  return c.tasks.map((t) => {
    const key = commandFingerprint(t),
      duplicate = seen.has(key);
    seen.add(key);
    return { ...t, duplicate };
  });
}
function problem(t, c) {
  const { members, projects } = catalog();
  if (!t.title.trim() || t.title.length > 500)
    return "Görev başlığını kontrol edin.";
  const p = projects.find((x) => x.id === t.project);
  if (!p) return "Bir proje seçin.";
  const member = members.find((x) => x.id === t.assignee);
  if (!member) return "Sorumlu kişiyi seçin.";
  if (
    p.private &&
    !p.members.includes(member.id) &&
    !["Owner", "Admin"].includes(member.role)
  )
    return "Sorumlunun bu projeye erişimi yok. Proje üyesi bir kişi seçin.";
  if (t.due ? !validCommandDate(t.due) : !c.noDeadline)
    return "Son tarih belirtin veya son tarih olmadan oluşturmayı seçin.";
  return "";
}
function revise(c, f) {
  const value = c.answer?.trim();
  if (value) c.text += "\nEk açıklama: " + value;
  f();
}
function taskRow(t, i, choices) {
  const attrs = (key) =>
    `id="tc-${t.id}-${key}" name="${key}" data-in="commandField" data-id="${t.id}"`;
  return `<tr class="${t.duplicate ? "tc-duplicate" : ""}">
    <td><span class="tc-num">${i + 1}</span><input class="input" ${attrs("title")} value="${esc(t.title)}" maxlength="500" aria-label="${i + 1}. görev başlığı">${t.duplicate ? "<small>Zaten kayıtlı</small>" : ""}</td>
    <td><select class="select" ${attrs("assignee")} aria-label="${i + 1}. görev sorumlusu">${options(choices.members, t.assignee, "Sorumlu seçin")}</select><select class="select" ${attrs("project")} aria-label="${i + 1}. görev projesi">${options(choices.projects, t.project, "Proje seçin")}</select></td>
    <td><input class="input" type="date" ${attrs("due")} value="${esc(t.due || "")}" aria-label="${i + 1}. görev son tarihi"><select class="select" ${attrs("priority")} aria-label="${i + 1}. görev önceliği">${priorityOptions(t.priority)}</select></td>
    <td><button class="ibtn" data-a="commandRemove" data-id="${t.id}" aria-label="${i + 1}. görevi listeden çıkar">${ic("trash-2", 16)}</button></td></tr>`;
}
export function registerTaskCommands() {
  A.openTaskCommand = () => {
    if (!allowed())
      return toast(
        "Görev oluşturmak için çalışan veya yönetici yetkisi gerekli.",
        { kind: "info" },
      );
    openModal({
      type: "taskCommand",
      actor: D().me,
      route: S.ui.route,
      step: "input",
      text: "",
      tasks: [],
      busy: false,
      error: "",
    });
  };
  IN.commandText = (el) => {
    const c = current();
    if (c && !c.busy) c.text = el.value;
  };
  IN.commandAnswer = (el) => {
    const c = current();
    if (c && !c.busy) c.answer = el.value;
  };
  A.commandAnalyze = async () => {
    const c = current();
    if (!c || c.busy) return;
    if (c.step === "review") revise(c, () => {});
    c.busy = true;
    c.error = "";
    render();
    try {
      const choices = catalog();
      let plan;
      if (isMemberDemo) plan = interpretTaskCommand(c.text, choices);
      else {
        try {
          plan = await analyzeTaskDirective(c.text);
        } catch (e) {
          if (e.code !== "AI_UNAVAILABLE") throw e;
          if (c.questions?.length)
            throw new Error(
              "Ek açıklamanın analizi şu anda tamamlanamıyor. Lütfen yeniden deneyin veya talimatı daha açık yazarak baştan analiz edin.",
            );
          plan = interpretTaskCommand(c.text, choices);
          plan.warnings.push(
            "Talimat temel kurallarla çözümlendi. Özellikle sorumlu, proje ve tarihleri kontrol edin.",
          );
        }
      }
      plan = validateCommandPlan(plan, choices);
      if (current() !== c) return;
      c.tasks = plan.tasks.map((t) => ({
        ...t,
        id: uid("cmd"),
        project:
          t.project ||
          (choices.projects.length === 1 ? choices.projects[0].id : ""),
      }));
      Object.assign(c, {
        step: "review",
        answer: "",
        noDeadline: !!plan.noDeadline,
        yearMissing: !!plan.yearMissing,
        year: new Date().getFullYear(),
        warnings: plan.warnings || [],
        questions: plan.questions || [],
      });
    } catch (error) {
      if (current() === c)
        c.error = error.message || "Talimat analiz edilemedi. Yeniden deneyin.";
    } finally {
      if (current() === c) {
        c.busy = false;
        render();
      }
    }
  };
  A.commandBack = () => {
    const c = current();
    if (c && !c.busy) {
      c.step = "input";
      c.error = "";
      render();
    }
  };
  IN.commandField = (el) => {
    const c = current();
    if (!c || c.busy) return;
    const t = c.tasks.find((x) => x.id === el.dataset.id);
    if (
      t &&
      ["title", "assignee", "project", "due", "priority"].includes(el.name)
    ) {
      t[el.name] = el.value;
      c.error = "";
      render();
    }
  };
  IN.commandCommon = (el) => {
    const c = current();
    if (!c || c.busy) return;
    if (el.name === "noDeadline") c.noDeadline = el.checked;
    else if (el.name === "year") {
      const year = Number(el.value);
      if (!Number.isInteger(year) || year < 2000 || year > 2100) return;
      c.year = year;
      c.yearMissing = false;
      c.tasks.forEach((t) => {
        if (t.due && t.yearUnspecified) {
          t.due = `${year}-${t.due.slice(5)}`;
          t.yearUnspecified = false;
        }
      });
    } else if (["assignee", "project", "due", "priority"].includes(el.name)) {
      c.tasks.forEach((t) => {
        if (el.name === "priority" || !t[el.name]) t[el.name] = el.value;
      });
    }
    c.error = "";
    render();
  };
  A.commandRemove = (el) => {
    const c = current();
    if (c && !c.busy) {
      c.tasks = c.tasks.filter((t) => t.id !== el.dataset.id);
      render();
    }
  };
  A.commandConfirm = async () => {
    const c = current();
    if (!c || c.busy) return;
    if (c.yearMissing) {
      c.error = "Tarihlerin yılını onaylayın.";
      render();
      return;
    }
    if (c.questions.length) {
      c.error = "Ek soruları yanıtlayıp yeniden analiz edin.";
      render();
      return;
    }
    const todo = pending(c).filter((t) => !t.duplicate);
    if (!todo.length) {
      c.error =
        "Yeni oluşturulacak görev yok. Listedeki görevler zaten kayıtlı veya liste boş.";
      render();
      return;
    }
    const err = todo.map((t) => problem(t, c)).find(Boolean);
    if (err) {
      c.error = err;
      render();
      return;
    }
    if (S.ui.offline || !navigator.onLine) {
      c.error = "Bağlantı yok. Bağlantınızı kontrol edip yeniden deneyin.";
      render();
      return;
    }
    c.busy = true;
    c.error = "";
    render();
    let rollback;
    try {
      // Settle earlier edits before taking the batch snapshot. The workspace PUT
      // is atomic and its version check protects concurrent edits by colleagues.
      if (!isMemberDemo) await flushWorkspace();
      if (current() !== c) return;
      rollback = structuredClone({
        tasks: D().tasks,
        activity: D().activity,
        projects: D().projects,
      });
      for (const t of todo)
        createTask({
          id: t.id,
          title: t.title.trim(),
          assignee: t.assignee,
          project: t.project,
          due: t.due || null,
          priority: t.priority,
          desc: "<p>Komutla görev oluşturma üzerinden kaydedildi.</p>",
        });
      if (isMemberDemo) {
        if (!save())
          throw new Error(
            "Görevler tarayıcıya kaydedilemedi. Depolama alanını kontrol edin.",
          );
      } else await flushWorkspace();
      if (current() !== c) return;
      c.step = "done";
      c.created = todo;
      c.tasks = [];
      rollback = null;
      toast(`${todo.length} görev kaydedildi.`, { kind: "ok" });
    } catch (error) {
      if (rollback && c.actor === D().me) Object.assign(D(), rollback);
      if (rollback && !isMemberDemo && current() === c) {
        try {
          if (await reconcileCommandWrite(todo.map((t) => t.id))) {
            c.step = "done";
            c.created = todo;
            c.tasks = [];
            toast(`${todo.length} görev kaydı ERP üzerinden doğrulandı.`, {
              kind: "ok",
            });
            return;
          }
        } catch {
          /* Keep the preview and stable IDs while the connection recovers. */
        }
      }
      if (current() === c)
        c.error =
          (error.message || "Görevler kaydedilemedi.") +
          " Başarı bildirimi alınmadı; yeniden denemeden önce bağlantınızı kontrol edin.";
    } finally {
      if (current() === c) {
        c.busy = false;
        render();
      }
    }
  };
}
export function taskCommandHtml(c) {
  if (current() !== c)
    return '<div class="modal-b">Bu oturum için görev oluşturma yetkisi bulunmuyor.</div>';
  const close = c.busy ? "disabled" : 'data-a="closeModal"';
  const heading = `<div class="modal-h"><div><h2 id="mt-taskCommand">${ic("sparkles", 19)} Komutla görev oluştur</h2><p>Talimatınızı yazın, eksik bilgileri tamamlayın ve görevleri kaydedin.</p></div><button class="ibtn" ${close} aria-label="Kapat">${ic("x", 18)}</button></div>`;
  const steps = `<ol class="tc-steps" aria-label="Görev oluşturma adımları">${[
    ["input", "Talimat"],
    ["review", "Sorular ve önizleme"],
    ["done", "Kaydedildi"],
  ]
    .map(
      ([id, text], i) =>
        `<li ${c.step === id ? 'aria-current="step"' : ""}><b>${i + 1}</b>${text}</li>`,
    )
    .join("")}</ol>`;
  const error = c.error
    ? `<div class="tc-error" role="alert">${ic("circle-alert", 17)}${esc(c.error)}</div>`
    : "";
  let body, footer;
  if (c.step === "input") {
    body = `<label class="label" for="command-text">Hangi işleri oluşturalım?</label><textarea id="command-text" class="input tc-input" data-in="commandText" rows="10" maxlength="12000" placeholder="Örn: 18 Aralık 2026\nFranchise sözleşmesini incele\nPazarlama yol haritasını hazırla\nSorumlu: Sami Volkan Korkmaz, öncelik yüksek olsun." ${c.busy ? "disabled" : ""} autofocus>${esc(c.text)}</textarea><p class="hint">Her işi ayrı satıra yazabilirsiniz. Sorumlu, proje ve tarih eksikse bir sonraki adımda sorulur. Onayınızdan önce hiçbir görev kaydedilmez.</p>`;
    footer = `<button class="btn btn-secondary" ${close}>Vazgeç</button><span class="sp"></span><button class="btn btn-primary" data-a="commandAnalyze" ${c.busy ? "disabled" : ""}>${ic(c.busy ? "loader-circle" : "sparkles", 16)}${c.busy ? "Analiz ediliyor…" : "Talimatı analiz et"}</button>`;
  } else if (c.step === "review") {
    const choices = catalog(),
      rows = pending(c),
      duplicates = rows.filter((t) => t.duplicate).length;
    const missing = (key) => rows.some((t) => !t.duplicate && !t[key]);
    const common = (key, label, control) =>
      `<div class="field"><label class="label" for="tc-common-${key}">${label}</label>${control}</div>`;
    const select = (key, opts) =>
      `<select class="select" id="tc-common-${key}" name="${key}" data-in="commandCommon">${opts}</select>`;
    body = `<div class="tc-summary"><strong>${c.tasks.length} görev önerildi</strong><span>Başlıkları ve atamaları aşağıdan değiştirebilirsiniz.</span></div>${c.warnings.map((w) => `<p class="tc-note">${esc(w)}</p>`).join("")}
    ${c.questions.length ? `<section class="tc-questions"><h3>Önce şu noktaları netleştirelim</h3><ul>${c.questions.map((q) => `<li>${esc(q)}</li>`).join("")}</ul><label class="label" for="command-followup">Yanıtınız</label><textarea class="input" id="command-followup" rows="3" maxlength="4000" data-in="commandAnswer">${esc(c.answer || "")}</textarea><button class="btn btn-secondary" data-a="commandAnalyze">Yanıtla ve yeniden analiz et</button></section>` : ""}
    <section class="tc-questions"><h3>${missing("assignee") || missing("project") || (missing("due") && !c.noDeadline) || c.yearMissing ? "Eksik bilgileri tamamlayın" : "Ortak alanlar"}</h3><div class="tc-common">
    ${missing("assignee") ? common("assignee", "Görevler kime atanacak?", select("assignee", options(choices.members, "", "Sorumlu seçin"))) : ""}
    ${missing("project") ? common("project", "Hangi projeye kaydedilsin?", select("project", options(choices.projects, "", "Proje seçin"))) : ""}
    ${missing("due") && !c.noDeadline ? common("due", "Tarihi eksik işlerin son tarihi nedir?", '<input class="input" type="date" id="tc-common-due" name="due" data-in="commandCommon">') : ""}
    ${
      c.yearMissing
        ? common(
            "year",
            "Tarihlerin yılı hangisi?",
            select(
              "year",
              `<option value="">Yılı onaylayın</option>${Array.from(
                { length: 6 },
                (_, i) => c.year - 1 + i,
              )
                .map((y) => `<option value="${y}">${y}</option>`)
                .join("")}`,
            ),
          )
        : ""
    }
    ${common("priority", "Tüm görevlerin önceliğini değiştir", select("priority", '<option value="">Mevcut öncelikleri koru</option>' + priorityOptions("")))}
    </div><label class="tc-check"><input type="checkbox" name="noDeadline" data-in="commandCommon" ${c.noDeadline ? "checked" : ""}> Tarihi boş görevleri son tarih olmadan oluştur</label></section>
    ${duplicates ? `<p class="tc-note" role="status">${duplicates} görev aynı başlık, sorumlu, proje ve tarihle zaten mevcut. Tekrar oluşturulmayacak.</p>` : ""}
    <div class="tc-table-wrap" data-keep="command-table"><table class="tc-table"><thead><tr><th>Görev</th><th>Sorumlu ve proje</th><th>Son tarih ve öncelik</th><th><span class="sr">İşlem</span></th></tr></thead><tbody>${rows.map((t, i) => taskRow(t, i, choices)).join("")}</tbody></table></div>`;
    footer = `<button class="btn btn-secondary" data-a="commandBack" ${c.busy ? "disabled" : ""}>${ic("arrow-left", 15)}Talimatı düzenle</button><span class="sp"></span><button class="btn btn-primary" data-a="commandConfirm" ${c.busy || !rows.some((t) => !t.duplicate) ? "disabled" : ""}>${ic(c.busy ? "loader-circle" : "check", 16)}${c.busy ? "Kaydediliyor…" : rows.filter((t) => !t.duplicate).length + " görevi oluştur"}</button>`;
  } else {
    body = `<div class="tc-success">${ic("circle-check", 36)}<h3>${c.created.length} görev kaydedildi</h3><p>Her görev seçtiğiniz sorumlunun görev listesinde takip edilebilir.</p></div><ul class="tc-created">${c.created.map((t) => `<li><button data-a="openTask" data-id="${t.id}">${ic("circle-check", 16)}${esc(t.title)}${ic("arrow-up-right", 14)}</button></li>`).join("")}</ul>`;
    footer = `<span class="sp"></span><button class="btn btn-primary" data-a="closeModal">Tamam</button>`;
  }
  return `${heading}${steps}<div class="tc-body" data-keep="command-body"><fieldset class="tc-fields" ${c.busy ? 'disabled aria-busy="true"' : ""}>${error}${body}</fieldset></div><div class="modal-f">${footer}</div>`;
}
