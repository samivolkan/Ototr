import { property, google, verdict } from './report.mjs';
const siteApi = 'https://www.googleapis.com/webmasters/v3/sites';
const base = (p) => siteApi + '/' + encodeURIComponent(p);
const need = (ok, code = 'INVALID_FILTER') => {
  if (!ok) throw Error(code);
};
const dayMs = 86400000;
const day = (v, d) => new Date(Date.parse(v + 'T00:00:00Z') + d * dayMs).toISOString().slice(0, 10);
const valid = (v) =>
  typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && Number.isFinite(Date.parse(v)) && day(v, 0) === v;
const iso = () => new Date().toISOString();
export function target(raw, site) {
  need(typeof raw === 'string' && raw.length <= 500 && typeof site === 'string' && site.length <= 500, 'BAD_URL');
  let u;
  try {
    u = new URL(raw.trim());
  } catch {
    throw Error('BAD_URL');
  }
  need(
    u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.hash &&
      !u.search &&
      !u.port &&
      u.href.length <= 500 &&
      !/[?#]/.test(raw),
    'BAD_URL'
  );
  if (site.startsWith('sc-domain:')) {
    const h = site.slice(10);
    need(h && (u.hostname === h || u.hostname.endsWith('.' + h)), 'WRONG_SITE');
  } else {
    let prefix;
    try {
      prefix = new URL(site);
    } catch {
      throw Error('WRONG_SITE');
    }
    need(prefix.origin === u.origin && u.href.startsWith(prefix.href), 'WRONG_SITE');
  }
  return u.href;
}
export function linkInput(input, auto = []) {
  const label = typeof input.label === 'string' ? input.label.trim().replace(/\s+/g, ' ') : '';
  need(label.length >= 2 && label.length <= 80 && !/[<>\u0000-\u001f]/.test(label), 'BAD_LABEL');
  const url = target(input.url, input.property);
  need(!auto.some((b) => b.url.replace(/\/$/, '') === url.replace(/\/$/, '')), 'AUTOMATIC');
  return { label, url, property: input.property };
}
export async function properties(token) {
  const { siteEntry = [] } = await google(siteApi, token);
  return siteEntry
    .filter(
      (v) =>
        ['siteOwner', 'siteFullUser', 'siteRestrictedUser'].includes(v.permissionLevel) &&
        /^(sc-domain:|https:\/\/)/.test(v.siteUrl)
    )
    .map((v) => ({ site: v.siteUrl, level: v.permissionLevel }));
}
export async function inspect(token, site, raw) {
  const url = target(raw, site);
  const r = (
    await google('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect', token, {
      siteUrl: site,
      inspectionUrl: url,
      languageCode: 'tr-TR'
    })
  ).inspectionResult;
  const d = r?.indexStatusResult;
  need(d, 'MISSING_RESULT');
  return {
    url,
    state: verdict(d.verdict),
    reason: d.coverageState,
    checked: iso(),
    crawl: d.lastCrawlTime,
    canonical: d.googleCanonical,
    declared: d.userCanonical,
    fetched: d.pageFetchState,
    robots: d.robotsTxtState,
    indexing: d.indexingState,
    crawler: d.crawledAs,
    maps: d.sitemap || [],
    referrers: (d.referringUrls || []).slice(0, 20),
    rich: r.richResultsResult?.detectedItems?.map((i) => i.richResultType),
    consoleLink: r.inspectionResultLink?.startsWith('https://search.google.com/') ? r.inspectionResultLink : undefined
  };
}
export async function maps(token, site) {
  const d = await google(base(site) + '/sitemaps', token);
  return (d.sitemap || []).map((x) => ({
    path: x.path,
    submitted: x.lastSubmitted,
    downloaded: x.lastDownloaded,
    pending: !!x.isPending,
    errors: x.errors,
    warnings: x.warnings,
    pages: x.contents?.find((c) => c.type === 'web')?.submitted
  }));
}
export function params(input, site) {
  const { start, end, type = 'web', dimension = 'query' } = input;
  need(
    valid(start) && valid(end) && end >= start && end <= iso().slice(0, 10) && day(start, 365) >= end,
    'BAD_DATES'
  );
  need(['web', 'image', 'video', 'news', 'discover', 'googleNews'].includes(type));
  need(['page', 'query', 'device', 'country', 'date', 'searchAppearance'].includes(dimension));
  const filters = [];
  for (const k of ['query', 'page', 'device', 'country', 'searchAppearance']) {
    const expression = input[k];
    if (!expression) continue;
    need(typeof expression === 'string' && expression.length <= 500 && expression.trim() === expression);
    if (k === 'device') need(/^(MOBILE|DESKTOP|TABLET)$/.test(expression));
    if (k === 'country') need(/^[a-zA-Z]{3}$/.test(expression));
    if (k === 'page' && input.exactPage) target(expression, site);
    filters.push({
      dimension: k,
      operator: (k === 'query' && !input.exactQuery) || (k === 'page' && !input.exactPage) ? 'contains' : 'equals',
      expression
    });
  }
  const days = Math.round((Date.parse(end) - Date.parse(start)) / dayMs) + 1;
  return { start, end, prevStart: day(start, -days), prevEnd: day(start, -1), dimension, type, filters };
}
async function run(token, site, p, dim, prev = false, offset = 0, limit = 1000) {
  const args = {
    startDate: prev ? p.prevStart : p.start,
    endDate: prev ? p.prevEnd : p.end,
    dataState: 'final',
    dimensions: dim ? [dim] : [],
    type: p.type,
    rowLimit: limit,
    startRow: offset
  };
  if (p.filters.length) args.dimensionFilterGroups = [{ groupType: 'and', filters: p.filters }];
  const result = await google(base(site) + '/searchAnalytics/query', token, args);
  return (result.rows || []).map(({ keys, clicks, impressions, ctr, position }) => ({
    key: keys?.[0],
    clicks,
    impressions,
    ctr,
    position
  }));
}
export async function explore(token, site, input) {
  const p = params(input, site),
    offset = input.offset || 0;
  need(Number.isInteger(offset) && offset >= 0 && offset <= 24000 && offset % 1000 === 0);
  const rows = run(token, site, p, p.dimension, false, offset, 1001);
  const [top, total, previous, days, priorDays] = await Promise.all([
    rows,
    run(token, site, p, null),
    run(token, site, p, null, true),
    run(token, site, p, 'date'),
    run(token, site, p, 'date', true)
  ]);
  return {
    start: p.start,
    end: p.end,
    prevStart: p.prevStart,
    prevEnd: p.prevEnd,
    dimension: p.dimension,
    offset,
    more: top.length > 1000 && offset < 24000,
    rows: top.slice(0, 1000),
    total: total[0] || null,
    previous: previous[0] || null,
    days,
    priorDays,
    at: iso()
  };
}
export async function snapshot(token, link, period) {
  const { url, property: site } = link;
  const p = params({ start: period.start, end: period.end, page: url, exactPage: true }, site);
  const [check, tot, prev, days, queries] = await Promise.all([
    inspect(token, site, url),
    run(token, site, p, null),
    run(token, site, p, null, true),
    run(token, site, p, 'date'),
    run(token, site, p, 'query', false, 0, 150)
  ]);
  return {
    check,
    report: { days, queries, total: tot[0] || null, previous: prev[0] || null },
    start: p.start,
    end: p.end,
    at: iso()
  };
}
// Only anonymised counts and aggregates go to the optional text model.
export function payload(row) {
  const { performance: p, inspections: ix, inventory: inv } = row;
  need(
    p?.site?.total &&
      ix?.rows?.length &&
      inv?.branches?.length &&
      !row.errors?.performance &&
      !row.errors?.inspections &&
      !row.errors?.connection &&
      !row.errors?.inventory,
    'NO_FINAL_DATA'
  );
  need(
    [p.at, ix.at, inv.at].every((t) => Date.now() - Date.parse(t) < 36 * 3600000),
    'STALE'
  );
  const trim = (m) =>
    m
      ? {
          clicks: m.clicks,
          impressions: m.impressions,
          ctrPct: +(m.ctr * 100).toFixed(2),
          position: +m.position?.toFixed(2)
        }
      : null;
  const summary = (x) => ({ now: trim(x?.total), previous: trim(x?.previous) });
  const index = ix.rows.reduce(
    (a, r) => {
      if (Object.hasOwn(a, r.state)) a[r.state]++;
      return a;
    },
    { indexed: 0, excluded: 0, unknown: 0 }
  );
  return {
    period: [p.start, p.end],
    index,
    ...summary(p.site),
    branches: inv.branches.map((b, i) => ({
      id: 'S' + (i + 1),
      ...summary(p.byBranch[b.url]),
      index: ix.rows.find((r) => r.url === b.url)?.state || 'unknown'
    }))
  };
}
export async function review(row, key, model) {
  const input = payload(row);
  need(key, 'AI_NOT_READY');
  const res = await fetch('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key },
    signal: AbortSignal.timeout(55000),
    redirect: 'error',
    body: JSON.stringify({
      model,
      store: false,
      max_output_tokens: 2400,
      ...(model.startsWith('gpt-5') ? { reasoning: { effort: 'low' } } : {}),
      instructions:
        'Türkçe SEO analistisin. Yalnız verilen 28 günlük anonim metrikleri ve önceki dönemle değişimi yorumla. Şubeler S1, S2 gibi kodlanmıştır, kodları aynen kullan. Sayılar, olası açıklama ve kontrol adımını ayır. Sıralamada küçük değer iyidir. Dizin dışı adresler siteye aittir, şubeye mal etme. En fazla 3 öncelik ver. Her önceliği ölçüm, öneri ve nasıl doğrulanacağıyla bir kısa paragrafta yaz. Düz metin kullan. İki nokta veya noktalı virgül kullanma. Kaynakta olmayan veri, neden, işlem veya sonuç uydurma.',
      input: JSON.stringify(input)
    })
  });
  if (!res.ok) throw Error(res.status === 429 ? 'AI_LIMIT' : res.status === 401 ? 'AI_NOT_READY' : 'AI_ERROR');
  const r = await res.json();
  const text = r.output
    ?.flatMap((o) => o.content || [])
    .filter((p) => p.type === 'output_text')
    .map((t) => t.text)
    .join('\n');
  need(r.status === 'completed' && text?.trim(), 'AI_ERROR');
  return {
    at: iso(),
    sourceAt: row.performance.at,
    period: input.period,
    model: r.model,
    text: text.slice(0, 5000),
    labels: row.inventory.branches.map((b) => b.name)
  };
}
export { property };
