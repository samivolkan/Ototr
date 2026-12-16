// Shared, deterministic interpretation for the demo and the AI service's fallback.
// Missing people, dates and projects stay unresolved; they are never invented.
export const foldCommand = (s) =>
  String(s || "")
    .toLocaleLowerCase("tr-TR")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ı/g, "i");
const months = [
  "ocak",
  "subat",
  "mart",
  "nisan",
  "mayis",
  "haziran",
  "temmuz",
  "agustos",
  "eylul",
  "ekim",
  "kasim",
  "aralik",
];
export const commandPriorities = [
  ["none", "Öncelik yok"],
  ["low", "Düşük"],
  ["medium", "Orta"],
  ["high", "Yüksek"],
  ["urgent", "Acil"],
];
export function validCommandDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return false;
  const d = new Date(value + "T12:00:00Z");
  return Number.isFinite(d.getTime()) && d.toISOString().slice(0, 10) === value;
}
const dayString = (y, m, d) =>
  `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const clean = (s) =>
  s
    .replace(/^\s*(?:[-•*]+\s*|\d+[.)]\s+)/, "")
    .replace(/\*\*/g, "")
    .trim();
function priorityOf(text) {
  const value = foldCommand(text).match(
    /onceli[kg](?:i|k)?\s*[:=]?\s*(?:ise\s+)?(yuksek|dusuk|orta|acil|yok)/,
  )?.[1];
  return (
    {
      yuksek: "high",
      dusuk: "low",
      orta: "medium",
      acil: "urgent",
      yok: "none",
    }[value] || null
  );
}
function named(text, label, choices) {
  const raw = foldCommand(text)
    .match(label)?.[1]
    ?.replace(/\s+(?:olsun|olarak|ata|atansin|belirle).*$/i, "")
    .trim();
  if (!raw) return null;
  const key = foldCommand(raw)
    .replace(/[.,;]+$/, "")
    .trim();
  const exact = choices.filter(
    (p) =>
      foldCommand(p.name) === key ||
      foldCommand(p.name).replace(/\s*·\s*demo$/i, "") === key,
  );
  if (exact.length === 1) return exact[0].id;
  const tokens = key.split(/\s+/);
  const partial = choices.filter((p) =>
    tokens.every((t) => foldCommand(p.name).split(/\s+/).includes(t)),
  );
  return partial.length === 1 ? partial[0].id : null;
}
export function interpretTaskCommand(
  text,
  { members = [], projects = [], now = new Date() } = {},
) {
  text = String(text || "")
    .normalize("NFC")
    .trim();
  if (!text) throw new Error("Önce oluşturmak istediğiniz görevleri yazın.");
  if (text.length > 12000)
    throw new Error("Talimat en fazla 12.000 karakter olabilir.");
  const ownerPattern =
    /(?:sorumlu(?:su)?|atanan kisi)\s*[:=]?\s*([^\n,;.]+?)(?=\s+(?:onceli[kg]i?|proje)|[,;.\n]|$)/;
  const projectPattern = /proje(?:si)?\s*[:=]\s*([^\n,;.]+)/i;
  const isDirective = (value) => {
    const key = foldCommand(clean(value));
    return (
      /^(?:codex talimati(?=\s|:|$)|(?:talimat|sorumlu(?:su)?|atanan kisi|onceli[kg]i?|proje(?:si)?|ek aciklama)\s*[:=]|(?:bu\s+)?\d+\s+gorevi\s)/.test(
        key,
      ) ||
      (/^(?:sorumlu(?:su)?|atanan kisi)\s+/.test(key) &&
        !!named(value, ownerPattern, members)) ||
      (/^onceli[kg]i?\s+/.test(key) && !!priorityOf(value))
    );
  };
  const directives = text.split(/\r?\n/).filter(isDirective).join("\n");
  const assignee = named(directives, ownerPattern, members);
  const project = named(directives, projectPattern, projects);
  const priority = priorityOf(directives) || "none";
  const tasks = [],
    warnings = [];
  let due = null,
    yearMissing = false,
    invalidDate = false,
    yearUnspecified = false;
  const noDeadline = /son tarih\s*(?:yok|olmasin)|tarihsiz/.test(
    foldCommand(text),
  );
  for (const original of text.split(/\r?\n/)) {
    let line = clean(original);
    if (!line) continue;
    if (isDirective(line)) continue;
    let match = foldCommand(line).match(
      /^(\d{1,2})\s+(ocak|subat|mart|nisan|mayis|haziran|temmuz|agustos|eylul|ekim|kasim|aralik)(?:\s+(\d{4}))?(?:\s+(?:pazartesi|sali|carsamba|persembe|cuma|cumartesi|pazar))?\s*[:–—-]?\s*/,
    );
    let next = null;
    let inferred = false;
    if (match) {
      const y = Number(match[3] || now.getFullYear());
      next = dayString(y, months.indexOf(match[2]), Number(match[1]));
      yearMissing ||= !match[3];
      inferred = !match[3];
    } else {
      match = line.match(/^(\d{4})-(\d{2})-(\d{2})\s*[:–—]?\s*/);
      if (match) next = `${match[1]}-${match[2]}-${match[3]}`;
      else {
        match = line.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})\s*[:–—]?\s*/);
        if (match)
          next = dayString(
            Number(match[3]),
            Number(match[2]) - 1,
            Number(match[1]),
          );
        else {
          match = foldCommand(line).match(/^(bugun|yarin)\s*[:–—-]?\s*/);
          if (match) {
            const date = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate() + (match[1] === "yarin" ? 1 : 0),
              12,
            );
            next = dayString(
              date.getFullYear(),
              date.getMonth(),
              date.getDate(),
            );
          }
        }
      }
    }
    if (match) {
      due = validCommandDate(next) ? next : null;
      yearUnspecified = inferred;
      if (!due) {
        invalidDate = true;
        warnings.push(
          `“${match[0].trim()}” geçerli bir tarih değil. Lütfen düzeltin.`,
        );
      }
      line = line.slice(match[0].length).trim();
      if (!line) continue;
    }
    const rowAssignee = named(line, ownerPattern, members),
      rowProject = named(line, projectPattern, projects),
      rowPriority = priorityOf(line);
    const folded = foldCommand(line);
    const tails = [
      folded.match(
        /[,;.]?\s+(?:sorumlu(?:su)?|atanan kisi|onceli[kg]i?|proje(?:si)?)\s*[:=]\s*.*/,
      ),
      rowAssignee
        ? folded.match(/[,;.]?\s+(?:sorumlu(?:su)?|atanan kisi)\s+.*/)
        : null,
      rowPriority
        ? folded.match(
            /[,;.]?\s+onceli[kg]i?\s+(?:yuksek|dusuk|orta|acil|yok)(?=\s|[.,;]|$).*/,
          )
        : null,
    ].filter(Boolean);
    const tail = tails.sort((a, b) => a.index - b.index)[0];
    if (tail) line = line.slice(0, tail.index).trim();
    if (
      !line ||
      /^(?:bu görevleri|görevleri|hepsini|ayrı ayrı)\s+(?:oluştur|kaydet|ekle)/i.test(
        line,
      )
    )
      continue;
    if (line.length > 500)
      throw new Error(
        "Bir görev başlığı 500 karakteri aşamaz. Görevleri ayrı satırlara yazın.",
      );
    tasks.push({
      title: line,
      due: noDeadline ? null : due,
      yearUnspecified: !!due && yearUnspecified,
      assignee: rowAssignee || assignee,
      project: rowProject || project,
      priority: rowPriority || priority,
    });
  }
  if (!tasks.length)
    throw new Error(
      "Talimat içinde görev bulunamadı. Her işi ayrı satıra yazarak yeniden deneyin.",
    );
  if (tasks.length > 50)
    throw new Error(
      "Tek seferde en fazla 50 görev oluşturabilirsiniz. Talimatı bölerek deneyin.",
    );
  return {
    tasks,
    yearMissing,
    noDeadline,
    warnings,
    invalidDate,
    questions: [],
  };
}
export function validateCommandPlan(plan, { members, projects }) {
  if (
    !plan ||
    !Array.isArray(plan.tasks) ||
    (!plan.tasks.length && !plan.questions?.length) ||
    plan.tasks.length > 50
  )
    throw new Error("Talimat çözümlenemedi. Görevleri ayrı satırlara yazın.");
  const people = new Set(members.map((x) => x.id)),
    projectIds = new Set(projects.map((x) => x.id));
  return {
    ...plan,
    tasks: plan.tasks.map((t) => {
      if (
        !t ||
        typeof t.title !== "string" ||
        !t.title.trim() ||
        t.title.length > 500 ||
        (t.due != null && !validCommandDate(t.due)) ||
        (t.assignee != null && !people.has(t.assignee)) ||
        (t.project != null && !projectIds.has(t.project)) ||
        !commandPriorities.some(([p]) => p === t.priority)
      )
        throw new Error(
          "Önerilen görev alanları geçersiz. Talimatı yeniden analiz edin.",
        );
      return {
        title: t.title.trim(),
        due: t.due || null,
        yearUnspecified: !!t.yearUnspecified,
        assignee: t.assignee || null,
        project: t.project || null,
        priority: t.priority,
      };
    }),
    questions: (plan.questions || [])
      .filter((q) => typeof q === "string")
      .slice(0, 8),
    warnings: (plan.warnings || [])
      .filter((q) => typeof q === "string")
      .slice(0, 8),
  };
}
export const commandFingerprint = (t) =>
  JSON.stringify([
    foldCommand(t.title).replace(/\s+/g, " ").trim(),
    t.project || "",
    t.assignee || "",
    t.due || "",
  ]);
