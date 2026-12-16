export const activeAccount = (a) => !!a && (!a.status || a.status === "active");
export const taskManager = (a) =>
  activeAccount(a) && ["Owner", "Admin"].includes(a.role);
export const taskWriter = (a) =>
  activeAccount(a) && ["Owner", "Admin", "Member"].includes(a.role);
export const directProjectAccess = (p, a) =>
  !!p &&
  activeAccount(a) &&
  (taskManager(a) || !p.private || (p.members || []).includes(a.id));
export const taskAudience = (t) =>
  [
    t?.creator,
    t?.assignee,
    t?.reviewerId,
    ...(t?.helpers || []),
    ...(t?.participants || []),
    ...(t?.observers || []),
  ].filter(Boolean);
export const mayReadTask = (t, p, a) =>
  !!t &&
  !!p &&
  activeAccount(a) &&
  (directProjectAccess(p, a) || taskAudience(t).includes(a.id));
export const mayWriteTask = (t, p, a) =>
  mayReadTask(t, p, a) &&
  taskWriter(a) &&
  (taskManager(a) ||
    [
      t.creator,
      t.assignee,
      ...(t.helpers || []),
      ...(t.participants || []),
    ].includes(a.id));
export function taskAssignmentError(t, members, projects, actor) {
  const p = projects.find((x) => x.id === t.project);
  if (!p || p.archived)
    return "Görev için aktif ve erişilebilir bir proje seçin.";
  if (actor && !directProjectAccess(p, actor))
    return "Bu projede yeni görev oluşturma yetkiniz yok.";
  if (t.assignee && !taskWriter(members.find((x) => x.id === t.assignee)))
    return "Sorumlu aktif bir çalışan veya yönetici olmalı; izleyiciye görev atanamaz.";
  return "";
}
