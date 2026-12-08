(() => {
  const $ = (id) => document.getElementById(id);
  const form = $('settings-form');
  const options = $('options');
  const key = 'ototr.nilufer.reviews.screen.v2';
  const defaults = { theme:'blue', orientation:'auto', limit:'3', seconds:'0', source:'google', feed:'', snapshot:null };
  const googleEndpoint = 'https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth';
  const publishableKey = 'sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE';
  const niluferBranch = 'branch-google-nilufer';
  const niluferLocation = '13476693615171033693';
  const erpSessionKey = 'ototr-dealer-supabase-session-v1';
  let config;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    config = { ...defaults, ...saved };
    if (!saved?.source && (saved?.feed || saved?.snapshot)) config.source = 'json';
  }
  catch { config = { ...defaults }; }
  let data = config.source === 'json' ? config.snapshot : null;
  let offset = 0;
  let rotation;
  let refresh;
  let request;

  function parse(payload) {
    if (!Array.isArray(payload?.reviews)) throw new Error('JSON içinde reviews dizisi gerekli.');
    if (payload.branch && payload.branch !== 'nilufer') throw new Error('Kaynak Nilüfer şubesine ait olmalı.');
    const starValues = { ONE:1, TWO:2, THREE:3, FOUR:4, FIVE:5 };
    const reviews = payload.reviews.map((item) => {
      const rating = starValues[item?.starRating] ?? Number(item?.rating ?? item?.starRating);
      const date = Date.parse(item?.createTime ?? item?.date ?? item?.updateTime);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5 || !Number.isFinite(date)) return null;
      return {
        name: String(item.reviewer?.displayName || item.name || 'Google kullanıcısı').slice(0, 80),
        rating, date, text: String(item.comment ?? item.text ?? '').slice(0, 1000),
      };
    }).filter(Boolean).sort((a, b) => b.date - a.date).slice(0, 50);
    if (payload.reviews.length && !reviews.length) throw new Error('Yorumların tarih ve puan alanlarını kontrol edin.');
    return { reviews, average: Number(payload.averageRating), total: Number(payload.totalReviewCount) };
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function render() {
    $('display').dataset.theme = config.theme;
    $('display').dataset.layout = config.orientation;
    const all = data?.reviews ?? [];
    const average = data?.average;
    $('rating').hidden = !(average >= 1 && average <= 5);
    $('rating').textContent = $('rating').hidden ? '' : average.toLocaleString('tr-TR', {minimumFractionDigits:1, maximumFractionDigits:1}) + ' ★' +
      (data.total > 0 ? ' · ' + data.total.toLocaleString('tr-TR') + ' yorum' : '');
    const limit = Math.min(all.length, Math.max(3, Math.min(5, Number(config.limit) || 3)));
    const cards = Array.from({ length:limit }, (_, i) => {
      const review = all[(offset + i) % all.length];
      const card = element('article', '', 'review');
      const head = element('div', '', 'review-head');
      const avatar = element('span', review.name.charAt(0).toLocaleUpperCase('tr'), 'avatar');
      avatar.setAttribute('aria-hidden', 'true');
      const when = new Date(review.date);
      const time = element('time', when.toLocaleDateString('tr-TR'));
      time.dateTime = when.toISOString();
      head.append(avatar, element('strong', review.name), time);
      const stars = element('span', '★'.repeat(review.rating) + '☆'.repeat(5-review.rating), 'stars');
      stars.setAttribute('aria-label', '5 üzerinden ' + review.rating);
      card.append(head, stars);
      if (review.text) card.append(element('p', review.text));
      return card;
    });
    $('reviews').replaceChildren(...cards);
    $('empty').hidden = cards.length > 0;
    $('empty').textContent = config.source === 'google' || config.feed
      ? 'Şu anda görüntülenecek yorum yok.'
      : 'Yorum kaynağı Ayarlar’dan bağlanabilir.';
  }

  async function googleReviews(signal) {
    let session;
    try {
      if (window.opener?.location.origin === window.location.origin) {
        session = await window.opener.OTOTRGetLiveSession?.();
      }
    } catch { /* A different-origin tab cannot provide an ERP session. */ }
    session ??= JSON.parse(localStorage.getItem(erpSessionKey) || 'null');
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
    return parse({ ...branch, branch:'nilufer' });
  }

  async function update(feed) {
    request?.abort();
    const controller = new AbortController();
    request = controller;
    try {
      let next;
      if (config.source === 'google') next = await googleReviews(controller.signal);
      else {
        const url = new URL(feed);
        if (url.protocol !== 'https:' || url.username || url.password) throw new Error('HTTPS yorum adresi girin.');
        const response = await fetch(url, { signal:controller.signal, cache:'no-store', credentials:'omit' });
        if (!response.ok) throw new Error('Yorum kaynağına ulaşılamadı.');
        next = parse(await response.json());
      }
      if (controller.signal.aborted) return;
      if (next.reviews[0]?.date !== data?.reviews[0]?.date) offset = 0;
      data = next;
      $('status').textContent = 'Yorum kaynağı güncellendi.';
      render();
    } catch (error) {
      if (controller.signal.aborted) return;
      if (config.source === 'google' && [401,403].includes(error.cause)) {
        data = null;
        offset = 0;
        render();
      }
      $('status').textContent = error.message;
      if (!data?.reviews.length) $('empty').textContent = error.message;
    }
  }

  function start() {
    clearInterval(rotation);
    clearInterval(refresh);
    request?.abort();
    render();
    if (Number(config.seconds) > 0) rotation = setInterval(() => {
      if ((data?.reviews.length ?? 0) <= Number(config.limit) || options.open) return;
      offset = (offset + 1) % data.reviews.length;
      render();
    }, Number(config.seconds) * 1000);
    if (config.source === 'google' || config.feed) {
      update(config.feed);
      refresh = setInterval(() => update(config.feed), 300000);
    }
  }

  function openSettings() {
    for (const name of ['theme','orientation','limit','seconds','source','feed']) form.elements[name].value = config[name];
    options.showModal();
  }
  $('settings').addEventListener('click', openSettings);
  const refreshButton = $('refresh-reviews');
  refreshButton.addEventListener('click', async () => {
    if (config.source !== 'google' && !config.feed) {
      $('status').textContent = 'Bu kaynak için Ayarlar’dan yeni bir JSON dosyası yükleyin.';
      return;
    }
    refreshButton.disabled = true;
    $('status').textContent = 'Yorumlar alınıyor…';
    try { await update(config.feed); }
    finally { refreshButton.disabled = false; }
  });
  window.addEventListener('storage', (event) => {
    if (event.key !== erpSessionKey || config.source !== 'google') return;
    if (!event.newValue) {
      request?.abort();
      data = null;
      offset = 0;
      render();
    }
    void update();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key.toLowerCase() === 's' && !options.open && !event.ctrlKey && !event.metaKey && !event.altKey) openSettings();
  });
  $('close-options').addEventListener('click', () => options.close());
  $('fullscreen').disabled = !document.fullscreenEnabled;
  $('fullscreen').addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      options.close();
    } catch { $('status').textContent = 'Tam ekran açılamadı.'; }
  });

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    try {
      const values = Object.fromEntries(new FormData(form));
      const { file, ...settings } = values;
      settings.feed = settings.feed.trim();
      if (settings.feed && new URL(settings.feed).protocol !== 'https:') throw new Error('HTTPS yorum adresi girin.');
      if (file.size) settings.source = 'json';
      const snapshot = file.size ? parse(JSON.parse(await file.text())) : config.snapshot;
      const next = { ...settings, snapshot };
      localStorage.setItem(key, JSON.stringify(next));
      config = next;
      data = config.source === 'json' ? snapshot : null;
      offset = 0;
      form.elements.file.value = '';
      $('status').textContent = 'Ayarlar kaydedildi.';
      options.close();
      start();
    } catch (error) { $('status').textContent = error.message; }
    finally { submit.disabled = false; }
  });
  start();
})();
