// Separate RPC observation, job, report generation and upstream data clocks.
const minute = 60_000;
const unknown = 'Doğrulanamadı';
const parse = value => typeof value === 'string' && /T.*(Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
const age = (value, at) => {
  const ms = parse(at) - parse(value);
  return Number.isFinite(ms) && ms >= 0 ? ms / minute : null;
};
const stamp = (value, at) => age(value, at) === null ? unknown :
  new Date(value).toLocaleString('tr-TR', {timeZone:'Europe/Istanbul',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',second:'2-digit'});
function evidence(row,key,at,empty){
  if(!row || row.health_version!==1) return stamp(row?.[key],at);
  if(row.job_found===false) return 'Zamanlayıcı bulunamadı';
  if(!Object.hasOwn(row,key)) return 'Alan gelmedi';
  if(row[key]===null) return empty;
  return age(row[key],at)===null ? 'Tarih tutarsız' : stamp(row[key],at);
}
function failureLabel(row,at,open) {
  const failure = evidence(row,'last_failure_at',at,open?'Hata · bitiş bekleniyor':'Kayıtlı hata yok');
  if(age(row?.last_failure_at,at)===null) return failure;
  if(open) return 'Hata · '+failure;
  const recovered = age(row.last_success_at,at)!==null && parse(row.last_success_at)>parse(row.last_failure_at);
  return failure+(recovered?' · Toparlandı':'');
}
export function reviewSignals(h, at) {
  const elapsed=age(h?.last_success_at,at);
  const google=age(h?.last_google_success_at,at);
  const verified=h?.health_version===1;
  const failed=h?.status==='failed' || (h?.status==='running' && age(h.last_failure_at,at)!==null &&
    (h.last_success_at===null || parse(h.last_failure_at)>parse(h.last_success_at)));
  const issues=[];
  if(failed) issues.push('Son çalışmada hata var');
  if(h?.enabled===false) issues.push('Otomatik takip duraklatıldı');
  else if(h?.enabled!==true || elapsed===null) issues.push(verified?'Başarı zamanı bekleniyor':'Durum doğrulanamadı');
  else if(elapsed>15) issues.push('Son çalışma gecikti');
  else if(h.status==='running') issues.push('Çalışma sürüyor');
  else if(h.status!=='succeeded' && !failed) issues.push('Durum doğrulanamadı');
  return {
    summary:issues.join(' · ') || 'Otomatik takip çalışıyor',failed,
    delay:h?.enabled===false?'Duraklatıldı':h?.enabled!==true || elapsed===null?
      (verified?'Başarı zamanı yok':unknown):elapsed>15?'Gecikti · 15 dk aşıldı':'15 dk içinde',
    source:google===null ? (verified?(h.last_google_success_at===null?'Senkronizasyon kaydı yok':'Zaman bilgisi geçersiz'):unknown):
      google>1440?'Eski · 24 saati aştı':'Son 24 saat içinde',
    sourceReady:google!==null && google<=1440,
    google:evidence(h,'last_google_success_at',at,'Senkronizasyon kaydı yok'),
    success:evidence(h,'last_success_at',at,'Kayıtlı başarı yok'),
    failure:verified?failureLabel(h,at,failed):failed?stamp(h.last_finished_at,at):unknown,
    started:evidence(h,'last_started_at',at,'Başlangıç kaydı yok')
  };
}
export function reporterSignals(s, at) {
  const elapsed=age(s?.last_run,at), sinceSuccess=age(s?.last_success_at,at);
  const verified=s?.health_version===1;
  const running=['starting','connecting','sending','running'].includes(s?.last_status);
  const failed=s?.last_status==='failed' || (running && s?.last_completed_status==='failed');
  const late=s?.active===true && (elapsed>12 || sinceSuccess>12 || (running && age(s.last_attempt_at,at)>12));
  const delay=s?.job_found===false?'Zamanlayıcı bulunamadı':s?.active===false?'Etkin kayıt yok':
    s?.active!==true?unknown:elapsed===null?(verified?'Bitiş bekleniyor':unknown):
    late?'Gecikme · Süre 12 dk sınırını aştı':verified && sinceSuccess===null?'Başarı bekleniyor':'Son 12 dk içinde';
  const result=failed?'Hata':s?.last_completed_status==='succeeded' && sinceSuccess!==null?'Başarılı':
    s?.last_completed_status===null?'Bitiş bekleniyor':'Sonuç bilgisi yok';
  const summary=[s?.active===false||s?.job_found===false?delay:null,running?'Çalışıyor':null,
    !running||failed?result:null,late?'Gecikti':null].filter(Boolean).join(' · ');
  const day=/^\d{4}-\d{2}-\d{2}$/.test(s?.latest_daily_for)?s.latest_daily_for.split('-').reverse().join('.'):'';
  return {
    last:evidence(s,'last_run',at,'Bitiş kaydı yok'),
    success:evidence(s,'last_success_at',at,'Kayıtlı başarı yok'),
    failure:failureLabel(s,at,failed),delay,summary,failed,late,
    attempt:evidence(s,'last_attempt_at',at,'Deneme kaydı yok'),
    daily:day ? day+' dönemi · '+evidence(s,'latest_daily_at',at,'Üretim kaydı yok'):'Günlük rapor kaydı yok'
  };
}
export function schedulerLabel(s,at) {
  const r=reporterSignals(s,at);
  return [s?.active===true?'Etkin · 5 dakikada kontrol':s?.active===false?'Etkin kayıt yok':'Ayar okunamadı',
    r.summary,'Son bitiş '+r.last,'Son başarı '+r.success,'Son hata '+r.failure].join(' · ');
}

// Only health signals and an aggregate decision count are retained.
let report,review;
export function observeReporter(data) {
  report=data ? {at:data.checked_at,seen:Date.now(),owner:data.is_owner===true,
    signals:reporterSignals(data.scheduler,data.checked_at),
    count:data.reports.filter(r=>r.status==='decision_pending').length} : null;
  paint();
}
export function observeReviews(data) {
  review=data?.health ? {at:data.checked_at,seen:Date.now(),signals:reviewSignals(data.health,data.checked_at)} : null;
  paint();
}
const recent=state=>state && Number.isFinite(parse(state.at)) && Date.now()-state.seen<=90_000;
function paint(){
  const host=document.querySelector('#ops-status');
  if(!host)return;
  const r=recent(report)?report:null, a=recent(review)?review:null;
  const rs=r?.signals, h=a?.signals;
  const noReview=review?'Yorum okuması güncelliğini yitirdi':'Yorum verisine erişilemedi';
  document.querySelector('#ops-brief').textContent=!r?'Rapor okuması bekleniyor':
    ['Raportör · '+rs.summary,h?'Nilüfer · '+h.summary:noReview,h?'Google · '+h.source:null].filter(Boolean).join('  /  ');
  const lines=!r?[['Raportör',report?'Okuma 90 saniyeyi aştı. Güncelleyin.':'Yeni bir okuma bekleniyor']]:r.owner?
    [['CEO kararları',r.count+' kayıt'],['Raportör · son başarı',rs.success],['Raportör · son hata',rs.failure],
     ['Son günlük rapor',rs.daily],['Yorum takibi',h?.summary],['Yorum · son başarı',h?.success],
     ['Yorum · son hata',h?.failure],['Google · son senkronizasyon',h?.google]]:
    [['Raportör · son deneme',rs.attempt],['Son bitiş',rs.last],['Son başarılı kontrol',rs.success],['Son hata',rs.failure],
     ['Raportör · zamanlama',rs.delay],['Son günlük rapor',rs.daily],
     ['Nilüfer · son deneme',h?.started],['Nilüfer · son başarı',h?.success],
     ['Yorum · son hata',h?.failure],['Yorum · başarı aralığı',h?.delay],
     ['Google · son senkronizasyon',h?.google],['Google · veri yaşı',h?.source]];
  const cells=lines.map(([name,value])=>{
    const item=document.createElement('div'),title=document.createElement('small'),status=document.createElement('strong');
    title.textContent=name;
    status.textContent=value??noReview;
    item.append(title,status);
    return item;
  });
  host.replaceChildren(...cells);
  document.querySelector('#ops-note').textContent=
    'Türkiye saati · Başarılı kontrol, rapor teslimini göstermez. '+
    (h?.sourceReady && r?'':'Google verisini doğrulamadan karar için kullanmayın. ')+
    (r?'Raportör okuması '+stamp(r.at,r.at)+'. ':'')+
    (a && r?'Yorum okuması '+stamp(a.at,a.at)+'.':'');
}
if(typeof document!=='undefined' && document.querySelector('#ops-status')){
  paint();
  document.addEventListener('visibilitychange',paint);
  setInterval(()=>{if(!document.hidden)paint();},15000);
}
