export const sampleTask = Object.freeze({ id: 'ORNEK-REV-001', revision: 1, events: Object.freeze([]) });

export function stage(task) {
  const events = task.events.filter(event => event.taskId === task.id && event.revision === task.revision);
  const latest = events.at(-1)?.type;
  return latest === 'revise' ? 'draft' : latest ?? 'draft';
}

const transitions = {
  draft: ['submit'],
  submit: ['receive'],
  receive: ['approve', 'return'],
  return: ['revise'],
  approve: [],
};

const roles = {
  submit: 'Yorum uzmanı',
  receive: 'Koordinatör',
  approve: 'Yetkili inceleyici',
  return: 'Yetkili inceleyici',
  revise: 'Yorum uzmanı',
};

export function record(task, action, at) {
  if (action.taskId !== task.id || action.revision !== task.revision ||
      !transitions[stage(task)].includes(action.type)) {
    throw new Error('İşlem bu görev veya taslak sürümü için geçerli değil.');
  }
  const revision = task.revision + (action.type === 'revise' ? 1 : 0);
  const event = {
    taskId: task.id,
    revision,
    type: action.type,
    actor: roles[action.type],
    at,
  };
  return { ...task, revision, events: [...task.events, event] };
}
