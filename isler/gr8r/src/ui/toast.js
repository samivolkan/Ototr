import {assertErpClientTransitions} from '../features/erp-task-view.mjs';
import {assertAccountDirectoryEdits} from '../features/account-directory.mjs';
/* ---------- toasts ---------- */
import { $, esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { S, me, save } from '../core/store.js';
import { render } from '../shell/render.js';
import { assertLifecycleEdits } from '../features/task-lifecycle.mjs';

export function toast(msg, opt = {}) {
  const host = $('#toasts');
  if (!host) return;
  const el = document.createElement('div');
  el.className = opt.className ? 'toast ' + opt.className : 'toast';
  el.setAttribute('role', 'status');
  const icon = opt.kind === 'err' ? ic('circle-alert', 15, 'bad') : opt.kind === 'info' ? ic('info', 15) : ic('circle-check', 15, 'ok');
  el.innerHTML = `${icon}<span class="grow">${esc(msg)}</span>${opt.action ? `<button class="ta">${esc(opt.action)}</button>` : ''}<button class="ibtn ibtn-xs" aria-label="Dismiss" style="color:inherit;opacity:.6">${ic('x', 13)}</button>`;
  const kill = () => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 160);
  };
  if (opt.action)
    el.querySelector('.ta').onclick = () => {
      opt.onAction?.();
      kill();
    };
  el.querySelector('.ibtn').onclick = kill;
  host.appendChild(el);
  setTimeout(kill, opt.ms || 4200);
}
/* guarded mutation: simulates offline failures for the "Failed to save" state */
export function mutate(fn, label) {
  if (S.ui.commitBusy) { toast('Önce devam eden görev kaydının tamamlanmasını bekleyin.', { kind: 'info' }); return false; }
  if (me()?.role === 'Guest' || me()?.status === 'inactive' || me()?.status === 'deactivated') {
    toast('İzleyici rolü görev ve proje değişikliği yapamaz.', { kind: 'err' });
    return false;
  }
  if (S.ui.offline) {
    toast("Your changes couldn't be saved. You're offline.", { kind: 'err', action: 'Try again', onAction: () => mutate(fn, label) });
    return false;
  }
  const before = structuredClone(S.data);
  try{fn();assertLifecycleEdits(before,S.data);if(!new URLSearchParams(location.search).has('demo')){assertErpClientTransitions(before.tasks,S.data.tasks);assertAccountDirectoryEdits(before.members,S.data.members);}}catch(error){S.data=before;toast(error.message,{kind:'err'});render();return false;}
  if (!save()) { S.data = before; render(); return false; }
  render();
  return true;
}
