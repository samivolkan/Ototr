import {D,S} from '../core/store.js';
import {esc} from '../core/utils.js';
import {ic} from '../core/icons.js';
import {av} from '../ui/helpers.js';
import {taskPerson} from '../components/task-person.js';

export function audienceHtml(t, kind, label, icon) {
  const values = Array.isArray(t[kind]) ? t[kind] : [];
  const open = S.ui.audienceTask === t.id && S.ui.audienceKind === kind;
  const people = D().members.filter(m => m.status === 'active' && (kind === 'observers' || m.role !== 'Guest') && m.id !== t.assignee && m.id !== t.creator);
  return `<section class="task-audience" aria-label="${label}"><div class="dsec-h"><h3>${ic(icon, 14)}${label}</h3><button class="btn btn-sm btn-ghost" data-a="taskAudienceMenu" data-id="${t.id}" data-kind="${kind}">${open ? 'Kapat' : 'Ekle'}</button></div><div class="audience-chips">${values.length ? values.map(id => `<button class="pillbtn" data-a="taskAudience" data-id="${t.id}" data-kind="${kind}" data-member="${id}">${taskPerson(id, 'audience:' + kind + ':' + id)}</button>`).join('') : `<span class="faint">Henüz ${label.toLocaleLowerCase('tr-TR')} eklenmedi.</span>`}</div>${open ? `<div class="audience-menu">${people.map(m => `<button class="mi" data-a="taskAudience" data-id="${t.id}" data-kind="${kind}" data-member="${m.id}" aria-pressed="${values.includes(m.id)}">${av(m.id, 'sm', false)}${esc(m.name)}</button>`).join('')}</div>` : ''}</section>`;
}
