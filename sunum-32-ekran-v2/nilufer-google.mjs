const googleEndpoint = 'https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth';
const publishableKey = 'sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE';
const niluferBranch = 'branch-google-nilufer';
const niluferLocation = '13476693615171033693';
const deviceEndpoint = 'https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/nilufer-screen-reviews';
export const deviceStorage = 'ototr.nilufer.screen.session';
let erpClient;

export async function readDevice(deviceKey, signal) {
  const response = await fetch(deviceEndpoint, {
    signal, cache:'no-store', credentials:'omit', referrerPolicy:'no-referrer',
    headers:{ 'x-ototr-screen-key':deviceKey },
  });
  if (response.status === 401 || response.status === 403) throw new Error('Nilüfer ekran yetkisi geçersiz.', { cause:response.status });
  if (!response.ok) throw new Error('Nilüfer yorum servisine ulaşılamadı.');
  const payload = await response.json();
  if (payload.branch !== 'nilufer' || !Number.isFinite(Date.parse(payload.updatedAt))) {
    throw new Error('Nilüfer yorum kaynağı doğrulanamadı.');
  }
  return payload;
}

export async function googleReviews(signal) {
  const deviceKey = sessionStorage.getItem(deviceStorage);
  if (deviceKey) return readDevice(deviceKey, signal);
  let session = null;
  if (location.origin === 'https://samivolkan.github.io') {
    const { r: client } = await (erpClient ??= import('../saha-satis/assets/feedbackLoader-puddZXLE.js')
      .catch(error => { erpClient = null; throw error; }));
    const { data: auth } = await client.auth.getSession();
    session = auth.session;
  }
  if (!session?.access_token) throw new Error('Canlı yorumlar için aynı tarayıcıda yetkili ERP oturumu açın.', { cause:401 });
  const response = await fetch(googleEndpoint, {
    method:'POST', signal, cache:'no-store', credentials:'omit',
    headers:{ apikey:publishableKey, Authorization:'Bearer ' + session.access_token, 'Content-Type':'application/json' },
    body:JSON.stringify({ action:'sync_reviews', branch_ids:[niluferBranch] }),
  });
  if (response.status === 401) throw new Error('ERP oturumu sona erdi. ERP’ye yeniden giriş yapın.', { cause:401 });
  if (response.status === 403) throw new Error('Bu ERP hesabının Google yorumlarını okuma yetkisi yok.', { cause:403 });
  if (!response.ok) throw new Error('Google yorum servisine ulaşılamadı.');
  const payload = await response.json();
  const branch = payload.branches?.find(item => item.branch_id === niluferBranch && String(item.location_id) === niluferLocation);
  if (!branch || branch.pagination_complete !== true) throw new Error('Nilüfer Google yorumları eksiksiz alınamadı. ERP’de Google bağlantısını kontrol edin.');
  return { ...branch, branch:'nilufer', updatedAt:new Date().toISOString() };
}
