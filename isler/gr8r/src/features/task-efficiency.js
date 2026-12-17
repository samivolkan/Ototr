import { ic } from '../core/icons.js';
import { esc } from '../core/utils.js';
import { D, isOver, proj } from '../core/store.js';
import './task-efficiency.css';

const buckets = [
  ['open', 'Açık', 'circle-dashed'],
  ['late', 'Geciken', 'clock-alert'],
  ['review', 'Onay bekliyor', 'scan-eye'],
  ['done', 'Tamamlanan', 'circle-check'],
];

function summary(tasks) {
  let done = 0,
    review = 0,
    late = 0;
  for (const task of tasks) {
    if (task.status === 'done') {
      done++;
      continue;
    }
    if (isOver(task)) late++;
    if (task.status === 'review') review++;
  }
  return { ...completion(tasks.length, done), open: tasks.length - done, late, review };
}

function completion(all, done) {
  const rate = all ? (100 * done) / all : 0;
  // Never report 100% when a large team still has an outstanding task.
  const percent = !all
    ? '—'
    : rate > 0 && rate < 1
      ? '&lt;%1'
      : rate > 99 && rate < 100
        ? '&gt;%99'
        : '%' + Math.round(rate);
  return { all, done, rate, percent };
}

function completionText({ done, all }) {
  if (!all) return 'Bu seçimde görev yok';
  if (!done) return `${all} görev açık`;
  if (done === all) return `${all} görev tamamlandı`;
  return `${all} görevden ${done} tanesi tamamlandı`;
}

const ring = (rate) => `<span class="te-ring" aria-hidden="true" style="--te-rate:${rate}%"></span>`;

// The caller supplies the accessible, filtered scope before the quick status filter.
export function efficiencyButton(tasks) {
  const result = completion(
    tasks.length,
    tasks.reduce((n, t) => n + Number(t.status === 'done'), 0),
  );
  const { rate, percent } = result;
  const hint = completionText(result);
  return `<button type="button" class="te-trigger" data-a="hubEfficiency" title="${hint}" aria-haspopup="dialog"
    aria-label="Tamamlanma oranı · ${hint}" translate="no">${ring(rate)} Tamamlanma oranı <b>${percent}</b></button>`;
}

function projectRows(tasks) {
  const groups = new Map();
  for (const t of tasks) {
    if (!groups.has(t.project)) groups.set(t.project, []);
    groups.get(t.project).push(t);
  }
  return [...groups].map(([id, group]) => ({ id, name: proj(id)?.name || 'Proje yok', ...summary(group) }));
}

function projectList(projects, order) {
  const byName = (a, b) => a.name.localeCompare(b.name, 'tr-TR');
  const compare = {
    late: (a, b) => b.late - a.late || b.open - a.open,
    all: (a, b) => b.all - a.all,
    rate: (a, b) => b.rate - a.rate,
    name: byName,
  }[order];
  return projects
    .sort((a, b) => compare(a, b) || byName(a, b))
    .map((p) => {
      const project = esc(p.id),
        name = esc(p.name);
      return `<li>
      <button type="button" class="te-project" data-te-status="all" data-te-project="${project}"
        aria-label="${name} · ${p.all} görevi göster. Tamamlanma oranı ${p.percent}" title="${name}">
        <b>${name}</b><span class="te-bar"><i style="width:${p.rate}%"></i></span>
        <small>${p.done}/${p.all} · ${p.percent}</small>${ic('chevron-right', 15)}
      </button>
      ${buckets
        .map(
          ([key, label]) => `<button type="button" data-te-status="${key}" data-te-project="${project}"
        aria-label="${name} · ${label} · ${p[key]} görev" ${p[key] ? '' : 'disabled'}>
        <span>${label}</span><b>${p[key]}</b></button>`,
        )
        .join('')}
    </li>`;
    })
    .join('');
}

export function openEfficiency(tasks, onChoose) {
  if (document.getElementById('task-efficiency')) return;
  const actor = D().me;
  const totals = summary(tasks);
  const projects = projectRows(tasks);
  const dialog = document.createElement('dialog');
  dialog.id = 'task-efficiency';
  dialog.setAttribute('translate', 'no');
  dialog.setAttribute('aria-labelledby', 'te-title');
  dialog.setAttribute('aria-describedby', 'te-scope');
  dialog.innerHTML = `<header><h2 id="te-title">Görev verimliliği</h2>
    <button type="button" class="te-close" aria-label="Raporu kapat" autofocus>${ic('x', 20)}</button></header>
    <div class="te-body">
      <p id="te-scope">Rol, proje, arama ve ayrıntılı filtreler geçerlidir. Hızlı durum filtresi raporu etkilemez.</p>
      ${
        totals.all
          ? `
        <div class="te-overview">
          <div class="te-total">${ring(totals.rate)}<b>${totals.percent}</b>
            <div><h3>Tamamlanma oranı</h3><p>${completionText(totals)}.</p></div>
            <button type="button" data-te-status="all">Tümünü gör ${ic('arrow-up-right', 15)}</button>
          </div>
          <div class="te-counts">
            ${buckets
              .map(
                ([key, label, icon]) => `<button type="button" data-te-status="${key}" ${totals[key] ? '' : 'disabled'}>
            <span>${ic(icon, 16)}${label}</span><b>${totals[key]}</b></button>`,
              )
              .join('')}
          </div>
        </div>
        <p class="te-hint">Geciken ve incelemedeki görevler açık görevlere dahildir.</p>
        <div class="te-tools"><h3>Projeler <span>${projects.length}</span></h3>
          <select aria-label="Projeleri sırala">
            <option value="late">Önce gecikenler</option><option value="all">En çok görev</option>
            <option value="rate">En yüksek tamamlanma</option><option value="name">Proje adı</option>
          </select>
        </div>
        <div class="te-columns" aria-hidden="true"><span>Proje ve tamamlanma</span>${buckets.map(([, label]) => `<span>${label}</span>`).join('')}</div>
        <ul aria-label="Projelere göre görevler">${projectList(projects, 'late')}</ul>`
          : `<div class="te-empty">${ic('list-filter', 30)}<h3>Bu seçimde görev yok</h3><p>Bir filtreyi kaldırarak veya aramayı değiştirerek tekrar deneyin.</p></div>`
      }
    </div>`;
  dialog.querySelector('select')?.addEventListener('change', (e) => {
    dialog.querySelector('ul').innerHTML = projectList(projects, e.target.value);
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog || event.target.closest('.te-close')) return dialog.close();
    const button = event.target.closest('[data-te-status]');
    if (!button || button.disabled) return;
    const { teStatus: status, teProject: project } = button.dataset;
    dialog.close();
    if (actor === D().me) onChoose(project ? { status, project } : { status });
  });
  dialog.addEventListener('keydown', (e) => e.stopPropagation());
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.appendChild(dialog);
  dialog.showModal();
}
