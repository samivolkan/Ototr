import { TODAY, dOff, diffD, parse } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { isOver } from '../core/store.js';
import { taskWorkspace } from './tasks.js';

function personalGroups(mine) {
  return [
    {
      key: 'overdue',
      name: 'Overdue',
      html: `<span style="color:var(--red)">${ic('clock-alert', 14)}</span>`,
      tasks: mine.filter(isOver),
      set: {},
    },
    {
      key: 'today',
      name: 'Today',
      html: ic('sun', 14),
      tasks: mine.filter((t) => t.status !== 'done' && t.due && !isOver(t) && diffD(parse(t.due), TODAY) === 0),
      set: { due: dOff(0) },
    },
    {
      key: 'upcoming',
      name: 'Upcoming',
      html: ic('calendar-days', 14),
      tasks: mine.filter((t) => t.status !== 'done' && (!t.due || diffD(parse(t.due), TODAY) > 0)),
      set: { due: dOff(3) },
    },
    {
      key: 'completed',
      name: 'Completed',
      html: `<span style="color:var(--green)">${ic('circle-check', 14)}</span>`,
      tasks: mine.filter((t) => t.status === 'done'),
      set: { status: 'done' },
      collapsed: true,
    },
  ];
}
export function pageMyTasks() {
  return taskWorkspace('mytasks', personalGroups);
}
