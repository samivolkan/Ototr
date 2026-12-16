import React, { useRef, useEffect, useState } from 'react';
import {
  ChartLine,
  Buildings,
  Globe,
  MagnifyingGlass,
  Plugs,
  ArrowClockwise,
  ArrowSquareOut,
  DownloadSimple,
  ChartBar,
  MapPin,
  Brain,
  Plus,
  CaretRight,
  CheckCircle,
  ArrowRight,
  TrendUp,
  ShieldCheck,
  List,
  X,
  Funnel,
  LinkSimple
} from '@phosphor-icons/react';
import { LineChart, Line, CartesianGrid, Tooltip, ResponsiveContainer, XAxis, YAxis } from 'recharts';
import { HostedSources } from './HostedSources';
import { combine, counts, errors, filterPages, states } from './searchModel.mjs';
import { nf } from './format';
import { api, branches, site, errorText, day as move, span, series, stages, findings, csv } from './seoDesk.mjs';

const consoleURL = 'https://search.google.com/search-console?resource_id=sc-domain%3Aototr.com';
const tabs = [
  ['overview', 'Genel bakış', ChartBar],
  ['analysis', 'Performans', ChartLine],
  ['index', 'Dizin takibi', Globe],
  ['inspect', 'URL denetimi', MagnifyingGlass],
  ['branches', 'Şubeler', Buildings],
  ['ai', 'Yapay zekâ', Brain],
  ['ga', 'Analytics', TrendUp],
  ['local', 'Yerel ve reklamlar', MapPin],
  ['sources', 'Bağlantılar', Plugs]
];
const dt = (v) =>
  v
    ? new Date(v).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Europe/Istanbul' })
    : '—';
