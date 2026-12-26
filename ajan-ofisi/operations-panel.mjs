// Salt okunur görünüm. Raportör ve Nilüfer'in mevcut okuma döngülerini kullanır.
const minute = 60_000;
const unknown = 'Doğrulanamadı';
const parse = value => typeof value === 'string' && /T.*(Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
const age = (value, at) => {
  const ms = parse(at) - parse(value);
  return Number.isFinite(ms) && ms >= 0 ? ms / minute : null;
};
const stamp = (value, at) => age(value, at) === null ? unknown :
  new Date(value).toLocaleString('tr-TR', {timeZone:'Europe/Istanbul',day:'2-digit', month:'short',hour:'2-digit',minute:'2-digit'});

export function reviewSignals(h, at) {
  const elapsed = age(h?.last_success_at, at);
  const google = age(h?.last_google_success_at, at);
  const issues = [];
  if (h?.status === 'failed') issues.push('Son çalışmada hata var');
  if (h?.enabled === false) issues.push('Otomatik takip duraklatıldı');
  else if (h?.enabled !== true || elapsed === null) issues.push('Durum doğrulanamadı');
  else if (elapsed > 15) issues.push('Son çalışma gecikti');
  else if (h.status === 'running') issues.push('Çalışma sürüyor');
  else if (h.status !== 'succeeded' && h.status !== 'failed') issues.push('Durum doğrulanamadı');
  return {
    summary: issues.join(' · ') || 'Otomatik takip çalışıyor',
    failed: h?.status === 'failed',
    delay: h?.enabled === false ? 'Duraklatıldı' : h?.enabled !== true || elapsed === null ? unknown :
      elapsed > 15 ? 'Gecikti · 15 dk aşıldı' : '15 dk içinde',
    source: google === null ? unknown : google > 1440 ? 'Eski · 24 saati aştı' : 'Son 24 saat içinde',
    sourceReady: google !== null && google <= 1440
  };
}

export function reporterSignals(s, at) {
  const elapsed = age(s?.last_run, at);
  return {
    last: stamp(s?.last_run, at),
    success: stamp(s?.last_success_at, at),
    failure: stamp(s?.last_failure_at, at),
    delay: s?.active === false ? 'Etkin kayıt yok' : s?.active !== true || elapsed === null ? unknown :
      elapsed > 12 ? 'Son bitiş 12 dk aştı' : 'Son 12 dk içinde'
  };
}

// Yalnız izinli alanları bellekte tut. Raporlar veya yorum metinleri burada saklanmaz.
let report, review;
export function observeReporter(data) {
  report = data ? { at:data.checked_at, seen:Date.now(), owner:data.is_owner === true,
    signals:reporterSignals(data.scheduler,data.checked_at),
    count:data.reports.filter(r=>r.status==='decision_pending').length } : null;
  paint();
}
export function observeReviews(data) {
  const h = data?.health;
  review = data ? {at:data.checked_at, seen:Date.now(), signals:reviewSignals(h,data.checked_at),
    success:stamp(h?.last_success_at,data.checked_at), google:stamp(h?.last_google_success_at,data.checked_at),
    failure:h?.status === 'failed' ? stamp(h.last_finished_at,data.checked_at) : null} : null;
  paint();
}
const recent = state => state && Number.isFinite(parse(state.at)) && Date.now()-state.seen <= 90_000;
function paint() {
  const host = document.querySelector('#ops-status');
  if (!host) return;
  const r = recent(report) ? report : null;
  const a = recent(review) ? review : null;
  const badge = document.querySelector('#ops-brief');
  const summary = !r ? 'Rapor okuması doğrulanamadı' : !a ? 'Yorum okuması doğrulanamadı' :
    [a.signals.summary, 'Google · '+a.signals.source].join('  /  ');
  badge.textContent = summary;
  const executive = r?.owner;
  const lines = !r ? [['Raportör','Yeni bir okuma bekleniyor']] : executive ?
    [['CEO kararları',r.count+' kayıt'],['Raportör · son başarı',r.signals.success],
     ['Yorum takibi',a?.signals.summary],['Google verisi',a?.signals.source]] :
    [['Raportör · son bitiş',r.signals.last],['Son başarılı kontrol',r.signals.success],
     ['Son hata',r.signals.failure],['Bitiş sıklığı',r.signals.delay],
     ['Nilüfer · son başarı',a?.success],['Yorum hatası',a?.signals.failed ? 'Hata · '+a.failure : 'Geçmiş doğrulanamadı'],
     ['Başarı aralığı',a?.signals.delay],['Google verisi',a ? a.signals.source+' · '+a.google : unknown]];
  const cells = lines.map(([name,value])=>{
    const item=document.createElement('div');
    const title=document.createElement('small');
    const status=document.createElement('strong');
    title.textContent=name;
    status.textContent=value ?? unknown;
    item.append(title,status);
    return item;
  });
  host.replaceChildren(...cells);
  document.querySelector('#ops-note').textContent =
    'Son bitiş, başarılı çalışma veya rapor teslimi anlamına gelmez. ' +
    (a?.signals.sourceReady && r ? '' : 'Google verisini doğrulamadan karar için kullanmayın. ')+
    (r ? 'Raportör okuması '+stamp(r.at,r.at)+'. ' : '')+
    (a && r ? 'Yorum okuması '+stamp(a.at,a.at)+'.' : '');
}
if (typeof document !== 'undefined' && document.querySelector('#ops-status')) {
  paint();
  document.addEventListener('visibilitychange',paint);
  setInterval(()=>{ if(!document.hidden)paint(); }, 15000);
}
