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
  const [top, total, previous, days, priorDays, prior] = await Promise.all([
    rows,
    run(token, site, p, null),
    run(token, site, p, null, true),
    run(token, site, p, 'date'),
    run(token, site, p, 'date', true),
    p.dimension === 'date' ? Promise.resolve([]) : run(token, site, p, p.dimension, true, 0, 5000)
  ]);
  const comparisons = new Map(prior.map((item) => [item.key, item]));
  return {
    start: p.start,
    end: p.end,
    prevStart: p.prevStart,
    prevEnd: p.prevEnd,
    dimension: p.dimension,
    offset,
    more: top.length > 1000 && offset < 24000,
    rows: top.slice(0, 1000).map((item) => ({ ...item, prior: comparisons.get(item.key) })),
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
// Restrict selection to supported low-cost text models. No model list is returned to the browser.
export async function chooseModel(key, preferred) {
  const candidates = [
    ...new Set(
      [preferred, 'gpt-5.4-mini', 'gpt-5.4-nano', 'gpt-5-mini', 'gpt-4.1-mini', 'gpt-5-nano', 'gpt-4o-mini'].filter(
        (x) => /^gpt-(?:5(?:\.\d+)?|4\.1|4o)-(?:mini|nano)$/.test(x)
      )
    )
  ];
  const response = await fetch('https://api.openai.com/v1/models', {
    headers: { Authorization: 'Bearer ' + key },
    redirect: 'error',
    signal: AbortSignal.timeout(6500)
  }).catch(() => null);
  if (!response?.ok) return candidates[0];
  const ids = (await response.json()).data?.map((x) => x.id) || [];
  const choice = candidates.find((x) => ids.includes(x));
  if (choice) return choice;
  const next = ids
    .filter((x) => /^gpt-5\.\d+-(?:mini|nano)$/.test(x))
    .sort()
    .at(-1);
  if (next) return next;
  console.warn('SEO_MODEL NO_SUPPORTED_MODEL');
  throw Error('AI_NOT_READY');
}
export function needsReview(row) {
  return Boolean(
    row?.seo_auto_review &&
      row.performance?.end &&
      row.performance.end !== row.seo_ai_note?.period?.[1] &&
      !row.errors?.connection &&
      !row.errors?.performance &&
      !row.errors?.inventory &&
      !row.errors?.inspections
  );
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
      max_output_tokens: 1800,
      ...(model.startsWith('gpt-5') ? { reasoning: { effort: model.includes('.') ? 'low' : 'minimal' } } : {}),
      instructions:
        'Bir SEO uzmanı olarak yalnız verilen karşılaştırmayı kullan. En önemli en fazla üç şubeyi öncelik sırasıyla seç. Türkçe ve yalın yaz. Her kayıt için kısa bir başlık, verilerle uyumlu olası açıklama, somut bir işlem ve tek bir kontrol adımı ver. Her alan bir kısa cümle olsun. Başlık ve metinlere sayı, yüzde, şube kodu, kişisel veri, URL, iki nokta, noktalı virgül veya Markdown koyma. Ölçümleri ayrıca yazılım gösterecek. Şube kodunu yalnız id alanına yaz. Trafiğin ya da konumun neden değiştiği kesin olarak bilinmiyor. Nedensellik, garanti ve yapılmış işlem iddiasında bulunma. Yeni sorgularla mevcut sorguları karıştırma. Konum sayısı düştüğünde sıralama iyileşir. Kurumsal dizin sayıları tek bir şubeye ait değildir.',
      text: {
        format: {
          type: 'json_schema',
          name: 'seo_review',
          strict: true,
          schema: {
            type: 'object',
            additionalProperties: false,
            required: ['cards'],
            properties: {
              cards: {
                type: 'array',
                items: {
                  type: 'object',
                  additionalProperties: false,
                  required: ['id', 'title', 'hypothesis', 'action', 'check'],
                  properties: {
                    id: { type: 'string', enum: input.branches.map((b) => b.id) },
                    title: { type: 'string' },
                    hypothesis: { type: 'string' },
                    action: { type: 'string' },
                    check: { type: 'string' }
                  }
                }
              }
            }
          }
        }
      },
      input: JSON.stringify(input)
    })
  });
  if (!res.ok) {
    const provider = (await res.json().catch(() => ({}))).error;
    const reason = String(provider?.code || provider?.type || 'unknown')
      .toUpperCase()
      .replace(/[^A-Z_0-9]/g, '')
      .slice(0, 36);
    console.warn('SEO_MODEL', res.status, reason);
    throw Error(res.status === 429 ? 'AI_LIMIT' : [401, 403, 404].includes(res.status) ? 'AI_NOT_READY' : 'AI_ERROR');
  }
  const r = await res.json();
  const text = r.output
    ?.flatMap((o) => o.content || [])
    .filter((p) => p.type === 'output_text')
    .map((t) => t.text)
    .join('\n');
  if (r.status !== 'completed' || !text?.trim()) {
    const code = r.incomplete_details?.reason === 'max_output_tokens' ? 'AI_LENGTH' : 'AI_EMPTY';
    console.warn('SEO_MODEL', code);
    throw Error('AI_ERROR');
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw Error('AI_ERROR');
  }
  need(Array.isArray(parsed?.cards) && parsed.cards.length, 'AI_ERROR');
  const seen = new Set();
  const cards = parsed.cards
    .filter((c) => c && input.branches.some((b) => b.id === c.id) && !seen.has(c.id) && seen.add(c.id))
    .slice(0, 3)
    .map((c) => {
      const i = input.branches.findIndex((b) => b.id === c.id);
      const { now, previous } = input.branches[i],
        meta = row.inventory.branches[i];
      need(
        ['title', 'hypothesis', 'action', 'check'].every(
          (k) => typeof c[k] === 'string' && c[k].trim().length > 0 && c[k].length <= 480
        ),
        'AI_ERROR'
      );
      return {
        id: c.id,
        title: c.title,
        action: c.action,
        hypothesis: c.hypothesis,
        check: c.check,
        name: meta.name,
        url: meta.url,
        now,
        previous
      };
    });
  need(cards.length, 'AI_ERROR');
  return {
    at: iso(),
    sourceAt: row.performance.at,
    period: input.period,
    model: r.model,
    cards,
    text: cards.map((c) => [c.name, c.title, c.hypothesis, c.action, c.check].join('\n')).join('\n\n'),
    labels: row.inventory.branches.map((b) => b.name)
  };
}
export { property };
import {opportunities,contentEvidence} from './opportunities.mjs';
export async function opportunityReport(token,site,input) {
  const p=params(input,site);
  const rows=[];
  let limited=false;
  for(let offset=0;offset<25000;offset+=5000){
    const result=await google(base(site)+'/searchAnalytics/query',token,{
      startDate:p.start,endDate:p.end,dataState:'final',type:'web',
      dimensions:['query','page'],rowLimit:5000,startRow:offset,
      ...(p.filters.length?{dimensionFilterGroups:[{groupType:'and',filters:p.filters}]}:{})
    });
    const batch=result.rows||[]; rows.push(...batch);
    if(batch.length<5000)break;
    if(offset===20000)limited=true;
  }
  const items=opportunities(rows);
  await Promise.all(items.map(async item=>{
    try{
      const url=new URL(item.page);
      need(url.origin==='https://ototr.com' && !url.username && !url.password && !url.port);
      const response=await fetch(url.href,{redirect:'error',signal:AbortSignal.timeout(7000)});
      need(response.ok && response.headers.get('content-type')?.includes('text/html'));
      const reader=response.body.getReader();let size=0;const chunks=[];
      while(true){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>1000000){await reader.cancel();throw Error('PAGE_LIMIT');}chunks.push(value);}
      const bytes=new Uint8Array(size);let n=0;for(const c of chunks){bytes.set(c,n);n+=c.length;}
      item.content=contentEvidence(new TextDecoder().decode(bytes),item.queries);
    }catch{item.content=null;}
  }));
  return {start:p.start,end:p.end,items,rows:rows.length,limited,at:iso()};
}


export async function measureOpportunities(token,site,input){
 const p=params({start:input.start,end:input.end},site);
 need(site===property && Array.isArray(input.cohort) && input.cohort.length<=10);
 const results=[];
 for(const item of input.cohort){
   const page=target(item.page,site);
   need(Array.isArray(item.queries)&&item.queries.length<=100);
   const queries=[...new Set(item.queries)];
   need(queries.every(q=>typeof q==='string'&&q.length>0&&q.length<=500));
   const found=await run(token,site,{...p,filters:[{dimension:'page',operator:'equals',expression:page}]},'query',false,0,5000);
   const byQuery=new Map(found.map(r=>[r.key,r]));
   results.push({page,queries:queries.map(query=>({query,metrics:byQuery.get(query)||null}))});
 }
 return {start:p.start,end:p.end,results,at:iso()};
}
