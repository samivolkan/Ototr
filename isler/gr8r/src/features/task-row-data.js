// Both the view filter and the table use these selectors. They operate on
// the rows already in scope and never add a hidden task back to a result.
export function taskChecklist(t) {
  const items = Array.isArray(t?.subtasks) ? t.subtasks : [];
  return { done: items.filter(item => item.done).length, total: items.length };
}

let currentStore;
let cache;
export function configureTaskPins(resolveStore) {
  currentStore = resolveStore;
  cache = null;
}

export function invalidateTaskPins(key) {
  if (!key || cache?.key === key) cache = null;
}

function loadPins() {
  const store = currentStore?.();
  if (!store) return null;
  if (cache?.key === store.key) return cache;
  const raw = store.storage.getItem(store.key);
  let ids;
  try {
    ids = raw ? JSON.parse(raw) : [];
  } catch {
    ids = [];
  }
  cache = { ...store, ids: new Set(Array.isArray(ids) ? ids.filter(id => typeof id === 'string') : []) };
  return cache;
}

function pins() {
  try {
    return loadPins()?.ids;
  } catch {
    // The rest of the table must still work with browser storage blocked.
    return null;
  }
}

export function isTaskPinned(id) {
  return !!pins()?.has(id);
}

export function pinnedTasksFirst(tasks) {
  const ids = pins();
  if (!ids?.size) return tasks;
  const first = [],
    rest = [];
  for (const t of tasks) (ids.has(t.id) ? first : rest).push(t);
  return first.concat(rest);
}

export function setTaskPinned(id, active) {
  if (typeof id !== 'string' || !id) return false;
  try {
    // Read through the cache before writing to preserve other tabs' pins.
    invalidateTaskPins();
    const store = loadPins();
    if (!store) return false;
    const next = new Set(store.ids);
    if (active) next.add(id);
    else next.delete(id);
    if (next.size) store.storage.setItem(store.key, JSON.stringify([...next]));
    else store.storage.removeItem(store.key);
    store.ids = next;
    return true;
  } catch {
    return false;
  }
}
