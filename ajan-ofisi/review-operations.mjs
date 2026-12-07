import { officeRpc } from './reporter-api.mjs?v=review-operations-1';

export const reasonLabels = {
  auth_recheck: 'Taslak sağlayıcısı için tek bir kontrollü deneme.',
  moderation: 'Google moderasyonu bekleniyor. Deneme sınırı dolduysa koordinatör Google İşletme Profili üzerinden durumu inceler.',
  conflict: 'Google’daki mevcut yanıt taslaktan farklı ve korundu.',
  verify: 'Google yayın sonucu denetleniyor.',
  draft_retry: 'Taslak hazırlığı yeniden deneniyor.',
  draft_technical: 'Taslak hazırlığında teknik işlem gerekiyor.',
  publication_error: 'Yayın denemesi koordinatör incelemesinde.',
  google_rejected: 'Google yanıtı reddetti.',
  human_approval: 'Yanıt taslağı insan onayı bekliyor.',
  revision: 'İade edilen taslak yeniden hazırlanacak.',
  legal: 'Hukuki bekletme kaydı açık.',
};
const actionLabels = {
  automatic_followup_started: 'Otomatik takibe alınan',
  coordinator_assigned: 'Koordinatöre atanan',
  verification_attempt: 'Google doğrulama denemesi',
  draft_retry_attempt: 'Taslak hazırlama denemesi',
  retry_exhausted: 'Deneme sınırında koordinatöre aktarılan',
  case_resolved: 'Sonuçlanan takip işi',
  existing_reply_preserved: 'Mevcut yanıtı korunup kapatılan',
  management_requested: 'Yönetim kararı istenen',
  management_returned: 'Koordinatöre iade edilen',
  draft_failed: 'Taslak hatası',
  publish_failed: 'Yayın incelemesine dönen',
};
export const reviewText = value => String(value ?? '').replace(/[&<>"']/g, char => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
));
const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' });
export function reviewTime(value) {
  return Number.isFinite(Date.parse(value)) ? date.format(new Date(value)) : 'Kayıt yok';
}
export function operationsHealth(health, checkedAt) {
  if (!health || !Number.isFinite(Date.parse(checkedAt))) return 'Durum doğrulanamadı';
  if (!health.enabled) return 'Otomatik takip duraklatıldı';
  if (!Number.isFinite(Date.parse(health.last_success_at)) ||
      Date.parse(checkedAt) - Date.parse(health.last_success_at) > 15 * 60_000) return 'Son çalışma gecikti';
  if (health.status === 'failed') return 'Son çalışmada hata var';
  return 'Otomatik takip çalışıyor';
}
export async function reviewOperations(action = 'read', entry, note) {
  const data = await officeRpc('office_review_operations', {
    p_action: action,
    ...(entry ? { p_item: entry.work_item_id, p_revision: entry.revision, p_note: note || null } : {}),
  });
  if (action === 'read' && !Array.isArray(data.cases)) throw Error('Yorum kaynağı doğrulanamadı.');
  return data;
}
export function reviewWorkLink(id) {
  return './?review=' + encodeURIComponent(id);
}
export function renderDailyReport(report) {
  if (!report) return '<p>Yönetime henüz günlük yorum raporu gelmedi.</p>';
  const data = report.snapshot || {};
  const actions = Object.entries(actionLabels).filter(([key]) => Number(data.actions?.[key]) > 0);
  const verified = reviewText(data.verified ?? '—');
  const closed = reviewText(data.open_at_close ?? '—');
  const carried = reviewText(data.carried_open ?? '—');
  const coverage = Date.parse(data.coverage_since);
  const incomplete = !Number.isFinite(coverage) || coverage > Date.parse(report.local_date + 'T00:00:00+03:00');
  return `<h3>${reviewText(report.local_date)} · Günlük sonuç</h3>
   <p><strong>${verified}</strong> doğrulanmış yayın
     ${incomplete ? '· Bu dönem için kuyruk geçmişi kısmi' : `· <strong>${closed}</strong> gün sonunda açık · <strong>${carried}</strong> devreden`}</p>
   ${actions.length ? `<ul>${actions.map(([key, label]) => `<li>${label} · ${reviewText(data.actions[key])}</li>`).join('')}</ul>` : ''}
   <details><summary>Teslim geçmişi</summary>
     <p>Üretim ${reviewTime(report.generated_at)} · Kural tabanlı koordinatör kontrolü ${reviewTime(report.coordinator_processed_at)}
     · Yönetim paneline teslim ${reviewTime(report.management_presented_at)}</p>
   </details>`;
}
function decisionCard(entry, management) {
  const reason = reasonLabels[entry.reason] || 'İş gerekçesini inceleyin.';
  const canPreserve = entry.reason === 'conflict';
  const operation = management ? 'return' : 'escalate';
  return `<article class="review-ops-card" data-case="${reviewText(entry.work_item_id)}">
   <strong>${reason}</strong>
   ${management && entry.rating ? `<p>${reviewText(entry.rating)}/5 · ${reviewTime(entry.review_date)} · ${reviewText(entry.comment_excerpt || 'Yalnız yıldız değerlendirmesi')}</p>` : ''}
   ${management && entry.rejection_reason ? `<p>Önceki iade gerekçesi “${reviewText(entry.rejection_reason)}”</p>` : ''}
   ${entry.decision_note ? `<p>${reviewText(entry.decision_note)}</p>` : ''}
   <details><summary>İş ve kanıt</summary>
     <p>${reviewText(entry.owner)} · Son deneme ${reviewTime(entry.last_attempt_at)} · ${reviewText(entry.attempts)} otomatik deneme</p>
     <a href="${reviewWorkLink(entry.work_item_id)}">Yorum kaydını incele ↗</a>
   </details>
   ${canPreserve ? '<button type="button" data-review-ops-action="preserve">Mevcut yanıtı koru ve işi kapat</button>' : ''}
   <details><summary>${management ? 'Koordinatöre iade et' : 'Üst yönetim kararı iste'}</summary>
     <form data-review-ops-action="${operation}"><label>${management ? 'İade gerekçesi' : 'Neden ve istenen karar'}
       <textarea name="reason" required minlength="12" maxlength="500" rows="3"></textarea></label>
       <button>${management ? 'İade et' : 'Kararı yönetim masasına ilet'}</button></form>
   </details>
  </article>`;
}
function mount(host) {
  const sheet = document.createElement('link');
  sheet.rel = 'stylesheet';
  sheet.href = new URL('./review-operations.css?v=1', import.meta.url);
  document.head.append(sheet);
  host.innerHTML = '<h2>Nilüfer yorum operasyonu</h2><p data-ops-feedback role="status">Güncel durum okunuyor…</p><div data-ops-content></div>';
  const feedback = host.querySelector('[data-ops-feedback]');
  const content = host.querySelector('[data-ops-content]');
  let entries = [], writing = false, reading = false;
  async function refresh() {
    if (reading) return;
    reading = true;
    try {
      const data = await reviewOperations();
      entries = data.cases;
      const management = data.is_management === true;
      const myCases = entries.filter(entry => entry.state === (management ? 'management' : 'coordinator'));
      const technical = entries.filter(entry => entry.state === 'automatic').length;
      content.innerHTML = `<p><strong>${operationsHealth(data.health, data.checked_at)}</strong> · Son başarılı çalışma ${reviewTime(data.health?.last_success_at)} · Bugün ${reviewText(data.completed_today)} sonuçlanan iş</p>
        <h3>${management ? 'Senden beklenen' : 'Koordinatör işleri'}</h3>
        ${myCases.length ? myCases.map(entry => decisionCard(entry, management)).join('') : '<p>Bekleyen karar yok.</p>'}
        ${!management && technical ? `<p>${technical} işi ajan otomatik takip ediyor.</p><ul>${entries.filter(entry=>entry.state==='automatic').map(entry=>`<li>${reasonLabels[entry.reason] || 'Otomatik takip'} Sonraki kontrol ${reviewTime(entry.next_attempt_at)}</li>`).join('')}</ul>` : ''}
        ${renderDailyReport(data.daily)}`;
      if (!writing) feedback.textContent = '';
    } catch (error) {
      content.replaceChildren();
      feedback.textContent = error.message;
    } finally {
      reading = false;
    }
  }
  async function decide(target, note) {
    if (writing || reading) return;
    const entry = entries.find(item => item.work_item_id === target.closest('[data-case]')?.dataset.case);
    if (!entry) return;
    writing = true;
    host.querySelectorAll('button').forEach(button => { button.disabled = true; });
    feedback.textContent = 'Karar kaydediliyor…';
    try {
      const result = await reviewOperations(target.dataset.reviewOpsAction, entry, note);
      feedback.textContent = result.state === 'resolved'
        ? 'Google’daki yanıt korunarak iş kapatıldı.'
        : result.state === 'management' ? 'Karar yönetim masasına iletildi.' : 'İş koordinatöre iade edildi.';
      await refresh();
    } catch (error) {
      feedback.textContent = error.message;
    } finally {
      writing = false;
      host.querySelectorAll('button').forEach(button => { button.disabled = false; });
    }
  }
  host.addEventListener('click', event => {
    const button = event.target.closest('button[data-review-ops-action]');
    if (button) decide(button);
  });
  host.addEventListener('submit', event => {
    if (!event.target.matches('form[data-review-ops-action]')) return;
    event.preventDefault();
    decide(event.target, new FormData(event.target).get('reason'));
  });
  refresh();
  setInterval(() => {
    if (!writing && !document.hidden && !host.contains(document.activeElement)) refresh();
  }, 30_000);
}
if (typeof document !== 'undefined') {
  const summary = document.querySelector('[data-review-operations]');
  if (summary) mount(summary);
}
