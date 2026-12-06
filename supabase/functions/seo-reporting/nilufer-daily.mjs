import { createPrivateKey, sign } from 'node:crypto';
import { Buffer } from 'node:buffer';

export const branchUrl = 'https://ototr.com/bursa/nilufer/oto-ekspertiz';
export const property = 'sc-domain:ototr.com';
export const bookingUrl = 'https://ototr.com/randevu?branch=2';
const targets = [branchUrl, 'https://ototr.com/bursa/oto-ekspertiz', 'https://ototr.com/paketler', 'https://ototr.com/sss', bookingUrl];
const scope = 'https://www.googleapis.com/auth/webmasters.readonly';
const tokenUrl = 'https://oauth2.googleapis.com/token';

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

async function requestJson(url, init, label) {
  const response = await fetch(url, { ...init, signal: AbortSignal.timeout(12000), redirect: 'error' });
  if (!response.ok) throw new Error(label + '_' + response.status);
  return response.json();
}

async function accessToken(raw) {
  let account;
  try {
    account = JSON.parse(raw);
    if (account.type !== 'service_account' || typeof account.client_email !== 'string' ||
      !account.client_email.endsWith('.iam.gserviceaccount.com') || typeof account.private_key !== 'string') {
      throw new Error('invalid service account');
    }
  } catch {
    throw new Error('GSC_CREDENTIAL_INVALID');
  }
  const issued = Math.floor(Date.now() / 1000);
  const claim = encode({ iss: account.client_email, scope, aud: tokenUrl, iat: issued, exp: issued + 3600 });
  const value = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + claim;
  let signature;
  try {
    signature = sign('RSA-SHA256', Buffer.from(value), createPrivateKey(account.private_key)).toString('base64url');
  } catch {
    throw new Error('GSC_CREDENTIAL_INVALID');
  }
  const result = await requestJson(tokenUrl, {
    method: 'POST', body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: value + '.' + signature,
    }),
  }, 'GSC_TOKEN');
  if (!result.access_token) throw new Error('GSC_TOKEN_INVALID');
  return result.access_token;
}

export function searchQuery(startDate, endDate, dimensions, rowLimit) {
  return {
    startDate, endDate, type: 'web', dataState: 'final', dimensions, rowLimit,
    dimensionFilterGroups: [{ filters: [{ dimension: 'page', operator: 'equals', expression: branchUrl }] }],
  };
}

export async function getSearchConsole(secret, now = new Date()) {
  if (!secret) throw new Error('GSC_NOT_CONFIGURED');
  const token = await accessToken(secret);
  const jsonPost = value => ({
    method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Los_Angeles', year: 'numeric', month: '2-digit', day: '2-digit' });
  const end = date.format(new Date(now.getTime() - 3 * 86400000));
  const start = date.format(new Date(now.getTime() - 58 * 86400000));
  const endpoint = 'https://www.googleapis.com/webmasters/v3/sites/' + encodeURIComponent(property) + '/searchAnalytics/query';
  const [days, queries, inspection] = await Promise.all([
    requestJson(endpoint, jsonPost(searchQuery(start, end, ['date'], 60)), 'GSC_REPORT'),
    requestJson(endpoint, jsonPost(searchQuery(start, end, ['query'], 25)), 'GSC_REPORT'),
    requestJson('https://searchconsole.googleapis.com/v1/urlInspection/index:inspect',
      jsonPost({ inspectionUrl: branchUrl, siteUrl: property, languageCode: 'tr-TR' }), 'GSC_INSPECTION')
      .then(value => {
        const r = value.inspectionResult?.indexStatusResult;
        return r ? { verdict: r.verdict, coverage: r.coverageState, canonical: r.googleCanonical } : { status: 'unavailable' };
      })
      .catch(() => ({ status: 'unavailable' })),
  ]);
  const rows = value => (value.rows ?? []).map(r => ({
    key: r.keys[0], clicks: r.clicks, impressions: r.impressions, ctr: r.ctr, position: r.position,
  }));
  return { property, page: branchUrl, start, end, days: rows(days), queries: rows(queries), inspection };
}

function attr(tag, name) {
  const match = tag.match(new RegExp('\\b' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i'));
  return match ? match[1] ?? match[2] ?? match[3] : '';
}

export function checkPage(url, status, header, html) {
  const flags = [];
  if (status !== 200) return { url, status, flags: ['HTTP_' + status] };
  if (url !== bookingUrl) {
    const canonical = (html.match(/<link\b[^>]*>/gi) ?? []).find(tag => attr(tag, 'rel').toLowerCase() === 'canonical');
    if (!canonical || attr(canonical, 'href') !== url) flags.push('CANONICAL');
    const robots = (html.match(/<meta\b[^>]*>/gi) ?? [])
      .filter(tag => ['robots', 'googlebot'].includes(attr(tag, 'name').toLowerCase()))
      .map(tag => attr(tag, 'content')).join(' ');
    if (/\bnoindex\b/i.test(header + ' ' + robots)) flags.push('NOINDEX');
  }
  if (url === branchUrl && !html.includes('/randevu?branch=2')) flags.push('BOOKING_LINK');
  return { url, status, flags };
}

export async function getTechnical() {
  const checks = await Promise.all(targets.map(async url => {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(12000), redirect: 'manual' });
      return checkPage(url, response.status, response.headers.get('x-robots-tag') || '', response.ok ? await response.text() : '');
    } catch {
      return { url, status: null, flags: ['FETCH_FAILED'] };
    }
  }));
  const sitemap = await fetch('https://ototr.com/sitemap.xml', { signal: AbortSignal.timeout(12000), redirect: 'manual' })
    .then(async response => ({ status: response.status, includesBranch: response.ok && (await response.text()).includes('<loc>' + branchUrl + '</loc>') }))
    .catch(() => ({ status: null, includesBranch: false }));
  return { checks, sitemap };
}

