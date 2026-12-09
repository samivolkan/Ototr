(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const vehicles = [
    {id:'TRN-1042', model:'Renault Clio', plate:'16 DEM 042', time:'09:20'},
    {id:'TRN-1187', model:'Fiat Egea', plate:'16 DEM 087', time:'10:40'},
    {id:'TRN-1236', model:'Toyota Corolla', plate:'16 DEM 036', time:'11:15'},
    {id:'TRN-1291', model:'Volkswagen Golf', plate:'16 DEM 091', time:'13:25'}
  ];
  const googleEndpoint = 'https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth';
  const publishableKey = 'sb_publishable_2vkXvrJrWhex-e0wFdM3Bg_nVlqGGuE';
  const niluferBranch = 'branch-google-nilufer';
  const niluferLocation = '13476693615171033693';
  const deviceEndpoint = 'https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/nilufer-screen-reviews';
  const deviceStorage = 'ototr.nilufer.screen.session';
  let erpClient;
  const ratings = {ONE:1,TWO:2,THREE:3,FOUR:4,FIVE:5};
  let lastReviewSync = null;
  const criteria = [
    ['Temizlik','Mekânın temizliğini nasıl değerlendirirsiniz?'],
    ['Personel ilgisi','Personelin yaklaşımını nasıl değerlendirirsiniz?'],
    ['Tekrar tercih','Şubemizi yeniden tercih etme olasılığınız nedir?'],
    ['İkramlar','Beklerken sunulan ikramları nasıl değerlendirirsiniz?'],
    ['Fiyat','Hizmetin fiyatını nasıl değerlendirirsiniz?'],
    ['Rapor ve bilgilendirme','Ekspertiz sonuçları ne kadar açık anlatıldı?']
  ];
  const labels = ['Çok düşük','Düşük','Orta','İyi','Çok iyi'];
  const storageKey = 'ototr.nilufer.rating.preview.v1';
  const day = () => new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul'}).format(new Date());
  let stage = 'vehicle', vehicle = null, role = '', scores = [], saved = false;
  let inMemory = [];
  let thankYouTimer;
  const starsText = rating => '★'.repeat(rating) + '☆'.repeat(5-rating);
  function element(tag, text, className) {
    const el=document.createElement(tag);
    if(text) el.textContent=text;
    if(className) el.className=className;
    return el;
  }
  let reviewRows=[];
  let reviewOffset=0;
  const settings=$('display-settings');
  const settingsForm=$('display-settings-form');
  const displayKey='ototr.nilufer.display.v1';
  let display={count:4,theme:'blue',orientation:'auto'};
  try {
    const stored=JSON.parse(localStorage.getItem(displayKey));
    if([2,3,4,5,6].includes(stored?.count)) display.count=stored.count;
    if(['blue','dark','red'].includes(stored?.theme)) display.theme=stored.theme;
    if(['auto','portrait','landscape'].includes(stored?.orientation)) display.orientation=stored.orientation;
  } catch {}
  function applyDisplay() {
    document.body.dataset.interface=display.theme;
    document.body.dataset.orientation=display.orientation;
  }
  applyDisplay();
  $('settings-open').addEventListener('click',()=>{
    for(const key of Object.keys(display)) settingsForm.elements[key].value=display[key];
    settings.showModal();
  });
  $('settings-close').addEventListener('click',()=>settings.close());
  settingsForm.addEventListener('submit',event=>{
    event.preventDefault();
    const choice=new FormData(settingsForm);
    display={count:Number(choice.get('count')),theme:choice.get('theme'),orientation:choice.get('orientation')};
    try { localStorage.setItem(displayKey,JSON.stringify(display)); } catch {}
    applyDisplay();
    clearTimeout(reviewTransition);
    reviewTransition=null;
    reviewOffset=0;
    renderReviewRows();
    settings.close();
  });
  let reviewFilter='featured';
  function visibleReviews() {
    if(reviewFilter==='buyer'||reviewFilter==='seller') {
      let records=inMemory;
      try { records=JSON.parse(localStorage.getItem(storageKey)||'[]'); } catch {}
      if(!Array.isArray(records)) records=inMemory;
      return records.filter(row=>row?.role===reviewFilter && row.date===day() && Array.isArray(row.scores))
        .map(row=>{
          const stars=Math.round(row.scores.reduce((sum,n)=>sum+n,0)/row.scores.length);
          return {starRating:Object.keys(ratings)[stars-1], reviewer:{displayName:vehicles.find(v=>v.id===row.vehicle)?.plate||'Araç'}, createTime:row.date, participant:row.role, comment:'Şube puanı '+stars+' / 5 · Örnek kayıt'};
        }).reverse();
    }
    return reviewRows.filter(row=>reviewFilter==='featured'?ratings[row.starRating]>=4:ratings[row.starRating]===Number(reviewFilter));
  }
  function resetMeter() {
    const fill=$('cycle-fill');
    fill.getAnimations().forEach(a=>a.cancel());
    if(visibleReviews().length>display.count && !motionPreference.matches && !$('reviews-screen').hidden) {
      fill.animate([{transform:'scaleX(0)'},{transform:'scaleX(1)'}],{duration:6200,fill:'forwards'});
    }
  }
  document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>{
    reviewFilter=button.dataset.filter;
    reviewOffset=0;
    clearTimeout(reviewTransition);
    reviewTransition=null;
    document.querySelectorAll('[data-filter]').forEach(b=>b.setAttribute('aria-pressed',String(b===button)));
    renderReviewRows();
  }));
  let reviewTransition=null;
  const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
  function originalReviewText(value) {
    if(typeof value!=='string') return '';
    const text=value.trim();
    const translated=/^\s*[([](?:translated by google|google tarafından çevrildi)[)\]][ \t]*$/imu;
    const original=/^\s*[([](?:original|orijinal|özgün metin)[)\]][ \t]*$/imu;
    const translation=text.match(translated);
    if(!translation) return text;
    const source=text.match(original);
    if(!source) return translation.index===0?'':text.slice(0,translation.index).trim();
    const start=source.index+source[0].length;
    return text.slice(start,translation.index>source.index?translation.index:undefined).trim();
  }
  function renderReviewRows() {
      const cards = visibleReviews().slice(reviewOffset,reviewOffset+display.count).map((review,i) => {
        const rating=ratings[review.starRating];
        const name=review.reviewer?.displayName || 'Google kullanıcısı';
        const card=element('article',null,'review-card');
        card.style.setProperty('--delay',i*65+'ms');
        const header=element('div',null,'review-head');
        const icon=element('span',name.trim().slice(0,2).toLocaleUpperCase('tr-TR'),'avatar');
        icon.setAttribute('aria-hidden','true');
        header.append(icon,element('strong',name));
        if(rating) header.append(element('span',rating+'★ '+(review.participant?'ŞUBE PUANI':'GOOGLE YORUMU'),'review-badge'));
        if(review.participant) header.append(element('span',review.participant==='buyer'?'Alıcı':'Satıcı','review-role'));
        if(rating) {
          const stars=element('span',starsText(rating),'review-stars');
          stars.setAttribute('aria-label','5 üzerinden '+rating);
          card.append(header,stars);
        }
        if (Number.isFinite(Date.parse(review.createTime))) {
          const date=element('time',new Date(review.createTime).toLocaleDateString('tr-TR',{timeZone:'Europe/Istanbul'}),'review-date');
          date.dateTime=review.createTime;
          header.append(date);
        }
        if(!rating) card.append(header);
        const comment=originalReviewText(review.comment);
        if(comment) card.append(element('p',comment));
        return card;
      });
      if(!cards.length) cards.push(element('p',reviewFilter==='buyer'||reviewFilter==='seller'?'Bu işlem tarafı için bugün kayıt yok.':'Bu filtrede gösterilecek yorum yok.','review-empty'));
      $('review-list').replaceChildren(...cards);
      resetMeter();
  }
  function cycleReviewRows() {
    if(visibleReviews().length<=display.count || $('reviews-screen').hidden || document.hidden || reviewTransition!==null) return;
    const advance=()=>{
      reviewOffset=reviewOffset+display.count<visibleReviews().length?reviewOffset+display.count:0;
      reviewTransition=null;
      renderReviewRows();
    };
    if(motionPreference.matches) { advance(); return; }
    document.querySelectorAll('#review-list .review-card').forEach(card=>card.classList.add('review-exit'));
    reviewTransition=setTimeout(advance,915);
  }
  setInterval(cycleReviewRows,6200);
  async function readDevice(deviceKey, signal) {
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

  async function googleReviews(signal) {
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

  async function updateReviews() {
    const status = $('review-status');
    try {
      const data = await googleReviews(AbortSignal.timeout(20000));
      const updated = new Date(data.updatedAt);
      if(data.branch!=='nilufer' || !Array.isArray(data.reviews) || !Number.isFinite(updated.getTime())) {
        throw new Error('Nilüfer verisi doğrulanamadı');
      }
      const reviews = data.reviews;
      if (JSON.stringify(reviews)!==JSON.stringify(reviewRows)) {
        reviewRows=reviews;
        reviewOffset=0;
        clearTimeout(reviewTransition);
        reviewTransition=null;
        renderReviewRows();
      }
      const score=Number(data.averageRating);
      const total=Number(data.totalReviewCount);
      if(score>=1 && score<=5 && Number.isInteger(total) && total>=0) {
        $('rating-value').textContent=score.toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1});
        $('google-summary').textContent=total.toLocaleString('tr-TR')+' müşteri değerlendirmesi';
        $('hero-stars').textContent=starsText(Math.round(score));
        $('rating-highlight').hidden=false;
      }
      lastReviewSync=updated;
      status.dataset.updatedAt=updated.toISOString();
      status.textContent=reviews.length?'Güncellendi '+istanbulTime(updated):'Henüz yorum yok.';
    } catch (error) {
      if ([401,403].includes(error.cause)) {
        sessionStorage.removeItem(deviceStorage);
        lastReviewSync=null;
        reviewRows=[];
        $('review-list').replaceChildren();
        $('rating-highlight').hidden=true;
        delete status.dataset.updatedAt;
      }
      status.textContent=lastReviewSync?'Son alım '+istanbulTime(lastReviewSync)+' · Bağlantı kesildi':(error.message || 'Yorumlar şu anda alınamadı.');
    }
  }
  function istanbulTime(value) {
    return value.toLocaleTimeString('tr-TR',{timeZone:'Europe/Istanbul',hour:'2-digit',minute:'2-digit'});
  }
  $('device-file').addEventListener('change', async (event)=>{
    const input=event.currentTarget;
    const file=input.files[0];
    if(!file) return;
    try {
      if(file.size>1000000) throw new Error('Yetkili Nilüfer HTML dosyasını seçin.');
      const match=(await file.text()).match(/const screenKey = '([a-f0-9]{64})';/);
      if(!match) throw new Error('Yetkili Nilüfer HTML dosyasını seçin.');
      await readDevice(match[1],AbortSignal.timeout(20000));
      sessionStorage.setItem(deviceStorage,match[1]);
      await updateReviews();
    } catch (error) { $('review-status').textContent=error.message; }
    finally { input.value=''; }
  });
  updateReviews();
  setInterval(updateReviews,300000);
  function reset() {
    stage='vehicle'; vehicle=null; role=''; scores=[]; saved=false;
  }
  function show(mode) {
    clearTimeout(thankYouTimer);
    const rate=mode==='rate';
    const hero=$('hero');
    if(rate) hero.style.setProperty('--review-panel-height',hero.getBoundingClientRect().height+'px');
    else hero.style.removeProperty('--review-panel-height');
    $('reviews-screen').hidden=rate;
    $('rating-screen').hidden=!rate;
    $('google-profile').hidden=rate;
    $('show-reviews').setAttribute('aria-pressed',String(!rate));
    $('show-rating').setAttribute('aria-pressed',String(rate));
    if (rate) render(); else renderReviewRows();
  }
  function choiceMarkup(items,name,chosen) {
    return '<div class="choices">' + items.map(item=>
      '<div class="choice"><button type="button" id="'+name+'-'+item.id+'" value="'+item.id+'" data-selected="'+(chosen===item.id)+'"><strong>'+item.label+'</strong>'+
      (item.plate?'<span class="vehicle-meta"><span class="vehicle-plate"><span aria-hidden="true">TR</span><b>'+item.plate+'</b></span><small>'+item.detail+'</small></span>':'<small>'+item.detail+'</small>')+
      '</button></div>').join('') + '</div>';
  }
  function buttons(back, next, disabled=false) {
    return '<div class="actions">'+(back?'<button type="button" id="back" class="action">Geri</button>':'')+(next?'<button type="button" id="next" class="action primary '+(!back?'only':'')+'" '+(disabled?'disabled':'')+'>'+next+'</button>':'')+'</div>';
  }
  function render() {
    $('error').textContent='';
    const root=$('step');
    const active=stage==='vehicle'?0:stage==='role'?1:2;
    document.querySelectorAll('#stages li').forEach((el,i)=>i===active?el.setAttribute('aria-current','step'):el.removeAttribute('aria-current'));
    $('stages').hidden=stage==='complete';
    if(stage==='vehicle') {
      const list=vehicles.map(v=>({id:v.id,label:v.model,plate:v.plate,detail:v.time}));
      root.innerHTML='<h2 tabindex="-1">Bugünkü aracınızı seçin</h2><p>Bugünkü ekspertiz listesi · Örnek kayıtlar</p>'+choiceMarkup(list,'vehicle',vehicle?.id);
      root.querySelectorAll('.choice button').forEach(input=>input.addEventListener('click',()=>{
        const nextVehicle=vehicles.find(item=>item.id===input.value);
        if(vehicle?.id!==nextVehicle.id) {role='';scores=[];}
        vehicle=nextVehicle;
        stage='role';
        render();
      }));
    } else if(stage==='role') {
      root.innerHTML='<p class="context">'+vehicle.model+' · '+vehicle.plate+'</p><h2 tabindex="-1">İşlemdeki tarafınız</h2>'+choiceMarkup([{id:'buyer',label:'Alıcı',detail:'Aracı satın alan taraf'},{id:'seller',label:'Satıcı',detail:'Aracı satan taraf'}],'role',role)+buttons(true,'');
      root.querySelectorAll('.choice button').forEach(input=>input.addEventListener('click',()=>{
        if(role!==input.value) scores=[];
        role=input.value;
        stage='question';
        render();
      }));
    } else if(stage==='question') {
      const rows=criteria.map(([name, prompt], row) => {
        const radio=labels.map((label,i)=>{
          const id='star-'+row+'-'+(i+1);
          return '<div class="star-unit"><input id="'+id+'" type="radio" name="score-'+row+'" value="'+(i+1)+'" '+(scores[row]===i+1?'checked':'')+'><label for="'+id+'" aria-label="'+(i+1)+' yıldız · '+label+'">★</label></div>';
        }).join('');
        return '<section class="criterion-row" data-row="'+row+'"><div><h3 id="criterion-'+row+'">'+name+'</h3><p>'+prompt+'</p></div><fieldset class="stars" aria-labelledby="criterion-'+row+'">'+radio+'</fieldset></section>';
      }).join('');
      root.innerHTML='<p class="context">'+vehicle.model+' · '+(role==='buyer'?'Alıcı':'Satıcı')+'</p><h2 tabindex="-1">Şube deneyiminizi puanlayın</h2><div class="score-row"><p id="rating-progress" role="status"></p><div class="live-average"><span>Ortalama</span><span id="live-average-value" aria-live="polite" aria-atomic="true"><span aria-hidden="true">—</span></span><small>/ 5</small></div></div><div class="all-criteria">'+rows+'</div>'+buttons(true,'Puanlamayı kaydet',true);
      root.querySelectorAll('.criterion-row').forEach((item,row)=>{
        item.querySelectorAll('input').forEach(input=>input.addEventListener('change',()=>{
          scores[row]=Number(input.value);
          lightStars(row,true);
          updateProgress();
        }));
        lightStars(row,false);
      });
      updateProgress();
    } else {
      root.innerHTML='<div class="thanks"><span class="done-icon" aria-hidden="true">✓</span><h2 tabindex="-1">Teşekkür ederiz!</h2><p>Değerlendirmeniz alındı.</p><div class="thanks-meter" aria-hidden="true"></div>'+buttons(false,'Yorumlara dön')+'</div>';
      thankYouTimer=setTimeout(()=>{
        if(stage==='complete') next();
      },3200);
    }
    $('back')?.addEventListener('click',back);
    $('next')?.addEventListener('click',next);
    root.classList.remove('enter');
    requestAnimationFrame(()=>root.classList.add('enter'));
    root.querySelector('h2')?.focus({preventScroll:true});
  }
  function lightStars(row,animate) {
    const score=scores[row]||0;
    document.querySelectorAll('[data-row="'+row+'"] .star-unit').forEach((unit,i)=>{
      unit.classList.toggle('lit',i<score);
      const label=unit.querySelector('label');
      label.classList.remove('pop');
      if(animate && i<score) {
        label.style.animationDelay=i*38+'ms';
        requestAnimationFrame(()=>label.classList.add('pop'));
      }
    });
  }
  function updateProgress() {
    const count=scores.filter(Boolean).length;
    $('next').disabled=count!==criteria.length;
    const value=$('live-average-value');
    const current=count?(scores.reduce((sum,score)=>sum+score,0)/count).toLocaleString('tr-TR',{minimumFractionDigits:1,maximumFractionDigits:1}):'—';
    const previous=value.dataset.value??'—';
    if(previous!==current) {
      value.setAttribute('aria-label',count?'Ortalama '+current+' / 5':'Henüz puan verilmedi');
      value.dataset.value=current;
      const slots=[...current].map((char,index)=>{
        const slot=element('span',null,'score-digit');
        slot.setAttribute('aria-hidden','true');
        const prior=previous[index];
        if(prior && prior!==char && !motionPreference.matches) {
          slot.classList.add('rolling');
          slot.append(element('span',prior,'score-digit-old'));
        }
        slot.append(element('span',char,'score-digit-new'));
        return slot;
      });
      value.replaceChildren(...slots);
    }
    $('rating-progress').textContent=count===criteria.length?'Tüm kriterler puanlandı.':count+' / '+criteria.length+' kriter puanlandı';
  }
  function back() {
    if(stage==='role') stage='vehicle';
    else if(stage==='question') stage='role';
    render();
  }
  function next() {
    if(stage==='question' && scores.filter(Boolean).length===criteria.length) {
      if(!save()) return;
      stage='complete';
    } else if(stage==='complete') {
      reset();
      show('reviews');
      $('show-reviews').focus();
      return;
    }
    render();
  }
  function save() {
    if(saved || !vehicle || !role || criteria.some((_,i)=>!Number.isInteger(scores[i])||scores[i]<1||scores[i]>5)) return false;
    let records=inMemory;
    try {
      const value=JSON.parse(localStorage.getItem(storageKey)||'[]');
      if(Array.isArray(value)) records=value;
    } catch {}
    const today=day();
    records=records.filter(record=>record?.date===today);
    if(records.some(record=>record.vehicle===vehicle.id && record.role===role)) {
      $('error').textContent='Bu araç ve işlem tarafı için bugün puan kaydedilmiş.';
      return false;
    }
    const record={date:today,vehicle:vehicle.id,role,scores:[...scores]};
    inMemory=[...records,record];
    try {
      localStorage.setItem(storageKey,JSON.stringify(inMemory));
      saved=true;
    } catch { saved='memory'; }
    return true;
  }
  $('show-reviews').addEventListener('click',()=>{reset();show('reviews');});
  $('show-rating').addEventListener('click',()=>{if($('rating-screen').hidden)show('rate');});
  const fullscreen=$('full-screen');
  fullscreen.hidden=!document.fullscreenEnabled;
  fullscreen.addEventListener('click',async()=>{
    try {
      if(document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { $('full-text').textContent='Tam ekran kullanılamıyor'; }
  });
  document.addEventListener('fullscreenchange',()=>{$('full-text').textContent=document.fullscreenElement?'Tam ekrandan çık':'Tam ekran';});
})();
