import { esc } from '../core/utils.js';
import { orgTaskAction, agentIntakeAction } from '../erp-bridge.js';
import { agentPolicy, agentReport } from '../../../../ajan-ofisi/task2-agent-policy.mjs';
import './org-routing.css';

const options = units => units.map(unit => `<option value="${esc(unit.id)}">${esc(unit.path)}</option>`).join('');
const btn = (label, action, id = '') => `<button type="button" class="btn btn-secondary" data-agent-action="${action}" data-id="${esc(id)}">${label}</button>`;
const stamp = time => new Intl.DateTimeFormat('tr-TR', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul',
}).format(new Date(time));

export async function openAgentIntake(initialId) {
  if (document.querySelector('#task2-agent')) return;
  const dialog = document.createElement('dialog');
  dialog.id = 'task2-agent';
  dialog.className = 'org-routing';
  dialog.setAttribute('aria-label', 'Ajan ve koordinatör');
  dialog.innerHTML = `<header><h2>Ajan ve koordinatör</h2>${btn('Kapat','close')}</header>
    <p role="alert" class="org-error" hidden></p><section class="org-body"><p>Kaynak doğrulanıyor…</p></section>`;
  document.body.append(dialog);
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  dialog.showModal();
  const body = dialog.querySelector('.org-body');
  const alert = dialog.querySelector('[role="alert"]');
  let busy = false;
  let catalog;

  async function run(fn) {
    if (busy) return;
    busy = body.inert = true;
    alert.hidden = true;
    try { await fn(); }
    catch (error) { alert.textContent = error.message || 'İşlem başarısız.'; alert.hidden = false; }
    finally { busy = body.inert = false; }
  }

  async function home(message = '') {
    catalog = await agentIntakeAction('directory');
    const queue = catalog.coordinator ? await agentIntakeAction('list') : [];
    body.innerHTML = `${message ? `<p role="status">${esc(message)}</p>` : ''}
      ${btn('Yenile','home')}
      ${catalog.sources.some(unit => unit.desks.length) ? btn('Koordinatöre ilet','new') : ''}
      ${catalog.coordinator ? `<h3>Koordinatör takibi</h3><ul class="org-list">${queue.map(row => {
        const item = agentReport(row);
        return `<li><button type="button" data-agent-action="read" data-id="${esc(row.id)}">
          <strong>${esc(item.title)} · ${esc(item.state)}</strong><span>${esc(item.waiting)}</span>
        </button></li>`;
      }).join('')}</ul>${queue.length ? '' : '<p>Bekleyen ajan kaydı yok.</p>'}` : ''}
      ${!catalog.coordinator && !catalog.sources.some(unit => unit.desks.length) ? '<p>Bu hesap için koordinatör birimi tanımlı değil.</p>' : ''}`;
  }

  function submitForm() {
    const units = catalog.sources.filter(unit => unit.desks.length);
    body.innerHTML = `${btn('Listeye dön','home')}<form class="org-form" data-action="submit">
      <h3>Koordinatöre ilet</h3>
      <label>Gönderen birim<select name="source_unit" required>${options(units)}</select></label>
      <label>Koordinatör birimi<select name="desk_id" required></select></label>
      <label>Konu<select name="category">${Object.entries(agentPolicy).filter(([id]) => id !== 'review' && id !== 'sales').map(([id,item]) =>
        `<option value="${id}">${esc(item.title)}</option>`).join('')}</select></label>
      <label>Kaynak kayıt numarası<input name="source_ref" maxlength="120" required></label>
      <label>Talimat veya gerekli işlem<textarea name="summary" maxlength="800" rows="4" required></textarea></label>
      <label class="org-check"><input type="checkbox" name="safety" value="true"><span>Araç güvenliği riski var</span></label>
      <button class="btn btn-primary">Koordinatör kuyruğuna ekle</button>
    </form>`;
    const form = body.querySelector('form');
    const update = () => {
      form.elements.desk_id.innerHTML = options(units.find(unit => unit.id === form.elements.source_unit.value)?.desks ?? []);
      form.elements.safety.disabled = form.elements.category.value !== 'complaint';
      if (form.elements.safety.disabled) form.elements.safety.checked = false;
    };
    form.addEventListener('change', event => {
      if (['source_unit','category'].includes(event.target.name)) update();
    });
    update();
  }

  async function detail(id, message = '') {
    const row = await agentIntakeAction('read', { id });
    const policy = agentPolicy[row.category];
    const targets = row.can_route ? (await orgTaskAction('directory')).sources.find(unit => unit.id === row.desk_id)?.targets ?? [] : [];
    const units = row.target_unit ? targets.filter(unit => unit.id === row.target_unit) : targets;
    body.innerHTML = `${btn('Listeye dön','home')}
      ${message ? `<p role="status">${esc(message)}</p>` : ''}
      <h3>${esc(policy.title)} · ${esc(row.source_ref)}</h3>
      <p class="org-text">${esc(row.summary)}</p>
      ${row.risk_note && row.risk_note !== row.summary ? `<p class="org-text"><strong>Güvenlik güncellemesi</strong> · ${esc(row.risk_note)}</p>` : ''}
      <p>Önerilen ekip · ${esc(row.safety ? 'Merkez operasyon ve ilgili şube' : policy.team)}</p>
      <p>${esc(policy.step)}</p>
      ${row.source_resolved ? '<p>Kaynak kayıt sonuçlandı. TASK2 teslimini doğrulayın.</p>' : ''}
      <p>İç kabul hedefi · ${stamp(row.response_due)}<br>İlerleme hedefi · ${stamp(row.progress_due)}</p>
      ${row.task_id ? btn('TASK2 görevini aç','task',row.task_id) : ''}
      ${row.can_route && !units.length ? '<p>Yönlendirme için yetkili bir alıcı birim ve aktif yönetici gerekli.</p>' : ''}
      ${row.can_route && units.length ? `<form class="org-form" data-action="route" data-id="${esc(row.id)}">
        <label>Yönlendirilecek birim<select name="target_id" required><option value="">Ekip seçin</option>${options(units)}</select></label>
        <button class="btn btn-primary">Ekibe görev ata</button></form>` : ''}`;
  }

  dialog.addEventListener('click', event => {
    const button = event.target.closest('[data-agent-action]');
    if (!button) return;
    const { agentAction, id } = button.dataset;
    if (agentAction === 'close') { dialog.close(); return; }
    void run(async () => {
      if (agentAction === 'home') await home();
      if (agentAction === 'new') submitForm();
      if (agentAction === 'read') await detail(id);
      if (agentAction === 'task') {
        const { openOrgRouting } = await import('./org-routing.js');
        dialog.close();
        await openOrgRouting(id);
      }
    });
  });
  dialog.addEventListener('submit', event => {
    event.preventDefault();
    const { action, id } = event.target.dataset;
    const data = Object.fromEntries(new FormData(event.target));
    void run(async () => {
      if (action === 'submit') {
        const result = await agentIntakeAction('submit', data);
        await home(result.risk_upgraded ? 'Güvenlik riski mevcut koordinatör kaydına işlendi.' :
          result.duplicate ? 'Bu kaynak kaydı daha önce kuyruğa alınmış.' : 'Talimat koordinatör kuyruğuna alındı.');
      } else {
        await agentIntakeAction('route', { id, ...data });
        await detail(id, 'Görev seçilen ekibe atandı.');
      }
    });
  });
  await run(() => initialId ? detail(initialId) : home());
  if (!alert.hidden) body.innerHTML = btn('Listeye dön','home');
}
