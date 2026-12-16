import { ic } from '../core/icons.js';
import { mem } from '../core/store.js';
import { esc } from '../core/utils.js';
import { isHostedDemo } from '../data/member-demo.js';
import { demoProfile } from '../features/org-profiles.js';
import { av } from '../ui/helpers.js';
import { photoImage } from '../features/profile-photo-cache.js';
import './task-person.css';

// A member can be shown on several rows, including behind an open drawer.
// The surface and field in data-key return focus to the exact opener.
export function taskPerson(id, key, { fallback = 'Belirtilmemiş', avatar = 'sm', iconOnly = false } = {}) {
  const member = mem(id);
  if (!member?.name) return `<span class="faint">${id ? 'Üye bulunamadı' : esc(fallback)}</span>`;
  const name = esc(member.name);
  const portrait = !photoImage(id) && isHostedDemo && demoProfile(id)?.avatar;
  const face = portrait ? `<span class="av task-portrait ${avatar}">${portrait}</span>` : av(id, avatar, false);
  return `<button type="button" class="row task-person" data-a="employeeCard" data-id="${esc(id)}" data-key="${esc(key)}"
    aria-haspopup="dialog" aria-label="${name} kişi kartını aç" title="${name} kişi kartını aç">
    <span aria-hidden="true">${face}</span>${iconOnly ? '' : `<span class="trunc" translate="no">${name}</span>`}
  </button>`;
}

export function taskAssignee(t, surface) {
  const assigned = !!mem(t.assignee)?.name;
  const key = `${surface}:assignee:${t.id}`;
  const action = assigned ? 'Sorumluyu değiştir' : 'Sorumlu ata';
  return `<span class="task-assignee">
    ${assigned ? taskPerson(t.assignee, key) : ''}
    <button type="button" class="task-assignee-edit ${assigned ? 'ibtn ibtn-sm' : 'pillbtn empty'}" data-a="pop" data-pop="assignee"
      data-id="${esc(t.id)}" data-key="${esc(key)}" title="${action}" aria-label="${action}">
      ${assigned ? ic('pencil', 14) : `${ic('user-plus', 14)}<span class="trunc">${t.assignee ? 'Üye bulunamadı' : 'Atanmamış'}</span>`}
    </button>
  </span>`;
}