const day = (v) => (v ? v.split('-').reverse().join('.') : '—');
const pct = (n) => (n == null ? '—' : '%' + nf(n * 100, 2));
const show = (k, v) => (k === 'ctr' ? pct(v) : nf(v, k === 'position' ? 1 : 0));
const titles = { clicks: 'Tıklama', impressions: 'Gösterim', ctr: 'Tıklama oranı', position: 'Ort. konum' };
const err = (e) => errors[e] || 'Veri alınamadı (' + e + ').';
const path = (u) => new URL(u).pathname;
function Status({ v }) {
  return <span className={'sc-pill ' + v}>{states[v] || states.unknown}</span>;
}
function Empty({ children }) {
  return <div className="sc-empty">{children || 'Bu kapsamda Google verisi yok.'}</div>;
}
function Block({ title, sub, action, children }) {
  return (
    <section className="sc-block">
      <header>
        <div>
          <h2>{title}</h2>
          {sub && <small>{sub}</small>}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}
function Grid({ headers, rows }) {
  return rows.length ? (
    <div className="sc-scroll">
      <table>
        <thead>
          <tr>
            {headers.map((x) => (
              <th key={x}>{x}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((x, j) => (
                <td key={j}>{x}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  );
}
function exportIndex(rows) {
  const csv = [
    ['Sayfa', 'Tür', 'Dizin', 'Son Google kaydı', 'Denetim', 'Tarama', 'Google standart URL', 'Tıklama', 'Gösterim'],
    ...rows.map((r) => [
      r.url,
      r.kind,
      states[r.state],
      r.reason || r.error,
      dt(r.checked),
      dt(r.crawl),
      r.canonical,
      r.metric?.clicks,
      r.metric?.impressions
    ])
  ]
    .map((row) =>
      row
        .map(
          (s) =>
            '"' +
            String(s ?? '')
              .replace(/^[=+@\-\t\r]/, "'$&")
              .replaceAll('"', '""') +
            '"'
        )
        .join(';')
    )
    .join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }));
  link.download = 'ototr-dizin.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function MatchDialog({ data, branch, close, commit }) {
  const dlg = useRef(),
    r = useRequest(),
    save = useRequest();
  const binding = data.seo_profile_map?.[branch.url];
  const [key, choose] = useState(binding?.key || '');
  const load = () => r.run('profilesList', { url: branch.url });
  useEffect(() => {
    dlg.current.showModal();
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, []);
  const options = r.result?.options || [];
  const chosen = options.find((x) => x.key === key);
  const submit = (selected) =>
    save.run('profileBind', { key: selected, revision: r.result.revision, url: branch.url }, (v) => {
      close();
      commit(v, 'İşletme profili eşleştirmesi kaydedildi.');
    });
  return (
    <dialog
      ref={dlg}
      className="sd-dialog"
      aria-label="İşletme profili eşleştirme"
      onCancel={(e) => {
        e.preventDefault();
        if (!save.busy) close();
      }}
    >
      <div className="sd-heading">
        <h2>{branch.name} · İşletme Profili</h2>
        <button aria-label="Kapat" disabled={save.busy} className="sd-icon" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        Google hesabınızın erişebildiği OTOTR kayıtları listelenir. Başka bir şubeye ayrılmış profiller seçilemez. Bu
        işlem yalnızca ERP raporunu etkiler.
      </p>
      <Notice r={r} />
      {r.result && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (chosen) submit(chosen.key);
          }}
        >
          <label>
            Google işletme kaydı
            <select
              value={chosen ? key : ''}
              onChange={(e) => choose(e.target.value)}
              disabled={save.busy || !options.length}
            >
              <option value="">Profil seçin</option>
              {options.map((x) => (
                <option value={x.key} key={x.key}>
                  {x.title} · {x.area}
                </option>
              ))}
            </select>
          </label>
          {chosen && (
            <div className="sc-progress">
              <strong>{chosen.title}</strong>
              <small>{chosen.area}</small>
            </div>
          )}
          {!options.length && (
            <div className="sc-alert">Bu hesapta seçilebilecek başka OTOTR profili bulunamadı.</div>
          )}
          <small>
            Seçtiğiniz kaydın adını ve adresini şubeyle karşılaştırın. Google performans verisi doğrulanırsa bağlantı
            kaydedilir.
          </small>
          <button type="submit" className="sc-primary" disabled={!chosen || save.busy}>
            Profili doğrula ve bağla
          </button>
          {binding && (
            <button type="button" disabled={save.busy} onClick={() => submit('')}>
              Otomatik eşleştirmeye dön
            </button>
          )}
        </form>
      )}
      <Notice r={save} />
      <div className="sd-trow">
        <button className="sc-link" disabled={save.busy || r.busy} onClick={load}>
          Yeniden listele
        </button>
        <External url="https://business.google.com/locations">Google işletmelerini aç</External>
      </div>
    </dialog>
  );
}
function ProfileSummary({ data, commit, report, inv }) {
  const [branch, set] = useState(null);
  const list = (inv?.branches || []).map((b) => ({
    name: b.name,
    url: b.url,
    ...report?.rows?.find((r) => r.url === b.url)
  }));
  return (
    <Block title="Google İşletme Profili · Şubeler" sub="Son 28 gün · Google rapor gecikmesi için son üç gün hariç">
      <Grid
        headers={['Şube', 'Dönem', 'Telefon tıklaması', 'Yol tarifi', 'Web sitesi tıklaması', 'Kontrol']}
        rows={list.map((r) => [
          <>
            {r.name}
            <small>
              {data.seo_profile_map?.[r.url] ? 'Manuel eşleştirme' : 'Otomatik eşleştirme'}
              {r.profileTitle && ' · ' + r.profileTitle}
            </small>
          </>,
          r.checked ? day(r.start) + ' – ' + day(r.end) : '—',
          nf(r.calls),
          nf(r.directions),
          nf(r.website),
          <>
            {r.error ? err(r.error) : r.checked ? 'Veri alındı' : 'Bekliyor'}
            <small>{r.checked ? (r.error ? 'Son geçerli kayıt ' : '') + dt(r.checked) : ''}</small>
            {data.canConnect && (
              <button className="sc-link" onClick={() => set(r)}>
                {r.error || !r.checked ? 'Profil bağla' : 'Profili yönet'}
              </button>
            )}
          </>
        ])}
      />
      <p>
        Telefon tıklamaları ve yol tarifi istekleri etkileşimdir. Google’ın tek bir işletme kaydıyla eşleştirilemeyen
        şubelerin değerleri boş kalır.
      </p>
      {branch && <MatchDialog data={data} branch={branch} close={() => set(null)} commit={commit} />}
    </Block>
  );
}

const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles' }).format(new Date());
const types = {
  web: 'Web',
  image: 'Görsel',
  video: 'Video',
  news: 'Haberler',
  discover: 'Keşfet',
  googleNews: 'Google Haberler'
};
const dimensions = {
  query: 'Sorgular',
  page: 'Sayfalar',
  country: 'Ülkeler',
  device: 'Cihazlar',
  searchAppearance: 'Arama görünümü',
  date: 'Tarihler'
};
const devices = { DESKTOP: 'Masaüstü', MOBILE: 'Mobil', TABLET: 'Tablet' };
const normalized = (v) => v.toLocaleLowerCase('tr-TR').replaceAll('ı', 'i');
const account = (b) => ({ property: b?.property || site, linkId: b?.manual?.id });
const urlLabel = (u) => (u.startsWith('https://ototr.com/') ? path(u) : u.replace(/^https:\/\//, ''));
function External({ url, children }) {
  return /^https?:\/\//.test(url) ? (
    <a href={url} target="_blank" rel="noreferrer">
      {children || urlLabel(url)} <ArrowSquareOut />
    </a>
  ) : (
    <span>{url}</span>
  );
}
function useRequest() {
  const [state, set] = useState({}),
    gen = useRef(0),
    controller = useRef();
  useEffect(
    () => () => {
      gen.current++;
      controller.current?.abort();
    },
    []
  );
  async function run(action, args, done) {
    const count = ++gen.current;
    controller.current?.abort();
    controller.current = new AbortController();
    set({ busy: true });
    try {
      const result = await api(action, args, controller.current.signal);
      if (count === gen.current) {
        set({ result });
        done?.(result);
      }
    } catch (e) {
      if (count === gen.current) set({ error: errorText(e.message) });
    }
  }
  return {
    ...state,
    run,
    reset: () => {
      gen.current++;
      controller.current?.abort();
      set({});
    }
  };
}
function Notice({ r }) {
  return r.error ? (
    <div className="sc-alert" role="alert">
      {r.error}
    </div>
  ) : r.busy ? (
    <div className="sc-progress" role="status">
      Google kaydı kontrol ediliyor…
    </div>
  ) : null;
}
function Picker({ all, value, change }) {
  return (
    <select aria-label="Şube seçimi" value={value} onChange={(e) => change(e.target.value)}>
      <option value="">Tüm site · ototr.com</option>
      {all.map((r) => (
        <option key={r.url} value={r.url}>
          {r.name}
          {r.manual ? ' · ' + new URL(r.url).host : ''}
        </option>
      ))}
    </select>
  );
}
function Delta({ k, a, b }) {
  if (a == null || b == null) return <small>Karşılaştırma verisi yok</small>;
  const diff = a - b;
  const color = k === 'position' ? -diff : diff;
  const fmt = k === 'ctr' ? nf(Math.abs(diff) * 100, 2) + ' puan' : nf(Math.abs(diff), k === 'position' ? 1 : 0);
  return (
    <small className="sd-diff">
      <b className={color > 0 ? 'positive' : color < 0 ? 'negative' : ''}>
        {diff > 0 ? '+' : diff < 0 ? '−' : ''}
        {fmt}
      </b>{' '}
      önceki {show(k, b)}
    </small>
  );
}
function Metrics({ report, metric, change }) {
  return (
    <div className="sd-metrics">
      {Object.entries(titles).map(([k, label]) => (
        <button key={k} aria-pressed={metric === k} onClick={() => change(k)}>
          <span>
            <i />
            {label}
          </span>
          <strong>{show(k, report?.total?.[k])}</strong>
          <Delta k={k} a={report?.total?.[k]} b={report?.previous?.[k]} />
        </button>
      ))}
    </div>
  );
}
function Graph({ report, metric }) {
  const hasPrior = !!report?.priorDays?.length;
  const data = series(report);
  return (
    <Block
      title={titles[metric] + ' eğilimi'}
      sub={day(report?.start) + ' – ' + day(report?.end)}
      action={
        <div className="sd-legend">
          <span>Seçili dönem</span>
          {hasPrior && <span>Önceki dönem</span>}
        </div>
      }
    >
      {report?.days?.length ? (
        <div className="sd-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ right: 28, left: 0, top: 10, bottom: 1 }}>
              <CartesianGrid vertical={false} stroke="#e7ebf4" strokeDasharray="4 4" />
              <XAxis
                dataKey="date"
                tickFormatter={(v) => day(v).slice(0, 5)}
                minTickGap={29}
                axisLine={false}
                tickLine={false}
                tickMargin={10}
              />
              <YAxis
                reversed={metric === 'position'}
                tickFormatter={(v) => (metric === 'ctr' ? pct(v) : nf(v, 1))}
                width={64}
                axisLine={false}
                tickLine={false}
                tickMargin={10}
              />
              <Tooltip
                content={({ active, payload }) =>
                  !active || !payload?.length ? null : (
                    <div className="sd-tip">
                      {payload.map((p) => (
                        <div key={p.name}>
                          {day(p.payload[p.name])} · <b>{show(metric, p.value)}</b>
                        </div>
                      ))}
                    </div>
                  )
                }
              />
              {hasPrior && (
                <Line
                  name="old"
                  dataKey={'previous.' + metric}
                  stroke="#099589"
                  strokeDasharray="5 4"
                  strokeWidth={2}
                  dot={false}
                  isAnimationActive={false}
                />
              )}
              <Line
                name="date"
                dataKey={'current.' + metric}
                stroke="#6747db"
                strokeWidth={2.6}
                dot={report.days.length <= 7 ? { r: 3 } : false}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <Empty>Bu dönemde kesinleşmiş günlük ölçüm bulunmuyor.</Empty>
      )}
    </Block>
  );
}
function Overview({ data, all, selected, choose, go, examine, items }) {
  const [metric, change] = useState('clicks');
  const b = all.find((v) => v.url === selected),
    period = b ? b.period : data.performance;
  const report = b ? b.report : data.performance?.site;
  const rows = b ? [b] : combine(data),
    n = counts(rows);
  const scope = b ? items.filter((x) => x.url === b.url) : items;
  const pending = scope.filter((x) => x.stage !== 'done');
  return (
    <>
      <div className="sd-heading">
        <div>
          <h2>{b?.name || 'Organik arama'}</h2>
          <small>
            Google Search Console · Web · {day(period?.start)} – {day(period?.end)} · {dt(period?.at)} itibarıyla
          </small>
        </div>
        <div className="sc-tools">
          <Picker all={all} value={b?.url || ''} change={choose} />
          <button onClick={() => go('analysis')}>
            <Funnel /> Dönemi değiştir
          </button>
        </div>
      </div>
      {b?.manual?.last_error && (
        <div className="sc-alert">Son başarılı dönem gösteriliyor. {errorText(b.manual.last_error)}</div>
      )}
      <Metrics report={report} metric={metric} change={change} />
      <div className="sc-split">
        <Graph
          report={{ ...report, start: period?.start, end: period?.end, prevStart: period?.prevStart }}
          metric={metric}
        />
        <Block
          title={b ? 'Şube URL’si' : 'Google dizini'}
          sub={b ? urlLabel(b.url) : rows.length + ' adres · ' + dt(data.inspections?.at)}
          action={
            <button
              className="sd-icon"
              aria-label="Dizin ayrıntısı"
              onClick={() => (b ? examine(b.url, b) : go('index'))}
            >
              <ArrowRight />
            </button>
          }
        >
          {b ? (
            <div className="sd-detail">
              <Status v={b.state} />
              <p>{b.reason || 'Denetim bekleniyor'}</p>
              <small>Son tarama {dt(b.crawl)}</small>
              <button onClick={() => examine(b.url, b)}>
                Kaydı incele <CaretRight />
              </button>
            </div>
          ) : (
            <div className="sc-index">
              <div className="sd-track" aria-label="Dizin dağılımı">
                {Object.keys(states).map((k) => (
                  <i key={k} className={k} style={{ width: (100 * n[k]) / (rows.length || 1) + '%' }} />
                ))}
              </div>
              {Object.entries(states).map(([k, name]) => (
                <button key={k} onClick={() => go('index', k)}>
                  <span className={'sd-dot ' + k}>{name}</span>
                  <strong>
                    {rows.length ? n[k] : '—'} <CaretRight />
                  </strong>
                </button>
              ))}
            </div>
          )}
        </Block>
      </div>
      <div className="sd-callout">
        <Brain weight="duotone" />
        <div>
          <strong>{pending.length ? pending.length + ' açık SEO bulgusu' : 'SEO kontrolleri'}</strong>
          <small>
            {pending[0]
              ? pending[0].title + ' · ' + urlLabel(pending[0].url)
              : 'Kaynak durumunu ve son model incelemesini görüntüleyin.'}
          </small>
        </div>
        <button onClick={() => go('ai')}>
          İncele <ArrowRight />
        </button>
      </div>
      {b ? (
        <Block
          title="Şubeye trafik getiren sorgular"
          sub="İlk 10 sorgu"
          action={<button onClick={() => go('analysis')}>Tüm sorgular</button>}
        >
          <Grid
            headers={['Sorgu', ...Object.values(titles)]}
            rows={(report?.queries || [])
              .slice(0, 10)
              .map((q) => [q.key, ...Object.keys(titles).map((k) => show(k, q[k]))])}
          />
        </Block>
      ) : (
        <BranchTable
          all={all}
          select={(u) => {
            choose(u);
            go('analysis');
          }}
          examine={examine}
        />
      )}
    </>
  );
}

function Performance({ data, all, selected, choose, examine }) {
  const b = all.find((q) => q.url === selected);
  const end = data.performance?.end || move(today(), -3);
  const defaults = {
    start: move(end, -27),
    end,
    dimension: 'query',
    type: 'web',
    country: '',
    device: '',
    query: '',
    page: '',
    searchAppearance: '',
    offset: 0
  };
  const [opt, form] = useState(defaults),
    [active, apply] = useState(defaults),
    [term, find] = useState(''),
    [metric, change] = useState('clicks'),
    [order, sort] = useState(['clicks', -1]);
  const r = useRequest();
  const run = (filters) => {
    const x = {
      ...filters,
      query: filters.query.trim(),
      country: filters.country.trim().toLowerCase(),
      page: b?.url || filters.page.trim(),
      exactPage: !!b || !!filters.exactPage
    };
    r.run('explore', { ...x, ...account(b) });
    form(filters);
    apply(filters);
    find('');
    sort(filters.dimension === 'date' ? ['key', 1] : ['clicks', -1]);
  };
  useEffect(() => {
    if (!data.connected_at) return;
    const init = setTimeout(() => run(defaults), 0);
    return () => clearTimeout(init);
  }, []);
  const report = r.result;
  const dirty = JSON.stringify(opt) !== JSON.stringify(active);
  const list = (report?.rows || [])
    .filter((row) => normalized((row.key || '') + ' ' + (devices[row.key] || '')).includes(normalized(term)))
    .sort(
      (a, b) =>
        order[1] * (order[0] === 'key' ? a.key.localeCompare(b.key, 'tr') : (a[order[0]] ?? -1) - (b[order[0]] ?? -1))
    );
  const key = active.dimension;
  function drill(value) {
    if (key === 'date') {
      run({ ...active, start: value, end: value, dimension: 'page', offset: 0 });
      return;
    }
    if (key === 'page' && !/^https:\/\/[^?#]+$/.test(value)) return;
    run({
      ...active,
      [key]: value,
      exactPage: key === 'page' || active.exactPage,
      exactQuery: key === 'query' || active.exactQuery,
      dimension: key === 'query' && !b ? 'page' : active.type === 'discover' ? 'date' : 'query',
      offset: 0
    });
  }
  function update(x) {
    form({ ...opt, ...x, offset: 0 });
  }
  const typeOpt = opt.type;
  const noQuery = ['discover', 'googleNews'].includes(typeOpt);
  return (
    <>
      <div className="sd-heading">
        <div>
          <h2>Arama performansı</h2>
          <small>Kesinleşen Google verileri · Önceki eşit dönemle karşılaştırma</small>
        </div>
        <Picker all={all} value={b?.url || ''} change={choose} />
      </div>
      <form
        className="sc-block sd-query"
        onSubmit={(e) => {
          e.preventDefault();
          run({ ...opt, offset: 0 });
        }}
      >
        <div className="sd-bar">
          {[7, 28, 90, 180, 365].map((n) => (
            <button
              type="button"
              key={n}
              aria-pressed={opt.end === end && span(opt.start, opt.end) === n}
              onClick={() => run({ ...opt, start: move(end, 1 - n), end, offset: 0 })}
            >
              {n} gün
            </button>
          ))}
          <input
            aria-label="Başlangıç tarihi"
            type="date"
            value={opt.start}
            required
            max={opt.end}
            onChange={(e) => update({ start: e.target.value })}
          />
          <input
            aria-label="Bitiş tarihi"
            type="date"
            value={opt.end}
            required
            min={opt.start}
            max={today()}
            onChange={(e) => update({ end: e.target.value })}
          />
          <select
            aria-label="Arama türü"
            value={opt.type}
            onChange={(e) =>
              update({
                type: e.target.value,
                dimension: ['googleNews', 'discover'].includes(e.target.value) ? 'page' : 'query',
                query: '',
                searchAppearance: ''
              })
            }
          >
            {Object.entries(types).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </div>
        <div className="sd-bar sd-flds">
          {!noQuery && (
            <input
              aria-label="Sorgu filtresi"
              placeholder={opt.exactQuery ? 'Tam sorgu' : 'Sorgu içerir…'}
              maxLength={500}
              value={opt.query}
              onChange={(e) => update({ query: e.target.value, exactQuery: false })}
            />
          )}
          {!b && (
            <input
              aria-label="Sayfa filtresi"
              placeholder={opt.exactPage ? 'Tam URL' : 'URL içerir…'}
              maxLength={500}
              value={opt.page}
              onChange={(e) => update({ page: e.target.value, exactPage: false })}
            />
          )}
          <select aria-label="Cihaz filtresi" value={opt.device} onChange={(e) => update({ device: e.target.value })}>
            <option value="">Tüm cihazlar</option>
            {Object.entries(devices).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
          <input
            aria-label="Ülke kodu"
            placeholder="Ülke · TUR"
            pattern="[a-zA-Z]{3}"
            title="Üç harfli ülke kodu"
            maxLength={3}
            value={opt.country}
            onChange={(e) => update({ country: e.target.value })}
          />
          {opt.searchAppearance && (
            <button type="button" onClick={() => update({ searchAppearance: '' })}>
              {opt.searchAppearance} <X />
            </button>
          )}
          <button type="submit" className="sc-primary" disabled={r.busy}>
            <Funnel /> Uygula
          </button>
          <button type="button" onClick={() => run(defaults)}>
            Sıfırla
          </button>
        </div>
        {dirty && <small>Filtre değişti. Sonuçları yenilemek için Uygula’yı seçin.</small>}
      </form>
      <Notice r={r} />
      {report && (
        <>
          <div className="sd-heading">
            <strong>
              {types[active.type]} · {day(report.start)} – {day(report.end)}
            </strong>
            <small>
              Karşılaştırma {day(report.prevStart)} – {day(report.prevEnd)} · {dt(report.at)}
            </small>
          </div>
          <Metrics report={report} metric={metric} change={change} />
          <Graph report={report} metric={metric} />
          <section className="sc-block">
            <div className="sd-tabs">
              {Object.entries(dimensions)
                .filter(([k]) => !(k === 'query' && ['discover', 'googleNews'].includes(active.type)))
                .map(([k, v]) => (
                  <button
                    key={k}
                    aria-pressed={key === k}
                    onClick={() => run({ ...active, dimension: k, offset: 0 })}
                  >
                    {v}
                  </button>
                ))}
            </div>
            <div className="sd-trow">
              <input
                aria-label="Tabloda ara"
                placeholder="Tabloda ara"
                value={term}
                onChange={(e) => find(e.target.value)}
              />
              <small>{nf(list.length)} satır · Bir değeri seçerek ayrıntıya inin</small>
              <button
                disabled={!list.length}
                onClick={() =>
                  csv('ototr-' + key + '-' + active.end, [
                    [
                      dimensions[key],
                      ...Object.values(titles),
                      ...(key === 'date' ? [] : Object.values(titles).map((k) => 'Önceki ' + k))
                    ],
                    ...list.map((r) => [
                      r.key,
                      ...Object.keys(titles).map((k) => show(k, r[k])),
                      ...(key === 'date' ? [] : Object.keys(titles).map((k) => show(k, r.prior?.[k])))
                    ])
                  ])
                }
              >
                <DownloadSimple /> CSV indir
              </button>
            </div>
            {list.length ? (
              <div className="sc-scroll">
                <table>
                  <thead>
                    <tr>
                      {Object.entries({ key: dimensions[key], ...titles }).map(([k, t]) => (
                        <th key={k}>
                          <button className="sc-link" onClick={() => sort([k, order[0] === k ? -order[1] : -1])}>
                            {t} {order[0] === k ? (order[1] > 0 ? '↑' : '↓') : ''}
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {list.map((d) => (
                      <tr key={d.key}>
                        <td>
                          {key === 'page' && (b || !/^https:\/\/[^?#]+$/.test(d.key)) ? (
                            <External url={d.key} />
                          ) : (
                            <button className="sc-link" onClick={() => drill(d.key)}>
                              {key === 'device'
                                ? devices[d.key] || d.key
                                : key === 'date'
                                  ? day(d.key)
                                  : key === 'page'
                                    ? urlLabel(d.key)
                                    : d.key}
                            </button>
                          )}
                          {key === 'page' && /^https:\/\/[^?#]+$/.test(d.key) && (
                            <button
                              className="sd-icon"
                              aria-label={d.key + ' denetimi'}
                              onClick={() => examine(d.key, b)}
                            >
                              <MagnifyingGlass />
                            </button>
                          )}
                        </td>
                        {Object.keys(titles).map((k) => (
                          <td key={k}>
                            {show(k, d[k])}
                            {key !== 'date' && <small>Önceki {show(k, d.prior?.[k])}</small>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty>Bu filtrelerde Google satır döndürmedi.</Empty>
            )}
            <div className="sd-trow">
              <small>
                Google bazı düşük hacimli sorguları gizler. Satırların toplamı genel toplamdan farklı olabilir. Önceki
                dönemin ilk 5.000 satırında eşleşmeyen değerler çizgiyle gösterilir.
              </small>
              {!!(active.offset || report.more) && (
                <>
                  <button disabled={!active.offset} onClick={() => run({ ...active, offset: active.offset - 1000 })}>
                    Önceki
                  </button>
                  <span>
                    {active.offset + 1}–{active.offset + report.rows.length}
                  </span>
                  <button disabled={!report.more} onClick={() => run({ ...active, offset: active.offset + 1000 })}>
                    Sonraki
                  </button>
                </>
              )}
            </div>
          </section>
        </>
      )}
    </>
  );
}
function BranchTable({ all, select, examine, edit }) {
  return (
    <Block title="Şube performansı" sub="Her satır bir açılış sayfasına ait · Son kesinleşen 28 gün">
      <Grid
        headers={['Şube ve sayfa', 'Dizin', ...Object.values(titles), 'Kaynak', 'İşlem']}
        rows={all.map((b) => [
          <>
            <button className="sc-link" onClick={() => select(b.url)}>
              {b.name}
              <CaretRight />
            </button>
            <small>{urlLabel(b.url)}</small>
          </>,
          <>
            <Status v={b.state} />
            {b.manual?.last_error && <small>Eski kayıt · {errorText(b.manual.last_error)}</small>}
          </>,
          ...Object.keys(titles).map((k) => show(k, b.metric?.[k])),
          <>
            {b.manual ? 'Manuel bağlantı' : b.branch?.inSitemap ? 'Site haritası' : 'Şube listesi'}
            <small>
              {b.property} · {day(b.period?.end)}
            </small>
          </>,
          <div className="sc-tools">
            <button onClick={() => examine(b.url, b)}>Denetle</button>
            {edit && b.manual && <button onClick={() => edit(b.manual)}>Düzenle</button>}
          </div>
        ])}
      />
    </Block>
  );
}
function LinkDialog({ data, record, close, commit, connect }) {
  const e = useRequest(),
    s = useRequest(),
    dlg = useRef();
  const [label, name] = useState(record.label || ''),
    [url, address] = useState(record.url || ''),
    [prop, property] = useState(record.property || site),
    [remove, unsave] = useState(false);
  useEffect(() => {
    dlg.current?.showModal();
    if (data.canConnect && data.connected_at)
      s.run('properties', {}, (x) => {
        if (!record.id && !x.sites.some((k) => k.site === site)) property(x.sites[0]?.site || '');
      });
  }, []);
  const sites = s.result?.sites || [];
  const available = sites.some((k) => k.site === prop);
  return (
    <dialog
      className="sd-dialog"
      ref={dlg}
      onCancel={(ev) => {
        ev.preventDefault();
        if (!e.busy) close();
      }}
      aria-label="Şube bağlantısı"
    >
      <div className="sd-heading">
        <h2>{record.id ? 'Şube bağlantısı' : 'Şube ekle ve bağla'}</h2>
        <button className="sd-icon" aria-label="Kapat" disabled={e.busy} onClick={close}>
          <X />
        </button>
      </div>
      <p>SEO takibine bir açılış sayfası ekleyin. Site içeriği, Haritalar ve işletme bilgileri değişmez.</p>
      {!data.canConnect ? (
        <p>Bu işlem için Google bağlantı sahibiyle oturum açılması gerekiyor.</p>
      ) : (
        <>
          <Notice r={s} />
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              if (available && !remove)
                e.run('link', { id: record.id, version: record.source_version, label, url, property: prop }, (v) =>
                  commit(v, 'Şube doğrulandı ve kaydedildi.')
                );
            }}
          >
            <label>
              Şube adı
              <input
                required
                minLength={2}
                maxLength={80}
                placeholder="İl ve ilçe"
                value={label}
                onChange={(v) => name(v.target.value)}
              />
            </label>
            <label>
              Şube sayfası
              <input
                type="url"
                required
                maxLength={500}
                placeholder="https://ototr.com/il/ilce/oto-ekspertiz"
                value={url}
                onChange={(v) => address(v.target.value)}
              />
            </label>
            <label>
              Search Console mülkü
              <select value={available ? prop : ''} required onChange={(v) => property(v.target.value)}>
                <option value="" disabled>
                  Mülk seçin
                </option>
                {sites.map((x) => (
                  <option key={x.site} value={x.site}>
                    {x.site}
                  </option>
                ))}
              </select>
            </label>
            <small>
              Bağlı Google hesabının okuma izni bulunan HTTPS ve alan adı mülkleri listelenir. Kayıt sırasında URL ve
              Google erişimi doğrulanır.
            </small>
            <div className="sc-tools">
              <button
                type="button"
                className="sc-link"
                disabled={s.busy || !data.connected_at}
                onClick={() => s.run('properties', {})}
              >
                Mülkleri yenile
              </button>
              {connect}
            </div>
            <Notice r={e} />
            {record.id && (
              <button type="button" className="sc-link sd-red" disabled={e.busy} onClick={() => unsave(!remove)}>
                {remove ? 'Vazgeç' : 'Takipten çıkar'}
              </button>
            )}
            {remove ? (
              <div className="sc-alert">
                Yalnız bu manuel takip kaydı kaldırılacak.{' '}
                <button
                  type="button"
                  disabled={e.busy}
                  onClick={() =>
                    e.run('unlink', { id: record.id, version: record.source_version }, (v) =>
                      commit(v, 'Takip kaydı kaldırıldı.')
                    )
                  }
                >
                  Kaydı kaldır
                </button>
              </div>
            ) : (
              <button className="sc-primary" disabled={e.busy || !available}>
                <ShieldCheck /> {e.busy ? 'Doğrulanıyor…' : 'Doğrula ve kaydet'}
              </button>
            )}
          </form>
        </>
      )}
    </dialog>
  );
}
function Index({ rows, filter, setFilter, at, examine }) {
  const [term, setTerm] = useState(''),
    [kind, setKind] = useState('');
  const n = counts(rows),
    list = filterPages(rows, filter, kind, term);
  return (
    <Block
      title="Google dizin takibi"
      sub={'Son denetim ' + dt(at) + ' · ' + list.length + ' / ' + rows.length + ' sayfa'}
      action={
        <button disabled={!list.length} onClick={() => exportIndex(list)}>
          <DownloadSimple /> CSV indir
        </button>
      }
    >
      <p>
        Google’ın kaydı son tarama tarihini yansıtır. Özellikle eski hatalarda sayfanın bugünkü durumu farklı
        olabilir.
      </p>
      <div className="sc-filters">
        {Object.entries({ '': 'Tümü', ...states }).map(([v, name]) => (
          <button key={v} aria-pressed={filter === v} onClick={() => setFilter(v)}>
            {name} · {v ? n[v] : rows.length}
          </button>
        ))}
        <select aria-label="Sayfa türü" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Tüm türler</option>
          {['Blog', 'Şube', 'Diğer'].map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
        <input
          aria-label="Sayfa ara"
          placeholder="Adres, şube veya neden ara"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </div>
      <Grid
        headers={['Sayfa', 'Durum', 'Google açıklaması', 'Son tarama', 'Tıklama', 'Gösterim', 'İncele']}
        rows={list.map((r) => [
          <>
            <a href={r.url} target="_blank" rel="noreferrer">
              {path(r.url)} <ArrowSquareOut />
            </a>
            <small>
              {r.kind}
              {r.canonical && r.canonical !== r.url ? ' · Google standart adresi ' + r.canonical : ''}
            </small>
          </>,
          <Status v={r.state} />,
          <>
            {r.reason || (r.error ? err(r.error) : 'Denetim bekleniyor')}
            <small>
              {r.changedAt ? 'Son değişim ' + dt(r.changedAt) + ' · ' : ''}
              {r.checked
                ? 'Kontrol ' + dt(r.checked)
                : r.lastKnown
                  ? 'Önceki durum ' + states[r.lastKnown.state] + ' · ' + dt(r.lastKnown.checked)
                  : ''}
            </small>
          </>,
          dt(r.crawl),
          nf(r.metric?.clicks),
          nf(r.metric?.impressions),
          <button onClick={() => examine(r.url)}>Denetle</button>
        ])}
      />
    </Block>
  );
}
function Inspection({ all, focus, data }) {
  const [url, setUrl] = useState(focus?.url || ''),
    [custom, select] = useState(focus?.b?.manual?.id || '');
  const b = all.find((v) => v.manual?.id === custom && custom),
    r = useRequest(),
    s = useRequest();
  const auto = useRef(false);
  useEffect(() => {
    if (url && !auto.current) {
      auto.current = true;
      r.run('inspect', { url, ...account(b) });
    }
    return () => {
      auto.current = false;
    };
  }, []);
  const info = r.result;
  const words = {
    SUCCESSFUL: 'Başarılı',
    ALLOWED: 'İzin verildi',
    INDEXING_ALLOWED: 'İzin verildi',
    BLOCKED: 'Engellendi',
    BLOCKED_BY_META_TAG: 'Meta etiketi engelliyor',
    BLOCKED_BY_HTTP_HEADER: 'HTTP başlığı engelliyor',
    ACCESS_FORBIDDEN: 'Erişim engeli',
    BLOCKED_4XX: 'HTTP 4xx',
    NOT_FOUND: 'Bulunamadı',
    DESKTOP: 'Masaüstü',
    MOBILE: 'Mobil',
    SERVER_ERROR: 'Sunucu hatası',
    SOFT_404: 'Soft 404',
    ROBOTS_TXT_STATE_UNSPECIFIED: 'Belirtilmedi',
    INDEXING_STATE_UNSPECIFIED: 'Belirtilmedi',
    PAGE_FETCH_STATE_UNSPECIFIED: 'Belirtilmedi',
    CRAWLING_USER_AGENT_UNSPECIFIED: 'Belirtilmedi'
  };
  const val = (x) => words[x] || x || '—';
  return (
    <>
      <Block
        title="URL denetimi"
        sub="Search Console’daki son Google taraması. Canlı test ve dizine ekleme isteği Search Console içinde yapılır."
      >
        <form
          className="sc-filters sd-inspect"
          onSubmit={(e) => {
            e.preventDefault();
            r.run('inspect', { url, ...account(b) });
          }}
        >
          <select
            aria-label="Denetim mülkü"
            value={custom}
            onChange={(e) => {
              select(e.target.value);
              setUrl(all.find((x) => x.manual?.id === e.target.value)?.url || '');
              r.reset();
              s.reset();
            }}
          >
            <option value="">ototr.com</option>
            {all
              .filter((x) => x.manual)
              .map((x) => (
                <option key={x.url} value={x.manual.id}>
                  {x.name} · {x.property}
                </option>
              ))}
          </select>
          <input
            type="url"
            required
            value={url}
            maxLength={500}
            aria-label="Denetlenecek URL"
            placeholder="https://ototr.com/…"
            list="sd-urls"
            onChange={(e) => {
              setUrl(e.target.value);
              r.reset();
            }}
          />
          <datalist id="sd-urls">
            {(b ? [b.url] : data.inventory?.urls || []).map((u) => (
              <option key={u} value={u} />
            ))}
          </datalist>
          <button className="sc-primary" disabled={r.busy || !url}>
            <MagnifyingGlass /> Google kaydını sorgula
          </button>
        </form>
      </Block>
      <Notice r={r} />
      {info && (
        <Block
          title={info.reason || states[info.state]}
          sub={'Kayıt kontrolü ' + dt(info.checked)}
          action={<Status v={info.state} />}
        >
          <div className="sd-trow">
            <External url={info.url} />
            <External
              url={
                info.consoleLink ||
                'https://search.google.com/search-console?resource_id=' + encodeURIComponent(b?.property || site)
              }
            >
              Search Console’da aç
            </External>
          </div>
          <div className="sd-spec">
            {[
              ['Son tarama', dt(info.crawl)],
              ['Googlebot', val(info.crawler)],
              ['Sayfa alımı', val(info.fetched)],
              ['robots.txt', val(info.robots)],
              ['Dizin izni', val(info.indexing)],
              ['Zengin sonuçlar', info.rich?.join(', ') || '—'],
              ['Beyan edilen standart URL', info.declared || '—'],
              ['Google’ın seçtiği URL', info.canonical || '—'],
              ['İlişkili site haritaları', info.maps?.join(' · ') || '—'],
              ['Yönlendiren sayfalar', info.referrers?.join(' · ') || '—']
            ].map(([k, v]) => (
              <div key={k}>
                <small>{k}</small>
                <b>{v}</b>
              </div>
            ))}
          </div>
        </Block>
      )}
      <Block
        title="Site haritaları"
        sub={'Search Console · ' + (b?.property || site)}
        action={
          <button disabled={s.busy} onClick={() => s.run('maps', account(b))}>
            Haritaları getir
          </button>
        }
      >
        <Notice r={s} />
        {s.result && (
          <Grid
            headers={['Dosya', 'Son gönderim', 'Son okuma', 'Gönderilen sayfa', 'Hata', 'Uyarı', 'Durum']}
            rows={s.result.maps.map((m) => [
              m.path,
              dt(m.submitted),
              dt(m.downloaded),
              nf(m.pages),
              nf(m.errors),
              nf(m.warnings),
              m.pending ? 'Beklemede' : +m.errors ? 'Hata' : m.downloaded ? 'Okundu' : '—'
            ])}
          />
        )}
      </Block>
    </>
  );
}
function Advisor({ items, data, examine, commit, go, choose }) {
  const r = useRequest(),
    t = useRequest(),
    [filter, set] = useState(''),
    [scope, pick] = useState('');
  const auto = useRequest();
  const [ask, setAsk] = useState(false);
  const changeMode = (enabled) =>
    auto.run('autoReview', { enabled }, (v) => {
      setAsk(false);
      commit(v, enabled ? 'Günlük model incelemesi açıldı.' : 'Günlük model incelemesi kapatıldı.');
    });
  const note = data.seo_ai_note,
    rows = items.filter((v) => (!filter || filter === v.stage) && (!scope || scope === v.url));
  return (
    <>
      <section className="sc-block sd-model">
        <div className="sd-heading">
          <div>
            <h2>
              <Brain weight="duotone" /> Yapay zekâ incelemesi
            </h2>
            <small>Kurumsal site ve otomatik şubeler · Son 28 gün · {day(data.performance?.end)} bitiş</small>
          </div>
          <button
            disabled={!data.aiReady || !data.canConnect || r.busy || auto.busy}
            className="sc-primary"
            onClick={() => r.run('review', {}, (v) => commit(v, 'İnceleme kaydedildi.'))}
          >
            <Brain />
            {r.busy ? 'Analiz ediliyor…' : 'Yapay zekâ ile incele'}
          </button>
        </div>
        <small>
          {!data.aiReady
            ? 'Sunucuda model erişimi bulunamadı. '
            : !data.canConnect
              ? 'İncelemeyi bağlantı sahibi başlatabilir. '
              : ''}
          İsteğe bağlı model çağrısı API kullanımı oluşturur. Yalnızca anonim toplamlar gönderilir. Hiçbir değişiklik
          yayımlanmaz.
        </small>
        <div className="sd-heading sd-mode">
          <div>
            <b>Günlük model incelemesi · {data.seo_auto_review ? 'Açık' : 'Kapalı'}</b>
            <small>Her yeni veri günü için en fazla bir otomatik rapor. Kural kontrolleri her zaman çalışır.</small>
          </div>
          {data.canConnect && (
            <button
              disabled={r.busy || auto.busy || (!data.seo_auto_review && !data.aiReady)}
              onClick={() => (data.seo_auto_review ? changeMode(false) : setAsk(!ask))}
            >
              {data.seo_auto_review ? 'Otomatik incelemeyi kapat' : ask ? 'Vazgeç' : 'Otomatik incelemeyi ayarla'}
            </button>
          )}
        </div>
        {ask && (
          <div className="sc-alert">
            Günlük Google güncellemesinin ardından anonim ölçümlerle yeni bir rapor oluşturulur. Model ücreti bağlı
            API hesabınıza yansır.{' '}
            <button disabled={auto.busy} onClick={() => changeMode(true)}>
              Günlük incelemeyi etkinleştir
            </button>
          </div>
        )}
        {(auto.error || (!r.error && data.seo_ai_error)) && (
          <div className="sc-alert">{auto.error || errorText(data.seo_ai_error)}</div>
        )}
        {r.error && (
          <div role="alert" className="sc-alert">
            {r.error}
          </div>
        )}
        {note && (
          <div className="sd-result">
            <b>Son inceleme · {dt(note.at)}</b>
            <small>
              {note.model} · {day(note.period[0])} – {day(note.period[1])}{' '}
              {note.sourceAt !== data.performance?.at ? '· Önceki veri alımına ait' : ''}
            </small>
            <small>Google ölçümleri kayıttan alınır. Modelin olası açıklamaları doğrulama gerektirir.</small>
            {note.cards?.length ? (
              <div className="sd-ai-grid">
                {note.cards.map((c, i) => (
                  <article key={c.id}>
                    <div className="sd-heading">
                      <b>{c.name}</b>
                      <span className="sc-pill">Öncelik {i + 1}</span>
                    </div>
                    <h3>{c.title}</h3>
                    <div className="sd-ai-data">
                      <small>Google · Önceki dönem → Son dönem</small>
                      {Object.entries({
                        clicks: 'Tıklama',
                        impressions: 'Gösterim',
                        ctrPct: 'Tıklama oranı',
                        position: 'Konum'
                      }).map(([k, v]) => {
                        const fmt = (x) =>
                          x == null
                            ? '—'
                            : (k === 'ctrPct' ? '%' : '') + nf(x, k === 'position' || k === 'ctrPct' ? 2 : 0);
                        return (
                          <div key={k}>
                            <span>{v}</span>
                            <b>
                              {fmt(c.previous?.[k])} → {fmt(c.now?.[k])}
                            </b>
                          </div>
                        );
                      })}
                    </div>
                    <div>
                      <b>Olası açıklama</b>
                      <p>{c.hypothesis}</p>
                    </div>
                    <div>
                      <b>Önerilen işlem</b>
                      <p>{c.action}</p>
                    </div>
                    <div>
                      <b>Nasıl kontrol edilir?</b>
                      <p>{c.check}</p>
                    </div>
                    {data.inventory?.branches?.some((x) => x.url === c.url) && (
                      <button
                        onClick={() => {
                          choose(c.url);
                          go('analysis');
                        }}
                      >
                        Sorguları karşılaştır <ArrowRight />
                      </button>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <details>
                <summary>Önceki raporu göster</summary>
                <p>{note.text.replace(/\bS(\d+)\b/g, (match, n) => note.labels[+n - 1] || match)}</p>
              </details>
            )}
          </div>
        )}
      </section>
      <Block
        title="Kontrol ve iş takibi"
        sub="Google verisi her yenilendiğinde kurallar mevcut kayıtları yeniden değerlendirir. Durumlar ekip için kaydedilir."
      >
        <div className="sc-filters">
          <button aria-pressed={!filter} onClick={() => set('')}>
            Tümü · {items.length}
          </button>
          {Object.entries(stages).map(([k, v]) => (
            <button key={k} aria-pressed={filter === k} onClick={() => set(k)}>
              {v} · {items.filter((x) => x.stage === k).length}
            </button>
          ))}
          <select aria-label="Bulgu adresi" value={scope} onChange={(e) => pick(e.target.value)}>
            <option value="">Tüm adresler</option>
            {[...new Set(items.map((i) => i.url))].map((u) => (
              <option key={u} value={u}>
                {urlLabel(u)}
              </option>
            ))}
          </select>
        </div>
        {t.error && (
          <div role="alert" className="sc-alert">
            {t.error}
          </div>
        )}
        {!rows.length && <Empty>Bu görünümde bulgu yok.</Empty>}
        {rows.map((x) => (
          <div key={x.fingerprint} className="sd-issue">
            <div>
              <span className={'sc-pill ' + (x.rank === 1 ? 'excluded' : '')}>
                {x.rank === 1 ? 'Öncelikli' : 'İncele'}
              </span>
            </div>
            <div>
              <strong>{x.title}</strong>
              <small>
                <External url={x.url} />
              </small>
              <p>{x.evidence}</p>
              <p>{x.action}</p>
              <small>
                <CheckCircle /> {x.verify}
              </small>
            </div>
            <div className="sd-actions">
              <select
                aria-label={x.title + ' durumu'}
                disabled={t.busy}
                value={x.stage}
                onChange={(e) =>
                  t.run('stage', { fingerprint: x.fingerprint, stage: e.target.value }, (v) =>
                    commit(v, 'Durum kaydedildi.')
                  )
                }
              >
                {Object.entries(stages).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
              {x.at && <small>{dt(x.at)}</small>}
              {/^(ctr|decline)/.test(x.fingerprint) ? (
                <button
                  onClick={() => {
                    choose(x.url);
                    go('analysis');
                  }}
                >
                  Performansa git <CaretRight />
                </button>
              ) : (
                <button onClick={() => examine(x.url, x)}>
                  URL’yi denetle <CaretRight />
                </button>
              )}
            </div>
          </div>
        ))}
        <p>
          <small>
            İnceleme eşikleri · En az 100 gösterimle %2 altı tıklama oranı veya önceki dönemde en az 5 tıklamayla %25
            ve üzeri düşüş. Bunlar ekip içi önceliklendirme ölçütleridir. Google sıralama kuralı olarak kullanılmaz.
          </small>
        </p>
      </Block>
    </>
  );
}
export function App() {
  const [tab, setTab] = useState('overview'),
    [data, set] = useState(null),
    [busy, working] = useState('status'),
    [notice, message] = useState(''),
    [branch, choose] = useState(''),
    [filter, setFilter] = useState('');
  const gen = useRef(0),
    auto = useRef(false);
  async function load(action = 'status') {
    const id = ++gen.current;
    working(action);
    message('');
    try {
      for (let i = 0; i < 20 && !window.OTOTRGetERPAuthSession; i++) await new Promise((r) => setTimeout(r, 300));
      if (id !== gen.current) return;
      const body = await api(action);
      if (id !== gen.current) return;
      if (action === 'connect') {
        if (new URL(body.url).origin !== 'https://accounts.google.com') throw Error('SERVICE_ERROR');
        window.top.location.href = body.url;
        return;
      }
      set(body);
      if (
        action === 'status' &&
        !(Date.parse(body.lease_until) > Date.now()) &&
        body.connected_at &&
        (!body.last_attempt || Date.parse(body.connected_at) > Date.parse(body.last_attempt)) &&
        !auto.current
      ) {
        auto.current = true;
        await load('sync');
        return;
      }
    } catch (e) {
      if (id !== gen.current) return;
      if (['LOGIN', 'DENIED'].includes(e.message)) set(null);
      message(err(errors[e.message] ? e.message : 'SERVICE_ERROR'));
    } finally {
      if (id === gen.current) working('');
    }
  }
  useEffect(() => {
    load();
    const clear = () => {
      gen.current++;
      set(null);
    };
    const restore = (e) => {
      if (e.persisted) load();
    };
    window.addEventListener('pagehide', clear);
    window.addEventListener('pageshow', restore);
    return () => {
      clear();
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('pageshow', restore);
    };
  }, []);
  useEffect(() => {
    if (!data?.lease_until || busy || Date.parse(data.lease_until) <= Date.now()) return;
    const timer = setTimeout(() => load('status'), 15000);
    return () => clearTimeout(timer);
  }, [data, busy]);
  const [record, edit] = useState(null),
    [focus, check] = useState(null),
    [menu, toggle] = useState(false),
    [saved, confirm] = useState('');
  const root = useRef();
  const all = branches(data),
    items = findings(data),
    rows = combine(data),
    n = counts(rows),
    inv = data?.inventory,
    perf = data?.performance,
    ix = data?.inspections,
    ga = data?.analytics,
    issues = { ...data?.errors };
  const running = busy === 'sync' || Date.parse(data?.lease_until) > Date.now();
  function go(tab, filter = '') {
    setTab(tab);
    setFilter(filter);
    toggle(false);
    message('');
    confirm('');
    if (tab === 'inspect') check(null);
    window.scrollTo({ top: 0 });
    root.current?.scrollTo?.(0, 0);
  }
  function examine(url, b) {
    go('inspect');
    check({ url, b });
  }
  function commit(v, txt) {
    gen.current++;
    working('');
    set(v);
    edit(null);
    if (record) {
      choose('');
      go('branches');
    }
    confirm(txt);
  }
  const connect = (
    <button type="button" disabled={!data?.canConnect || !!busy} onClick={() => load('connect')}>
      <Plugs />
      {data?.connected_at ? 'Google iznini yenile' : 'Google’a bağlan'}
    </button>
  );
  const add = (
    <button className="sc-primary" disabled={!data || !!busy} onClick={() => edit({})}>
      <Plus weight="bold" />
      Şube ekle
    </button>
  );
  const gaRows = ga?.rows || [];
  if (data?.connected_at && issues.connection === 'GSC_NOT_CONFIGURED') delete issues.connection;
  return (
    <main className="sc sd" ref={root}>
      <div className="sc-top">
        <div className="sd-brand">
          <button className="sd-toggle" aria-expanded={menu} aria-label="Menü" onClick={() => toggle(!menu)}>
            {menu ? <X /> : <List />}
          </button>
          <div>
            <small>OTOTR / DİJİTAL BÜYÜME</small>
            <h1>SEO ve Görünürlük</h1>
          </div>
        </div>
        <div className="sc-tools">
          {window.self === window.top && <a href="../index.html#seo-visibility">ERP’ye dön</a>}
          <button disabled={!!busy} title="Durumu yenile" aria-label="Durumu yenile" onClick={() => load()}>
            <ArrowClockwise className={busy ? 'sd-spin' : ''} />
          </button>
          {data?.connected_at ? (
            <button disabled={!!busy || running} onClick={() => load('sync')}>
              {running ? 'Google verileri alınıyor…' : 'Verileri şimdi al'}
            </button>
          ) : (
            data && connect
          )}
          {add}
        </div>
      </div>
      <nav className={menu ? 'sd-open' : ''}>
        {tabs.map(([k, label, Icon]) => (
          <button key={k} aria-pressed={tab === k} onClick={() => go(k)}>
            <Icon />
            {label}
            {k === 'ai' && items.length > 0 && <b>{items.filter((x) => x.stage !== 'done').length}</b>}
          </button>
        ))}
      </nav>
      <div className="sc-body">
        {notice && (
          <div role="alert" className="sc-alert">
            {notice}
          </div>
        )}
        {saved && (
          <div role="status" className="sc-progress">
            {saved}{' '}
            <button className="sc-link" onClick={() => confirm('')}>
              Kapat
            </button>
          </div>
        )}
        {busy && !data && <Empty>ERP oturumu ve Google raporları kontrol ediliyor…</Empty>}
        {data && (
          <>
            {running && (
              <div className="sc-progress" role="status">
                Google bağlantısı kuruldu. Arama verileri ve sayfaların dizin durumu güncelleniyor. Bu işlem birkaç
                dakika sürebilir.
              </div>
            )}
            {!running && (data.last_auth_error || issues.connection || (!data.connected_at && !busy)) && (
              <div className="sc-alert">
                {err(data.last_auth_error || issues.connection || 'GSC_NOT_CONFIGURED')}{' '}
                {!data.connected_at
                  ? 'Search Console ve Analytics için yalnız okuma izni kullanılır.'
                  : 'Son başarılı kayıtlar korunuyor.'}{' '}
                {!data.canConnect && 'Bağlantıyı hesap sahibi kurabilir.'}
              </div>
            )}
            {Object.entries(issues)
              .filter(([k]) => k !== 'connection')
              .map(([k, v]) => (
                <div key={k} className="sc-alert">
                  {
                    {
                      inventory: 'Site haritası',
                      performance: 'Search Console',
                      inspections: 'Dizin',
                      analytics: 'Analytics',
                      profiles: 'İşletme Profili',
                      links: 'Şube bağlantıları'
                    }[k]
                  }{' '}
                  · {err(v)} Önceki kayıt varsa tarihiyle gösterilir.
                </div>
              ))}
            {data.connected_at &&
              !running &&
              [perf, ix, ga, inv, data?.profiles].some(
                (v) => v?.at && Date.now() - Date.parse(v.at) > 30 * 3600000
              ) && (
                <div className="sc-alert">
                  Güncellemesi geciken kaynak var. Bağlantılar sekmesinden son başarılı alım saatini kontrol edin.
                </div>
              )}
            {tab === 'overview' && (
              <Overview
                data={data}
                all={all}
                selected={branch}
                choose={choose}
                go={go}
                examine={examine}
                items={items}
              />
            )}
            {tab === 'analysis' && (
              <Performance
                key={branch + perf?.at}
                data={data}
                all={all}
                selected={branch}
                choose={choose}
                examine={examine}
              />
            )}
            {tab === 'branches' && (
              <>
                <div className="sd-heading">
                  <div>
                    <h2>Şubeler ve bağlantılar</h2>
                    <small>
                      {inv?.branches?.length ?? '—'} otomatik şube · {data.links?.length ?? 0} ek bağlantı · Farklı
                      alan adlarının verileri site toplamına eklenmez.
                    </small>
                  </div>
                  <button onClick={() => edit({})}>
                    <LinkSimple /> Şube bağla
                  </button>
                </div>
                <BranchTable
                  all={all}
                  edit={data.canConnect ? edit : null}
                  select={(url) => {
                    choose(url);
                    go('analysis');
                  }}
                  examine={examine}
                />
                {data.links
                  ?.filter((x) => inv?.branches?.some((y) => y.url === x.url))
                  .map((x) => (
                    <div key={x.id} className="sc-alert">
                      {x.label} artık otomatik listede.{' '}
                      {data.canConnect && <button onClick={() => edit(x)}>Eski bağlantıyı düzenle</button>}
                    </div>
                  ))}
                <ProfileSummary report={data.profiles} inv={inv} data={data} commit={commit} />
              </>
            )}
            {tab === 'index' && (
              <>
                <div className="sd-heading">
                  <div>
                    <h2>ototr.com · Dizin kapsamı</h2>
                    <small>Site haritası ve otomatik şube adresleri · {dt(data.inspections?.at)}</small>
                  </div>
                  <button onClick={() => go('inspect')}>Site haritaları ve URL denetimi</button>
                </div>
                <Index
                  rows={rows}
                  filter={filter}
                  setFilter={setFilter}
                  at={data.inspections?.at}
                  examine={examine}
                />
                {data.links?.length > 0 && (
                  <BranchTable
                    all={all.filter((x) => x.manual)}
                    examine={examine}
                    select={(url) => {
                      choose(url);
                      go('analysis');
                    }}
                  />
                )}
              </>
            )}
            {tab === 'inspect' && <Inspection data={data} all={all} focus={focus} />}
            {tab === 'ai' && (
              <Advisor data={data} items={items} go={go} choose={choose} commit={commit} examine={examine} />
            )}
            {tab === 'ga' && (
              <>
                <div className="sd-heading">
                  <h2>Analytics · ototr.com</h2>
                  <small>
                    {day(ga?.start)} – {day(ga?.end)} · {dt(ga?.at)}
                  </small>
                </div>
                <Analytics data={data} gaRows={gaRows} />
              </>
            )}
            {tab === 'sources' && (
              <Block
                title="Bağlantı ve veri kontrolü"
                sub={'Son deneme ' + dt(data.last_attempt) + ' · Türkiye saati'}
                action={connect}
              >
                <Grid
                  headers={['Kaynak', 'Kapsam', 'Son başarılı alım', 'Durum']}
                  rows={[
                    ['inventory', 'Şubeler ve site haritası', 'ototr.com/subeler · sitemap.xml', inv],
                    ['performance', 'Search Console', 'sc-domain:ototr.com · Web · 28 gün', perf],
                    ['inspections', 'URL Denetimi', 'Site haritası ve şube adresleri', ix],
                    ['analytics', 'Google Analytics 4', 'Organik arama', ga],
                    ['profiles', 'İşletme Profili', 'Aktif şubeler · 28 gün', data?.profiles]
                  ].map(([k, name, scope, source]) => [
                    name,
                    scope,
                    dt(source?.at),
                    issues[k] || (k !== 'inventory' && issues.connection)
                      ? 'Kontrol gerekli'
                      : source?.at
                        ? Date.now() - Date.parse(source.at) > 30 * 3600000
                          ? 'Gecikmiş'
                          : k === 'profiles' && source.rows?.every((r) => r.error)
                            ? 'Eşleşme bekliyor'
                            : (k === 'inspections' && n.unknown) ||
                                (k === 'profiles' && source.rows?.some((r) => r.error))
                              ? 'Kısmi'
                              : 'Veri alındı'
                        : 'Bekliyor'
                  ])}
                />
                <p>
                  Google izin tarihi {dt(data.connected_at)} ·{' '}
                  <a href={consoleURL} target="_blank" rel="noreferrer">
                    Search Console’u aç ↗
                  </a>
                </p>
                <p>
                  Standart şubeler aktif şube listesinden gelir. Ek şube adreslerini Şube ekle düğmesinden
                  bağlayabilirsiniz. Dizin kontrolü bu adreslerle site haritasını kapsar. Google’ın tarama isteğini
                  kabul etmesi dizine girdiği anlamına gelmez. Bir çizgi, ölçümün bulunmadığını belirtir.
                </p>
              </Block>
            )}
            {tab === 'local' && (
              <>
                <ProfileSummary report={data.profiles} inv={inv} data={data} commit={commit} />
                <div className="sc-local">
                  <HostedSources />
                </div>
              </>
            )}
            {record && (
              <LinkDialog data={data} record={record} close={() => edit(null)} commit={commit} connect={connect} />
            )}
          </>
        )}
      </div>
    </main>
  );
}
function Analytics({ data, gaRows: all }) {
  const [v, set] = useState('');
  const gaRows = all.filter((r) => !v || r.path === path(v));
  return (
    <>
      <Picker all={branches(data).filter((x) => !x.manual)} value={v} change={set} />
      <Block title="Organik arama oturumları" sub="GA4 · ototr.com ve www.ototr.com · Açılış sayfasına göre">
        <p>
          Listelenen adresler için toplam oturum{' '}
          <strong>{gaRows.length ? nf(gaRows.reduce((sum, r) => sum + r.sessions, 0)) : '—'}</strong>
        </p>
        <Grid
          headers={['Sayfa', 'Oturum', 'Etkileşimli oturum', 'Önemli etkinlik']}
          rows={gaRows.map((r) => [r.path, nf(r.sessions), nf(r.engaged), nf(r.events, 2)])}
        />
      </Block>
    </>
  );
}
