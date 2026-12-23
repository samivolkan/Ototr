export const branches = ['nilufer', 'inegol', 'gebze'];
export function selectGoogleSources(data, url) {
  const clean=s=>String(s||'').replace(/\/$/,'');
  const inventory=data.inventory?.branches?.find(b=>clean(b.url)===clean(url));
  if(!inventory)return {known:false};
  const key=inventory.url;
  const performance=data.performance?.byBranch?.[key]||null;
  const profile=data.profiles?.rows?.find(r=>clean(r.url)===clean(key))||null;
  return {known:true, performance, period:data.performance?{start:data.performance.start,end:data.performance.end}:null,
    profile:profile?.checked&&!profile.error?profile:null, profileError:profile?.error||null};
}
export const risks = [
  ['Yorum teşviki ve seçici talep', 'Yalnız memnun müşterilerden veya ödül karşılığı yorum istemek Google kurallarına aykırıdır.', 'Kaçının'],
  ['Sahte veya yönlendirilmiş yorum', 'Belirli yıldız, anahtar kelime ya da hazır metin dayatmayın. Gerçek deneyim için tarafsız davet kullanın.', 'Kaçının'],
  ['Sahte şube ve adres', 'Gerçek olmayan konum, yinelenen profil veya yanıltıcı adres profil kısıtlaması doğurabilir.', 'Kaçının'],
  ['Bağlantı ağları ve gizli metin', 'PBN, gizli HTML ve sıralama amaçlı bağlantı satın alma spam riski taşır.', 'Kaçının'],
  ['Şehir sayfası çoğaltma', 'Her sayfaya gerçek şube bilgisi ve özgün fayda ekleyin. Benzer geçiş sayfaları risklidir.', 'İnceleme gerekli'],
  ['Yön tarifi etkileşimi', 'Yapay veya organize yön tarifi hareketini sıralama taktiği olarak kullanmayın.', 'Kaçının'],
  ['Kesin sıralama ve AI iddiaları', 'İlk üç veya AI görünürlüğü garanti edilemez. Ölçüm yöntemini ve belirsizliği kaydedin.', 'Kanıt gerekli'],
  ['Dizin ve basın bağlantıları', 'İşletmeyle ilgili gerçek dizinleri seçin. Toplu kayıt ve ücretli bağlantıların niteliğini inceleyin.', 'İnceleme gerekli']
];
export const plan = [
  ['İlk hafta', 'Şube kimliğini doğrula', 'GBP adı, adresi, telefonu, çalışma saatleri, kategori ve web adresini yetkili profil ile karşılaştır.'],
  ['İlk hafta', 'Teknik sayfayı kontrol et', 'HTTP, canonical, H1, JSON-LD, telefon ve şube dizini bağlantısını incele.'],
  ['2–4. hafta', 'Görünürlüğü ölç', 'Aynı sorgu, konum, cihaz ve saat koşullarıyla geo-grid başlangıç ölçümü al. GSC sayfa verisini ayrı incele.'],
  ['2–4. hafta', 'Yorum sürecini denetle', 'Tüm gerçek müşterilere tarafsız davet sun. Yanıtları ve açık şikâyetleri takip et.'],
  ['5–8. hafta', 'Yerel içerik ve kayıtlar', 'Yalnız hizmet verilen bölgelerde özgün bilgi üret. NAP tutarlılığını güvenilir kaynaklarla karşılaştır.'],
  ['9–12. hafta', 'Sonuçları karşılaştır', 'Aynı geo-grid noktalarını ve eşit GSC dönemlerini karşılaştır. AI cevaplarını soru, tarih ve kaynakla kaydet.']
];

function csvRows(text) {
  const rows = []; let row = [], field = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '"') {
      if (quoted && s[i + 1] === '"') { field += '"'; i++; }
      else quoted = !quoted;
    } else if (!quoted && c === ',') { row.push(field.trim()); field = ''; }
    else if (!quoted && (c === '\n' || c === '\r')) {
      if (c === '\r' && s[i + 1] === '\n') i++;
      row.push(field.trim()); if (row.some(Boolean)) rows.push(row);
      row = []; field = '';
    } else field += c;
  }
  if (quoted) throw Error('CSV tırnakları kapanmamış.');
  row.push(field.trim()); if (row.some(Boolean)) rows.push(row);
  return rows;
}
export function parseGrid(text) {
  const [header, ...rows] = csvRows(text);
  const required = ['branch', 'query', 'lat', 'lon', 'rank', 'date'];
  if (!header || required.some(k => !header.includes(k))) throw Error('CSV başlıkları branch,query,lat,lon,rank,date olmalı.');
  if (rows.length > 20000) throw Error('En fazla 20.000 satır yükleyin.');
  const seen = new Set();
  return rows.map((row, index) => {
    const r = Object.fromEntries(required.map(k => [k, row[header.indexOf(k)] ?? '']));
    const lat = Number(r.lat), lon = Number(r.lon), rank = r.rank.toUpperCase()==='NR'?null:Number(r.rank);
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(r.date) && !Number.isNaN(Date.parse(r.date)) && new Date(r.date).toISOString().slice(0, 10) === r.date;
    if (!branches.includes(r.branch) || !r.query || !r.lat || !r.lon || !r.rank ||
        !Number.isFinite(lat) || Math.abs(lat) > 90 || !Number.isFinite(lon) || Math.abs(lon) > 180 ||
        (rank!==null&&(!Number.isInteger(rank) || rank < 1 || rank > 1000)) || !validDate) throw Error('Geçersiz CSV satırı ' + (index + 2));
    const key = JSON.stringify([r.branch, r.query, lat, lon, r.date]);
    if (seen.has(key)) throw Error('Yinelenen ölçüm, satır ' + (index + 2));
    seen.add(key);
    return {...r, lat, lon, rank};
  });
}
export function compareGrid(rows, branch) {
  const groups = new Map();
  for (const r of rows.filter(r => r.branch === branch)) {
    if (!groups.has(r.query)) groups.set(r.query, new Map());
    const dates = groups.get(r.query);
    if (!dates.has(r.date)) dates.set(r.date, []);
    dates.get(r.date).push(r);
  }
  return [...groups].map(([query, dates]) => {
    const keys = [...dates.keys()].sort(), latest = dates.get(keys.at(-1)), previous = dates.get(keys.at(-2)) || [];
    const point = r => JSON.stringify([r.lat, r.lon]);
    const old = new Map(previous.map(r => [point(r), r.rank]));
    const matched = latest.filter(r => old.has(point(r)));
    const top3 = list => list.length ? list.filter(r => r.rank!==null&&r.rank <= 3).length / list.length : null;
    return {query, date: keys.at(-1), previousDate: keys.at(-2) || null, points: latest.length,
      top3: top3(latest), matched: matched.length, matchedTop3: top3(matched),
      previousMatchedTop3: top3(matched.map(r => ({rank: old.get(point(r))})))};
  });
}
