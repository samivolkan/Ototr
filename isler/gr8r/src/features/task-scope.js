import { taskStage } from './operations-context.mjs';
import { D, isOver, mem, proj, commentsOf } from '../core/store.js';
import { isTaskPinned, taskChecklist } from './task-row-data.js';

export const roleOptions = [
  ['all', 'Tüm roller', 'users'],
  ['assignee', 'Sorumlusu olduğum', 'user-round'],
  ['creator', 'Oluşturduğum', 'square-pen'],
  ['helper', 'Katıldığım', 'users-round'],
  ['observer', 'Gözlemcisi olduğum', 'eye'],
  ['reviewer', 'Onaylayıcısı olduğum', 'shield-check'],
  ['favorite', 'Favorilerim', 'star'],
];
export const stateOptions = [
  ['all', 'Tüm durumlar', 'layers'],
  ['open', 'Açık işler', 'circle-dashed'],
  ['late', 'Geciken', 'clock-alert'],
  ['backlog', 'Değerlendirme', 'circle-dotted'],
  ['todo', 'Kabul bekliyor', 'circle'],
  ['progress', 'Çalışılıyor', 'circle-play'],
  ['review', 'Onay bekliyor', 'clipboard-check'],
  ['correction', 'Düzeltme istendi', 'rotate-ccw'],
  ['done', 'Kapandı', 'circle-check'],
  ['pinned', 'Sabitlenenler', 'pin'],
  ['check', 'Kontrol listeli', 'list-checks'],
  ['comments', 'Yorumlu görevler', 'message-circle'],
];
export const foldedText = (value) =>
  String(value ?? '')
    .toLocaleLowerCase('tr-TR')
    .normalize('NFD')
    .replace(/\p{Mn}/gu, '')
    .replaceAll('ı', 'i')
    .trim();
export function matchRole(t, role) {
  const actor = D().me;
  if (role === 'assignee') return t.assignee === actor;
  if (role === 'creator') return t.creator === actor;
  if (role === 'helper') return (t.helpers || []).includes(actor) || t.subtasks?.some((s) => s.assignee === actor);
  if (role === 'observer') return (t.observers || t.observerIds || []).includes(actor);
  if (role === 'reviewer') return t.reviewerId === actor;
  if (role === 'favorite') return !!t.fav;
  return role === 'all';
}
export function matchState(t, status) {
  switch (status) {
    case 'correction':return taskStage(t)==='correction';
    case 'all':
      return true;
    case 'open':
      return t.status !== 'done';
    case 'late':
      return isOver(t);
    case 'pinned':
      return isTaskPinned(t.id);
    case 'check':
      return taskChecklist(t).total > 0;
    case 'comments':
      return commentsOf(t.id).length > 0;
    default:
      return t.status === status;
  }
}
export const matchesScope = (t, h) =>
  h.actor === D().me && matchRole(t, h.role) && (!h.project || h.project === t.project) && matchState(t, h.status);
export const taskText = (t) =>
  foldedText([t.key, t.title, proj(t.project)?.name, mem(t.assignee)?.name, mem(t.creator)?.name,t.sourceId,t.workflowMeta?.run?.sourceRef,D().teams.find(u=>u.id===proj(t.project)?.team)?.name,...(t.labels||[])].join(' '));
