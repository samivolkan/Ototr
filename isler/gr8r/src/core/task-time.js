import { isHostedDemo } from '../data/member-demo.js';

// A project deadline stays a local calendar day. Only the isolated task demo
// adds a local clock time, since the ERP date contract has no time field.
export function taskDueTime(t) {
  return isHostedDemo && t?.due && typeof t.dueTime === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t.dueTime)
    ? t.dueTime
    : '';
}

export function withTaskTime(t, dateLabel) {
  const value = taskDueTime(t);
  return value ? `${dateLabel}, ${value}` : dateLabel;
}

export function timedDeadlinePassed(t, now = new Date()) {
  const time = taskDueTime(t);
  if (!time || t.status === 'done') return false;
  const due = new Date(t.due + 'T' + time + ':00');
  return due < now;
}
