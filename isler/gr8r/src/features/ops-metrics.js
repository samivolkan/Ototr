// The owner of the next action changes at submission. Do not count a submitted
// deliverable as late work for the branch while headquarters is reviewing it.
const istanbul = { timeZone: 'Europe/Istanbul' };
const localDay = new Intl.DateTimeFormat('sv-SE', istanbul);
const humanDate = new Intl.DateTimeFormat('tr-TR', { ...istanbul, day: 'numeric', month: 'short' });
const clock = new Intl.DateTimeFormat('tr-TR', { ...istanbul, hour: '2-digit', minute: '2-digit' });
export const formatDay = (stamp) =>
  stamp && Number.isFinite(Date.parse(stamp)) ? humanDate.format(new Date(stamp)) : 'Tarih yok';
export const formatTime = (stamp) =>
  stamp && Number.isFinite(Date.parse(stamp)) ? formatDay(stamp) + ' · ' + clock.format(new Date(stamp)) : '';
export const statusName = {
  pending: 'Kabul bekliyor',
  accepted: 'İşlemde',
  returned: 'Düzeltmede',
  submitted: 'Onay bekliyor',
  declined: 'Reddedildi',
  closed: 'Onaylandı',
  cancelled: 'İptal edildi',
};
export const historyName = {
  create: 'Görev atandı',
  accept: 'Şube kabul etti',
  return: 'Düzeltme istendi',
  decline: 'Şube reddetti',
  check: 'Kontrol güncellendi',
  attach: 'Belge eklendi',
  assign: 'Sorumlu değişti',
  reassign: 'Sorumlu değişti',
  comment: 'Not eklendi',
  note: 'Not eklendi',
  submit: 'Sonuç teslim edildi',
  close: 'Merkez onayladı',
  cancel: 'İptal edildi',
};
const stageEvent = {
  pending: 'create',
  accepted: 'accept',
  returned: 'return',
  submitted: 'submit',
  declined: 'decline',
  closed: 'close',
  cancelled: 'cancel',
};
const dayDelta = (date, due) => Math.round((Date.parse(date) - Date.parse(due)) / 86400000);
export function age(stamp, now = Date.now()) {
  const minutes = Math.max(0, Math.floor((now - Date.parse(stamp)) / 60000));
  if (!Number.isFinite(minutes)) return '—';
  if (minutes < 60) return minutes + ' dk';
  if (minutes < 1440) return Math.floor(minutes / 60) + ' sa ' + (minutes % 60) + ' dk';
  return Math.floor(minutes / 1440) + ' gün';
}
export function metric(t, now = Date.now()) {
  const branch = ['pending', 'accepted', 'returned'].includes(t.status);
  const review = t.status === 'submitted';
  const finished = ['closed', 'cancelled'].includes(t.status);
  const events = [...(t.events || [])].sort((a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at));
  const event = events.find((e) => e.action === stageEvent[t.status]);
  const from = event?.occurred_at || t.updated_at || t.created_at;
  const last = events.find((e) => e.action === 'submit');
  const days = t.due_on ? dayDelta(localDay.format(new Date(now)), t.due_on) : null;
  const late = branch && days > 0;
  const deliveryDays =
    last && t.due_on && Number.isFinite(Date.parse(last.occurred_at))
      ? dayDelta(localDay.format(new Date(last.occurred_at)), t.due_on)
      : null;
  const total = t.checklist?.length || 0,
    done = t.checklist?.filter((x) => x.done).length || 0;
  const owner =
    review || t.status === 'declined' ? t.source_name || 'Genel Merkez' : branch ? t.owner_name || t.target_name : '';
  const waiting = age(from, now);
  const reason =
    {
      pending: 'Görev henüz kabul edilmedi.',
      accepted: done < total ? total - done + ' kontrol maddesi bekliyor.' : 'Sonuç bekleniyor.',
      returned: 'Düzeltme sonrası yeniden teslim gerekiyor.',
      submitted: 'Şube teslim etti. Merkez kararı bekleniyor.',
      declined: 'Ret gerekçesini inceleyin.',
      closed: 'Teslim onaylandı.',
      cancelled: 'Görev iptal edildi.',
    }[t.status] || '';
  const next = {
    pending: 'Kabul et',
    accepted: 'Teslim et',
    returned: 'Yeniden teslim et',
    submitted: 'İncele',
    declined: 'Ret gerekçesi',
    closed: 'Geçmişi aç',
    cancelled: 'Geçmişi aç',
  }[t.status];
  return {
    ...t,
    events,
    branch,
    review,
    finished,
    late,
    days,
    total,
    done,
    last,
    from,
    deliveryDays,
    owner,
    waiting,
    reason,
    next,
    stage: event,
    label: statusName[t.status] || t.status,
    needFile: t.require_evidence && !t.evidence?.length,
    dueLabel: late
      ? days + ' gün gecikti'
      : branch && days === 0
        ? 'Bugün'
        : branch && days === -1
          ? 'Yarın'
          : formatDay(t.due_on),
  };
}
export function rank(a, b) {
  const index = (t) =>
    t.late ? 0 : t.status === 'returned' ? 1 : t.review ? 2 : t.status === 'declined' ? 3 : t.branch ? 4 : 5;
  return (
    index(a) - index(b) || (a.due_on || 'z').localeCompare(b.due_on || 'z') || String(a.from).localeCompare(String(b.from))
  );
}
export function batches(rows) {
  const map = new Map();
  for (const row of rows) {
    const id = row.batch_id || row.id;
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(row);
  }
  return [...map]
    .map(([id, jobs]) => ({
      id,
      jobs,
      title: jobs[0].title,
      created: jobs[0].created_at,
      closed: jobs.filter((j) => j.status === 'closed').length,
      review: jobs.filter((j) => j.review).length,
      late: jobs.filter((j) => j.late).length,
    }))
    .sort((a, b) => String(b.created).localeCompare(String(a.created)));
}
export function toCsv(rows) {
  const cell = (value) => {
    let s = String(value ?? '')
      .replace(/[\r\n]+/g, ' ')
      .replaceAll('"', '""');
    if (/^[\s\uFEFF]*[=+@-]/.test(s)) s = "'" + s;
    return '"' + s + '"';
  };
  const grid = [
    [
      'Dağıtım',
      'Görev',
      'Şube',
      'Sorumlu',
      'Durum',
      'Termin',
      'Şubede gecikme (gün)',
      'Sıradaki sorumlu',
      'Aşama başlangıcı (İstanbul)',
      'Kontroller',
      'Belge adedi',
      'Görev kimliği',
    ],
    ...rows.map((j) => [
      j.batch_id,
      j.title,
      j.target_name,
      j.owner_name,
      j.label,
      j.due_on,
      j.late ? j.days : 0,
      j.owner,
      formatTime(j.from),
      j.done + ' / ' + j.total,
      j.evidence?.length || 0,
      j.id,
    ]),
  ];
  return '\uFEFF' + grid.map((row) => row.map(cell).join(';')).join('\r\n');
}
