import { applyView, groupTasks } from '../shell/view-engine.js';
import { S } from '../core/store.js';
import { operationTasks } from '../features/operations-state.js';
import { listHtml } from '../components/task-list.js';
import { boardHtml } from '../views/board.js';
import { tableHtml } from '../views/table.js';
import { calendarHtml } from '../views/calendar.js';
import { timelineHtml, tlControls } from '../views/timeline.js';
import { hubHeader, hubView } from '../features/task-hub.js';
import { pinnedTasksFirst } from '../features/task-row-data.js';

export function taskWorkspace(key, personalGroups) {
  const v = hubView(key);
  const source=operationTasks();
  const ts = applyView(source, v);
  if (S.ui.sel.size) {
    const ids = new Set(ts.map((t) => t.id));
    for (const id of S.ui.sel) if (!ids.has(id)) S.ui.sel.delete(id);
  }
  let body;
  const personal = key === 'mytasks';
  if (v.mode === 'board') body = boardHtml(ts, key, { showProj: true });
  else if (v.mode === 'calendar') body = calendarHtml(ts, { key });
  else if (v.mode === 'gantt')
    body =
      `<div class="toolbar th-gantt">${tlControls()}<small>${ts.filter((t) => t.due).length} tarihli görev</small></div>` +
      timelineHtml(ts, key);
  else if (v.mode === 'list') {
    const ordered = pinnedTasksFirst(ts);
    const groups = personal && v.group === 'none' ? personalGroups(ordered) : groupTasks(ordered, v.group);
    body = `<div class="list-wrap">${listHtml(groups, key, { cols: ['status', 'assignee', 'priority', 'due', 'project'], complete: personal, drag: !personal })}</div>`;
  } else body = tableHtml(ts, key, null, v.mode === 'due' ? 'due' : undefined);
  return `<div class="page flush task-hub">${hubHeader(key, v, ts)}${body}</div>`;
}

export function pageTasks() {
  return taskWorkspace('tasks');
}
