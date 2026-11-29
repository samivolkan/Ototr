(function () {
  'use strict';
  const branch = 'branch-google-nilufer';
  const locationId = '13476693615171033693';
  const accountId = '114698852482564472140';
  const ttl = 5 * 60 * 1000;
  let data = null, error = '', loading = false, attempted = 0, generation = 0;
  const live = () => m === 'yor' || m === 'puan';
  const covered = () => inR('Bursa') && (!SBR || SBR.slug === 'sube-bursa-nilufer');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const number = value => value.toLocaleString('tr-TR');
  const score = value => value === null ? 'Veri yok' : value.toLocaleString('tr-TR', {minimumFractionDigits:1,maximumFractionDigits:1}) + ' / 5';
  const time = value => new Date(value).toLocaleTimeString('tr-TR', {timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit'});
  const status = document.createElement('div');
  status.id = 'google-live-status'; status.setAttribute('role','status');
  document.querySelector('.radar-header').after(status);
  const demoPaint = paint, demoFeed = feed, demoDetail = detail, demoSetM = setM;
  const unavailable = () => loading ? 'Google verileri yükleniyor' : error || 'Veri yok';
  function sourceStatus() {
    document.body.classList.toggle('google-live', live());
    status.hidden = !live();
    document.getElementById('map').setAttribute('aria-label', live() ? 'Google verileri · yalnız Bursa Nilüfer bağlı, diğer illerde veri yok' : 'Türkiye il bazlı demo ekspertiz haritası');
    const sub = document.querySelector('.sub');
    sub.innerHTML = live() ? 'Google · Nilüfer · <span id="clk"></span>' : '<i></i>Sentetik demo akışı · <span id="clk"></span>';
    if (!live()) return;
    status.innerHTML = '<span>' + escape(data ? 'Gerçek Google verisi · Nilüfer şubesi · Son okuma ' + time(data.at) : unavailable()) + '</span><button type="button" id="google-retry" '+(loading?'disabled':'')+'>Yenile</button>';
    document.getElementById('google-retry').onclick = () => load(true);
  }
  function metric(label, value, note) {
    return '<div class="c kc"><small>'+escape(label)+'</small><strong>'+escape(value)+'</strong><span class="chip">'+escape(note)+'</span></div>';
  }
  paint = function () {
    sourceStatus();
    if (!live()) { demoPaint(); return; }
    document.getElementById('toast').classList.remove('on');
    document.getElementById('labs').replaceChildren();
    document.getElementById('rg').replaceChildren();
    C.forEach(c => {
      const p = el[c[0]], has = c[0] === 'Bursa' && covered() && data;
      p.classList.remove('hot','gold');
      p.classList.toggle('dim', !inR(c[0]));
      p.style.fill = has ? (m === 'yor' ? '#e8a021' : '#f6c453') : '#1c2a43';
      const label = c[0] + ' · ' + (has ? 'Nilüfer: ' + (m === 'yor' ? number(data.total)+' yorum' : score(data.rating)) : 'Veri yok');
      p.setAttribute('aria-label', label);
      let title = p.querySelector('title');
      if (!title) { title = document.createElementNS(NS,'title'); p.appendChild(title); }
      title.textContent = label;
    });
    const d = covered() ? data : null;
    document.getElementById('kpi').innerHTML = metric('Google yorum sayısı',d?number(d.total):'Veri yok','Nilüfer · tüm zamanlar')+metric('Google puanı',d?score(d.rating):'Veri yok','Google işletme ortalaması')+metric('Bağlı şube',d?'1':'Veri yok','Yalnız Bursa Nilüfer')+metric('Son başarılı okuma',d?time(d.at):'Veri yok','Türkiye saati');
    document.getElementById('lg').textContent = 'Renkli: Nilüfer verisi · Gri iller: Veri yok';
    document.getElementById('h-top').textContent = 'İl kapsamı · yalnız Nilüfer bağlı';
    document.getElementById('top').innerHTML = C.filter(c=>inR(c[0])).sort((a,b)=>(a[0]==='Bursa'?-1:b[0]==='Bursa'?1:a[0].localeCompare(b[0],'tr'))).map(c=>{
      const has = c[0]==='Bursa' && d;
      return '<button class="tc" data-live-province="'+escape(c[0])+'"><div class="t"><span class="pl">'+PL[c[0]]+'</span></div><div class="n">'+escape(c[0])+'</div><div class="v">'+(has?(m==='yor'?number(d.total):score(d.rating)):'Veri yok')+'</div><small>'+(has?'Nilüfer şubesi':'Bağlı kaynak yok')+'</small></button>';
    }).join('');
    document.querySelectorAll('[data-live-province]').forEach(button=>button.onclick=()=>{
      sel=button.dataset.liveProvince; detail(); document.getElementById('detail').scrollIntoView({block:'nearest',behavior:'smooth'});
    });
  };
  feed = function () {
    if (!live()) { demoFeed(); return; }
    // Remove synthetic cards and their references before rendering genuine rows.
    fe = {};
    document.getElementById('h-feed').textContent = 'Google yorumları · Nilüfer';
    const d = covered() ? data : null;
    document.getElementById('feed').innerHTML = d ? (d.reviews.length ? '<ul class="google-review-list">'+d.reviews.slice(0,5).map(r=>'<li><b>'+escape(score(r.rating))+'</b><span>'+escape(r.date?new Date(r.date).toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul'}):'Tarih yok')+'</span></li>').join('')+'</ul><small>Google’dan alınan ilk sayfadan en yeni 5 yorum. İsim ve yorum metni gösterilmez.</small>' : '<p>Google yorum kaydı yok.</p>') : '<p>'+escape(covered()?unavailable():'Bu kapsamda veri yok.')+'</p>';
  };
  detail = function () {
    if (!live()) { demoDetail(); return; }
    const box = document.getElementById('detail');
    if (!sel) { box.hidden = true; return; }
    const d = sel === 'Bursa' && covered() ? data : null;
    box.hidden = false;
    box.innerHTML = '<div class="dh"><h3>'+escape(sel)+(d?' · Nilüfer':'')+'</h3><button class="x" id="cl" aria-label="Kapat">×</button></div><p>'+escape(d?number(d.total)+' Google yorumu · '+score(d.rating)+' · Yalnız Nilüfer şubesi; il toplamı değildir.':'Veri yok. Bu il veya şube için doğrulanmış Google kaynağı bağlı değil.')+'</p>';
    document.getElementById('cl').onclick = ()=>{if(sel)el[sel].classList.remove('sel');sel=null;detail();};
  };
  setM = function (key) {
    const was = live();
    if (was && key !== 'yor' && key !== 'puan') {
      document.getElementById('feed').replaceChildren(); fe = {};
      C.forEach(c=>{el[c[0]].removeAttribute('aria-label');el[c[0]].querySelector('title')?.remove();});
    }
    demoSetM(key);
    if (live()) load();
  };
  // Synthetic Google events must never touch the two live tabs.
  H.yor = function () {};
  async function session() {
    if (typeof window.OTOTRGetERPAuthSession === 'function') return window.OTOTRGetERPAuthSession();
    if (window.parent !== window && typeof window.parent.OTOTRGetERPAuthSession === 'function') return window.parent.OTOTRGetERPAuthSession();
    return null;
  }
  async function load(force = false) {
    if (loading || (!force && Date.now()-attempted < ttl)) return;
    attempted = Date.now(); loading = true; error = ''; const requestGeneration = generation;
    if(live()) refresh();
    try {
      const auth = await session();
      if (!auth?.access_token) throw Error('ERP oturumu gerekli. Gerçek veri alınamadı.');
      const config = window.OTOTR_SUPABASE_CONFIG;
      const response = await fetch(config.url+'/functions/v1/google-business-oauth', {
        method:'POST',headers:{apikey:config.publishableKey,Authorization:'Bearer '+auth.access_token,'Content-Type':'application/json'},
        body:JSON.stringify({action:'reviews',branch_id:branch,account_id:accountId,location_id:locationId}),signal:AbortSignal.timeout(45000)
      });
      if (!response.ok) throw Error(response.status===401?'ERP oturumu sona erdi.':response.status===403?'Nilüfer Google verisini görme yetkiniz yok.':'Google verisi alınamadı. Yeniden deneyin.');
      const value = await response.json();
      const total=value.totalReviewCount, rating=value.averageRating??null;
      if (!Number.isSafeInteger(total)||total<0||(total>0 && (typeof rating!=='number'||rating<1||rating>5))||!Array.isArray(value.reviews??[])) throw Error('Google yanıtı doğrulanamadı.');
      const names={ONE:1,TWO:2,THREE:3,FOUR:4,FIVE:5};
      const reviews=(value.reviews??[]).map(r=>{
        if(r.name && !r.name.startsWith('accounts/'+accountId+'/locations/'+locationId+'/reviews/')) throw Error('Google şube eşleşmesi doğrulanamadı.');
        const rating=names[r.starRating]??Number(r.starRating);
        if(!Number.isInteger(rating)||rating<1||rating>5)throw Error('Google yorum puanı doğrulanamadı.');
        return {rating,date:Number.isFinite(Date.parse(r.createTime))?r.createTime:null};
      }).sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
      const currentAuth=await session();
      if(requestGeneration!==generation || currentAuth?.access_token!==auth.access_token) return;
      data={total,rating:total===0?null:rating,reviews,at:Date.now()};
    } catch(e) { if(requestGeneration===generation){data=null;error=e.name==='TimeoutError'?'Google bağlantısı zaman aşımına uğradı.':e.message;} }
    finally {loading=false;if(live())refresh();}
  }
  window.addEventListener('storage',event=>{if(event.key!==null && event.key!=='sb-bsjkohwbtrfwrqcyhsfz-auth-token')return;generation++;data=null;attempted=0;error='Oturum değişti. Veriyi yenileyin.';if(live())refresh();});
  setInterval(()=>{if(live()&&!document.hidden)load();},30000);
  sourceStatus(); if(live())load();
})();
