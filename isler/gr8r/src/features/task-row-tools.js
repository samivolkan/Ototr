import { isTaskScenario } from '../data/member-demo.js';
import { A } from '../actions/actions.js';
import { D, S, canSee, proj, task } from '../core/store.js';
import { render } from '../shell/render.js';
import { toast } from '../ui/toast.js';
import { configureTaskPins, invalidateTaskPins, setTaskPinned } from './task-row-data.js';

export { isTaskPinned, pinnedTasksFirst, taskChecklist } from './task-row-data.js';

function togglePin(el) {
  const t = task(el.dataset.id);
  if (S.ui.auth || !t || t.archived || !canSee(proj(t.project))) return;
  const pin = el.getAttribute('aria-pressed') !== 'true';
  if (!setTaskPinned(t.id, pin)) {
    toast('Sabitleme tercihi bu tarayıcıya kaydedilemedi.', { kind: 'err' });
    return;
  }
  render();
  const button = document.activeElement;
  if (button?.classList.contains('task-pin')) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  toast(pin ? 'Görev sizin için sabitlendi.' : 'Görev sabitlemesi kaldırıldı.', { ms: 1500 });
}

function openChecklist(el) {
  // Keep the drawer's own permissions, keyboard navigation and focus return.
  A.openTask(el);
  if (S.ui.drawer !== el.dataset.id) return;
  const input = document.querySelector('.drawer #d-sub');
  const section = input?.closest('.dsec');
  if (!section) return;
  section.scrollIntoView({ block: 'start', inline: 'nearest' });
  (section.querySelector('[data-a="toggleSub"]') || input).focus({ preventScroll: true });
}

export function registerTaskRowTools() {
  const mode = new URLSearchParams(location.search).get('demo');
  configureTaskPins(() => {
    const { me, ws } = D();
    if (S.ui.auth || !me) return null;
    // Store only task identifiers, scoped to this workspace and account.
    const scope = JSON.stringify([isTaskScenario ? "task-list-sample" : mode, ws?.id || ws?.url, me]);
    return { storage: localStorage, key: 'ototr.isler.task-pins.v1.' + scope };
  });
  window.addEventListener('storage', event => invalidateTaskPins(event.key));
  A.toggleTaskPin = togglePin;
  A.openTaskChecklist = openChecklist;
}
