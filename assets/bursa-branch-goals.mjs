export const branchId = 'branch-google-nilufer';
const location = {branch_id:branchId, account_id:'114698852482564472140', location_id:'13476693615171033693'};
const istanbulMonth = new Intl.DateTimeFormat('en-CA', {timeZone:'Europe/Istanbul', year:'numeric', month:'2-digit'});

export function monthKey(date = new Date()) {
  const parts = new Map(istanbulMonth.formatToParts(date).map(part => [part.type,part.value]));
  return `${parts.get('year')}-${parts.get('month')}`;
}

export async function loadReviewCounts(request, now = () => new Date()) {
  const dates = new Map();
  const tokens = new Set();
  let token;
  let total;
  do {
    const page = await request('reviews', {...location, ...(token ? {page_token:token} : {})});
    if (!Number.isSafeInteger(page.totalReviewCount) || page.totalReviewCount < 0 ||
        (total !== undefined && page.totalReviewCount !== total) ||
        (page.reviews !== undefined && !Array.isArray(page.reviews))) {
      throw new Error('Google yorum listesinin tamlığı doğrulanamadı.');
    }
    total = page.totalReviewCount;
    for (const review of page.reviews ?? []) {
      const date = new Date(typeof review.createTime === 'string' ? review.createTime : NaN);
      if (!review.reviewId || !Number.isFinite(date.getTime()) || dates.has(review.reviewId)) {
        throw new Error('Google yorum tarihleri veya kimlikleri doğrulanamadı.');
      }
      dates.set(review.reviewId, monthKey(date));
    }
    token = page.nextPageToken;
    if (token && (typeof token !== 'string' || tokens.has(token) || tokens.size >= 99)) {
      throw new Error('Google yorum sayfaları tamamlanamadı.');
    }
    if (token) tokens.add(token);
  } while (token);
  if (dates.size !== total) throw new Error('Google yorum sayısı listeyle eşleşmedi.');
  const byMonth = new Map();
  for (const month of dates.values()) byMonth.set(month, (byMonth.get(month) ?? 0) + 1);
  return {total, byMonth, fetchedAt:now()};
}

export function reviewActuals(snapshot, month) {
  if (!snapshot) return {reviewTotal:null,reviewNew:null};
  const current = monthKey(snapshot.fetchedAt);
  return {
    reviewTotal: month === current ? snapshot.total : null,
    reviewNew: month <= current ? snapshot.byMonth.get(month) ?? 0 : null
  };
}

export function createGoalsApi(client) {
  async function rpc(name, payload) {
    const {data,error} = await client.rpc(name,payload);
    if (error) throw error;
    return data;
  }
  return {
    async reviewRequest(action, payload) {
      const {data,error} = await client.auth.getSession();
      if (error || !data.session?.access_token) throw Object.assign(new Error('ERP session required'),{status:401});
      // Match the existing Google client. Its Edge Function only permits these headers in CORS.
      const response = await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth', {
        method:'POST',
        headers:{
          apikey:client.supabaseKey,
          Authorization:`Bearer ${data.session.access_token}`,
          'Content-Type':'application/json'
        },
        body:JSON.stringify({action,...payload}),
        signal:AbortSignal.timeout(15000)
      });
      if (!response.ok) throw Object.assign(new Error('Google review request failed'),{status:response.status});
      return response.json();
    },
    read(month) {
      return rpc('branch_performance_read',{p_branch:branchId,p_month:`${month}-01`});
    },
    save(month, version, rows) {
      const items = rows.map(({id,name,unit,target,actual,custom,google}) => ({
        id,name,unit,target,actual:google ? null : actual,custom:custom === true
      }));
      return rpc('branch_performance_save',{p_branch:branchId,p_month:`${month}-01`,p_expected_version:version,p_items:items});
    }
  };
}

