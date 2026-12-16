import { ic } from '../core/icons.js';
import { esc } from '../core/utils.js';
import { av } from '../ui/helpers.js';

export function memberIdentity(m, detail, { demo = false, self = false } = {}) {
  const name = esc(m.name);
  const id = esc(m.id);
  return `<span class="row member-identity">
    <button type="button" class="row member-card-trigger${demo ? ' demo-user' : ''}" data-a="employeeCard" data-id="${id}" data-key="members"
      aria-haspopup="dialog" aria-label="${name} kişi kartını aç" title="${name} kişi kartını aç">
      <span aria-hidden="true">${av(m.id, 'md', false)}</span>
      <span class="col"><b translate="no">${name}${self ? ' <span class="faint">(siz)</span>' : ''}</b>${detail ? `<small class="faint">${esc(detail)}</small>` : ''}</span>
    </button>
    <button type="button" class="ibtn ibtn-sm member-profile-link" data-a="go" data-r="member" data-id="${id}"
      title="Tam profili aç" aria-label="${name} tam profilini aç">${ic('chevron-right', 16)}</button>
  </span>`;
}
