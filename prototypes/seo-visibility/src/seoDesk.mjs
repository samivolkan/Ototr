import { combine, errors } from './searchModel.mjs';
export const site = 'sc-domain:ototr.com';
export const endpoint = 'https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/seo-search';
const messages = {
  ...errors,
  ONLY_OWNER: 'Şube bağlantısını ve model incelemesini Google bağlantı sahibi yönetebilir.',
  WRONG_SITE: 'Bu adres seçilen mülkle eşleşmiyor veya bağlı Google hesabının okuma yetkisi yok.',
  BAD_URL: 'Sorgu ve # işareti içermeyen tam bir HTTPS adresi girin.',
  BAD_LABEL: '2 ile 80 karakter arasında bir şube adı girin.',
  BAD_DATES: 'Başlangıç ve bitiş tarihini kontrol edin. Tek seferde en fazla 366 gün seçebilirsiniz.',
  DUPLICATE: 'Bu adres zaten bağlı. Şubeler bölümünden düzenleyin.',
  CONFLICT: 'Kayıt başka bir oturumda değişti. Durumu yenileyin.',
  AUTOMATIC: 'Bu şube otomatik listede zaten takip ediliyor.',
  INVALID_FILTER: 'Tarih, filtre veya ülke kodunu kontrol edin.',
  AI_NOT_READY: 'Sunucudaki model bağlantısı hazır değil.',
  AI_WAIT: 'Yeni bir model incelemesi için son denemeden sonra 5 dakika geçmeli.',
  AI_LIMIT: 'Model hizmetinin kullanım sınırına ulaşıldı.',
  AI_ERROR: 'Yapay zekâ yanıtı tamamlanamadı. Önceki inceleme korundu.',
  STALE: 'Güncel bir inceleme için önce Google verilerini yenileyin.',
  LINK_LIMIT: 'Bu kurulumda ek bağlantı sınırı 15. Mevcut bağlantıları düzenleyebilirsiniz.',
  MISSING_RESULT: 'Google bu URL için bir dizin sonucu döndürmedi.',
  GOOGLE_403: 'Google bu mülk veya rapor için erişim vermedi. Hesap iznini kontrol edin.',
  GOOGLE_400: 'Google tarih veya filtre birleşimini kabul etmedi. Filtreleri daraltıp tekrar deneyin.'
};
export const errorText = (e) => messages[e] || 'İşlem tamamlanamadı. Bağlantıyı kontrol edip yeniden deneyin.';
export async function api(action, body = {}, signal) {
  let getter = window.OTOTRGetERPAuthSession;
  if (
    !getter &&
    window.parent !== window &&
    document.referrer &&
    new URL(document.referrer).origin === location.origin
  )
    getter = window.parent.OTOTRGetERPAuthSession;
  const session = await getter?.();
  if (!session?.access_token) throw Error('LOGIN');
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
    cache: 'no-store',
    signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(110000)]) : AbortSignal.timeout(110000),
    body: JSON.stringify({ ...body, action })
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.error || 'SERVICE_ERROR');
  return result;
}
export const day = (v, d) => new Date(Date.parse(v + 'T12:00:00Z') + d * 86400000).toISOString().slice(0, 10);
export const span = (start, end) => Math.round((Date.parse(end) - Date.parse(start)) / 86400000) + 1;
export function series(report) {
  if (!report?.start || !report?.end) return [];
  const a = new Map(report.days?.map((d) => [d.key, d])),
    b = new Map(report.priorDays?.map((d) => [d.key, d]));
  return Array.from({ length: span(report.start, report.end) }, (_, i) => {
    const date = day(report.start, i),
      old = report.prevStart ? day(report.prevStart, i) : null;
    return { date, old, current: a.get(date), previous: b.get(old) };
  });
}
export function branches(data) {
  const manual = data?.links || [];
  const auto = combine(data)
    .filter((r) => r.branch)
    .map((r) => ({
      ...r,
      property: site,
      name: r.branch.name,
      report: data.performance?.byBranch?.[r.url],
      period: data.performance
    }));
  return [
    ...auto,
    ...manual
      .filter((x) => !auto.some((b) => b.url === x.url))
      .map((l) => ({
        url: l.url,
        name: l.label,
        state: 'unknown',
        property: l.property,
        manual: l,
        report: l.snapshot?.report,
        period: l.snapshot,
        metric: l.snapshot?.report?.total,
        ...l.snapshot?.check
      }))
  ];
}
export const stages = { open: 'Açık', doing: 'Çalışılıyor', review: 'Kontrol bekliyor', done: 'Tamamlandı' };
export function findings(data) {
  const rows = combine(data),
    all = branches(data),
    items = [];
  const by = new Map(data?.work?.map((x) => [x.fingerprint, x]));
  function add(r, k, rank, title, evidence, action, verify) {
    const fingerprint =
      k +
      '|' +
      r.url +
      '|' +
      (r.changedAt || r.state || '') +
      (k === 'decline' || k === 'ctr' ? '|' + (r.period?.end || '') : '');
    const saved = by.get(fingerprint);
    items.push({
      fingerprint,
      rank,
      title,
      evidence,
      action,
      verify,
      url: r.url,
      stage: saved?.stage || 'open',
      at: saved?.updated_at,
      manual: r.manual
    });
  }
  for (const r of [...rows, ...all.filter((x) => x.manual)]) {
    if (r.state === 'excluded') {
      const http = /403|404|5\d\d/.test(r.reason || '');
      add(
        r,
        'index',
        http || r.branch ? 1 : 2,
        http ? 'Google tarama kaydında erişim hatası' : 'Dizine girmeyen sayfa',
        r.reason || 'Google dizininde bulunamadı',
        http
          ? 'Son tarama gününü kontrol edin. Search Console’da canlı test yapın. Hata sürerse sunucunun yanıtını inceleyin.'
          : 'İlgili sayfalardan bağlantıları, özgün içeriği ve standart adresi kontrol edin.',
        'URL denetimini yenileyin. Yeni tarama tarihi ve dizin sonucunu karşılaştırın.'
      );
    } else if (r.state === 'unknown')
      add(
        r,
        'inspect',
        1,
        'Dizin durumu doğrulanamadı',
        r.error || 'Henüz güvenilir sonuç yok',
        'URL denetimini yeniden çalıştırın ve mülk iznini kontrol edin.',
        'Google’ın tarihli bir sonuç döndürdüğünü kontrol edin.'
      );
    if (r.canonical && r.canonical !== r.url)
      add(
        r,
        'canonical',
        2,
        'Google farklı bir standart adres seçti',
        r.canonical,
        'Kanonik etiket, yönlendirme ve iç bağlantıları karşılaştırın.',
        'Google’ın seçtiği adresin hedef adresle aynı olduğunu kontrol edin.'
      );
  }
  for (const r of all) {
    const a = r.report?.total,
      b = r.report?.previous;
    if (r.branch && !r.branch.inSitemap)
      add(
        r,
        'missing',
        1,
        'Şube site haritasında yok',
        r.name,
        'Şube URL’sini yayımlanmış site haritasına ekleyin.',
        'Sonraki envanterde şube satırının durumuna bakın.'
      );
    if (!a || r.manual?.last_error) continue;
    if (a.impressions >= 100 && a.ctr < 0.02)
      add(
        r,
        'ctr',
        2,
        r.name + ' · Tıklama fırsatı',
        a.impressions +
          ' gösterim, ' +
          a.clicks +
          ' tıklama · %' +
          (a.ctr * 100).toLocaleString('tr-TR', { maximumFractionDigits: 2 }),
        'Yüksek gösterim alan sorguları açın. Başlık ve açıklamanın bu aramalarla uyumunu değerlendirin.',
        'İzleyen 28 günde aynı sorgulardaki tıklama oranını ve konumu kıyaslayın.'
      );
    if (b?.clicks >= 5 && a.clicks <= 0.75 * b.clicks)
      add(
        r,
        'decline',
        1,
        r.name + ' · Tıklama düşüşü',
        b.clicks + ' → ' + a.clicks + ' tıklama',
        'Cihaz ve sorgulara göre önceki dönemi karşılaştırın. Kaybın hangi aramalardan geldiğini belirleyin.',
        'Sonraki eşit dönemde kayıp sorguların tıklamalarını yeniden kontrol edin.'
      );
  }
  return items.sort((a, b) => (a.stage === 'done') - (b.stage === 'done') || a.rank - b.rank);
}
export function csv(name, rows) {
  const str = rows
    .map((row) =>
      row
        .map(
          (v) =>
            '"' +
            String(v ?? '')
              .replace(/^[\s]*[=+@\-\t\r]/, "'$&")
              .replaceAll('"', '""') +
            '"'
        )
        .join(';')
    )
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', str], { type: 'text/csv;charset=utf-8' }));
  link.download = name + '.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
