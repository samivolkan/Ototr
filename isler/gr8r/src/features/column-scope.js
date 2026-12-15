import { D, S, allTasks, me } from '../core/store.js';
import { applyView } from '../shell/view-engine.js';

export function projectFromKey(key) {
  if (!key) return null;
  if (key.startsWith('p:')) return key.slice(2);
  if (key.startsWith('sv:')) return D().savedViews.find(v => v.id === key.slice(3))?.project;
  return null;
}

export function colTasks(key, status) {
  const view = S.views[key];
  const project = projectFromKey(key);
  const actor = me();
  // A removed saved view must never fall back to the workspace.
  if (!view || (!project && key !== 'tasks') || !actor || actor.role === 'Guest') return [];
  const manager = actor.role === 'Owner' || actor.role === 'Admin';
  const candidates = allTasks().filter(t =>
    t.status === status && (!project || t.project === project) && !t.demoSla &&
    (manager || t.creator === actor.id || t.assignee === actor.id || t.helpers?.includes(actor.id))
  );
  return applyView(candidates, view);
}

// Keep the first preview stable even if a workspace refresh re-renders the menu.
export function columnPreview(menu) {
  const tasks = colTasks(menu.key, menu.id);
  menu.columnIds ??= new Set(tasks.map(t => t.id));
  if (tasks.length !== menu.columnIds.size || tasks.some(t => !menu.columnIds.has(t.id))) return null;
  return tasks;
}
