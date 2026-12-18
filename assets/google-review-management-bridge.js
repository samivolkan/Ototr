(function () {
  'use strict';

  const embedded = new URLSearchParams(location.search).get('embedded') === '1' && window.parent !== window;
  let parentApi = null;
  try { if (embedded && window.parent.location.origin === location.origin) parentApi = window.parent.OTOTRGoogleReputation; } catch (_) {}
  // The ERP shell loads optional Google modules asynchronously. Resolve the
  // parent API lazily so the iframe never captures a null API during the first
  // paint (the old behavior made "Yeni yanıt" appear to do nothing).
  const getAI = () => {
    try { return embedded && window.parent.location.origin === location.origin ? (window.parent.OTOTRGoogleReviewAI || null) : null; }
    catch (_) { return null; }
  };
  let aiLoadPromise;
  function ensureParentAI() {
    if (!embedded) return Promise.resolve(null);
    const existing = getAI();
    if (existing) return Promise.resolve(existing);
    if (!aiLoadPromise) aiLoadPromise = new Promise(resolve => {
      try {
        const doc = window.parent.document;
        const found = doc.querySelector('script[data-ototr-google-ai]');
        if (found) { found.addEventListener('load', () => resolve(getAI()), { once: true }); setTimeout(() => resolve(getAI()), 1500); return; }
        const script = doc.createElement('script');
        const release=window.parent.OTOTRReviewRelease;
        const version=encodeURIComponent(release?.version && release?.commit ? release.version+'.'+release.commit : 'google-workflow-26');
        script.src = new URL('assets/google-review-ai.js?v='+version, window.parent.location.href).href;
        script.dataset.ototrGoogleAi = '1';
        script.onload = () => resolve(getAI());
        script.onerror = () => resolve(null);
        doc.head.appendChild(script);
        setTimeout(() => resolve(getAI()), 3000);
      } catch (_) { resolve(null); }
    });
    return aiLoadPromise;
  }
  void ensureParentAI();
  const aiProxy = (name) => (...args) => getAI()?.[name]?.(...args);
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const liveIds = new Map();
  let nextId = -1; // Demo forms allocate positive IDs; keep the namespaces disjoint.
  const workIds = new Map();
  const liveBranchId = 'branch-google-nilufer';
  const builtinIds = new Set(['branch-google-nilufer', 'branch-google-gebze', 'branch-google-inegol']);
  const currentBranchId = () => window.OTOTRReviewLiveViews?.getBranchId?.() || liveBranchId;
  const currentBranchIsLive = () => window.OTOTRReviewLiveViews?.isLive?.() ?? currentBranchId() === liveBranchId;
  const branchIndex = id => id === 'branch-google-gebze' ? 1 : id === 'branch-google-inegol' ? 2 : id === liveBranchId ? 0 : -1;
  const branchTarget = id => typeof BRANCHES !== 'undefined' && Array.isArray(BRANCHES) ? BRANCHES.find(branch => branch.id === id || branch.erpBranchId === id) || (branchIndex(id) >= 0 ? BRANCHES[branchIndex(id)] : null) : null;

  function branchFullName(branch) {
    return `${branch.city || ''} ${branch.name || ''}`.trim();
  }

  function applyScope() {
    if (typeof BRANCHES === 'undefined' || !Array.isArray(BRANCHES)) return;
    BRANCHES.forEach((branch, index) => {
      const fullName = branchFullName(branch);
      const known = builtinIds.has(branch.id) || index < 3 || String(branch.id || '').startsWith('branch-custom-');
      branch.hidden = !known;
      branch.erpBranchId = branch.erpBranchId || (index === 0 ? liveBranchId : index === 1 ? 'branch-google-gebze' : index === 2 ? 'branch-google-inegol' : branch.id);
      branch.live = branch.erpBranchId === liveBranchId || branch.lifecycle === 'live' || branch.lifecycle === 'active' || branch.mode === 'live';
      branch.demo = !branch.live;
      if (branch.demo) {
        branch.gbp = '';
        branch.lastSync = 'Demo veri · dış gönderim kapalı';
      }
    });
    // Keep custom registry branches; only the static seed rows outside the
    // three supported built-ins are discarded.
    for (let i = BRANCHES.length - 1; i >= 3; i--) {
      if (!String(BRANCHES[i]?.id || '').startsWith('branch-custom-')) BRANCHES.splice(i, 1);
    }
    [LEGAL_CASES, COMPLAINTS, APPROVALS].forEach(rows => rows?.forEach(row => { row.branchIdx = 1 + Number(row.branchIdx || 0) % 2; }));
    if (typeof REVIEWS !== 'undefined' && Array.isArray(REVIEWS)) {
      REVIEWS.forEach((review, index) => {
        review.store = index % 2 ? 'Kocaeli Gebze' : 'Bursa İnegöl';
        review.demo = true;
      });
    }
  }

  function hydrateLiveNilufer() {
    if (typeof BRANCHES === 'undefined' || typeof REVIEWS === 'undefined') return;
    // Keep this loader callable by the legacy embedded test harness as well
    // as by the dynamic branch registry in the live shell.
    const branchId = typeof currentBranchId === 'function' ? currentBranchId() : liveBranchId;
    const liveEnabled = typeof currentBranchIsLive === 'function' ? currentBranchIsLive() : branchId === liveBranchId;
    const targetFor = typeof branchTarget === 'function' ? branchTarget : (id => BRANCHES.find(branch => branch.id === id || branch.erpBranchId === id));
    const indexFor = typeof branchIndex === 'function' ? branchIndex : (id => id === liveBranchId ? 0 : -1);
    if (!liveEnabled) return;
    const live = parentApi?.getBranchById?.(branchId);
    const sourceReviews = parentApi?.fetchGoogleReviews?.(branchId) || [];
    const aiApi = typeof ai !== 'undefined' ? ai : getAI();
    const items = aiApi?.getWorkflowItems?.() || [];
    const reviews = sourceReviews.map(review => aiApi?.getEffectiveReview?.(review, live) || review);
    const policy = window.OTOTRReviewManagement?.state?.policy;
    const registry = window.OTOTRReviewLiveViews?.getBranchRegistry?.().find(item => item.id === branchId);
    const slaHours = Number(policy?.default_sla_hours) || Number(registry?.sla_hours) || 24;
    const target = targetFor(branchId);
    const hasComment = review => Boolean(String(review.comment || '').trim().replace(/^Yorum metni paylaşılmamış\.?$/i, ''));
    const isCritical = review => [1, 2].includes(Number(review.rating)) && hasComment(review);
    if (target) {
      target.actual = Number(live?.googleReviewCount ?? reviews.length);
      target.rating = Number(live?.googleRating ?? 0);
      // The ERP target is a monthly value. Keep a visible, safe fallback when
      // an older branch record has not populated monthlyTarget yet.
      const configuredTarget = Number(live?.monthlyTarget ?? live?.target ?? registry?.target ?? 0);
      target.target = configuredTarget > 0 ? configuredTarget : 200;
      target.slaH = slaHours;
      target.autoreply = policy?.auto_reply_enabled === true;
      target.gbp = live?.googleLocationId || live?.locationId || registry?.location_id || '';
      target.slaRate = 0;
      target.responseRate = reviews.length ? Math.round(reviews.filter(r => r.isReplied).length / reviews.length * 100) : 0;
      target.criticalRate = reviews.length ? Math.round(reviews.filter(isCritical).length / reviews.length * 100) : 0;
      // The ERP already formats this display field in Turkish. Parsing it
      // again can fail, or silently swap day/month for dates such as 7.11.
      const syncText = String(live?.lastSyncedAt || '');
      const localizedSync = /^\d{1,2}\.\d{1,2}\.\d{4}(?:,)?\s+\d{1,2}:\d{2}(?::\d{2})?$/.test(syncText);
      const syncDate = syncText ? new Date(syncText) : null;
      target.lastSync = localizedSync ? syncText : Number.isFinite(syncDate?.getTime())
        ? syncDate.toLocaleString('tr-TR') : syncText ? 'Zaman bilgisi alınamadı' : 'Senkronizasyon bekleniyor';
    }
    const mapped = reviews.filter(review => !review.demo && review.id && (review.branchId === branchId || !review.branchId)).map(review => {
      if (!liveIds.has(review.id)) liveIds.set(review.id, nextId--);
      const item = items.find(i => i.kind === 'reply' && i.branch_id === branchId && i.review_id === review.googleReviewId);
      const task = items.find(i => i.kind !== 'reply' && i.status === 'open' && i.branch_id === branchId && i.review_id === review.googleReviewId);
      const routedTo = task?.kind === 'branch' ? 'store' : task?.kind || null;
      const replyDate = review.replyUpdatedAt || review.replyDate || null;
      const rating = Number(review.rating);
      const critical = isCritical(review);
      return ({
      id: liveIds.get(review.id),
      erpReviewId: review.id,
      demo: false,
      googleReviewId: review.googleReviewId,
      branchId,
      store: `${live?.city || live?.name?.match?.(/(Bursa|Kocaeli|İstanbul|Ankara)\s+([^,]+)/)?.[1] || target?.city || ''} ${live?.name?.replace?.(/^OTOTR(?: Oto Ekspertiz)?\s+/i, '').replace?.(/\s+Şubesi?$/i, '') || target?.name || ''}`.trim(),
      author: escape(review.reviewerName || 'Google kullanıcısı'),
      stars: Math.max(1, Math.min(5, Number(review.rating) || 1)),
      risk: critical ? 85 : rating >= 1 && rating <= 3 ? 40 : 8,
      riskSource: 'Yıldız puanı kuralı; AI risk ölçümü değildir',
      aiAnalysis: item?.review_snapshot?.ai_analysis || null,
      tag: critical ? 'Kritik' : rating >= 1 && rating <= 2 ? 'Düşük puan' : rating >= 4 ? 'Olumlu' : 'Takip',
      text: escape(review.comment || ''),
      drafts: [escape(review.isReplied ? review.replyText || '' : item?.reply_text || 'ERP üzerinden taslak hazırlamak için Yeniden düğmesini kullanın.')],
      status: review.isReplied ? 'gonderildi' : routedTo === 'legal' ? 'hukuk' : routedTo ? 'routed' : 'bekliyor',
      time: review.reviewDate ? new Date(review.reviewDate).toLocaleString('tr-TR') : 'Canlı Google kaydı',
      slaH: slaHours,
      escalated: !review.isReplied && Boolean(review.reviewDate) && Date.now() - Date.parse(review.reviewDate) > slaHours * 3600000,
      createdAt: review.reviewDate || null,
      replyDate,
      pipeline: {routedTo, stages:{received:{done:true,ts:review.reviewDate || null},classified:{done:Boolean(item?.review_snapshot?.ai_analysis),ts:item?.review_snapshot?.ai_analysis ? item.created_at : null},draft:{done:Boolean(item?.reply_text),ts:item?.created_at || null},routed:{done:Boolean(task),ts:task?.created_at || null},responded:{done:Boolean(review.isReplied),ts:replyDate},closed:{done:false,ts:null}}},
    }); });
    REVIEWS.splice(0, REVIEWS.length, ...mapped, ...REVIEWS.filter(review => review.demo));
    const replace = (collection, kind, convert) => {
      const demo = collection.filter(row => !row.erpItemId);
      const liveItems = items.filter(item => item.branch_id === branchId && item.kind === kind);
      collection.splice(0, collection.length, ...liveItems.map(item => {
        if (!workIds.has(item.id)) workIds.set(item.id, `ERP-${workIds.size + 1}`);
        return {id:workIds.get(item.id), erpItemId:item.id, branchIdx:Math.max(0, indexFor(branchId)), branch_id:branchId, version:item.version, googleReviewId:item.review_id,
          customer:escape(item.review_snapshot?.reviewer_name || 'Google kullanıcısı'),
          text:escape(item.reply_text || item.note || ''), ...convert(item)};
      }), ...demo);
    };
    replace(LEGAL_CASES, 'legal', item => ({category:'Google yorum incelemesi',assignee:'ERP hukuk kuyruğu',status:item.status === 'done' ? 'closed' : 'open',hold:item.review_snapshot?.legal_hold === true,opened:String(item.created_at || '').slice(0,10),sla:slaHours/24,review:escape(item.review_snapshot?.comment || '')}));
    replace(COMPLAINTS, 'complaint', item => ({category:'Google müşteri deneyimi',assignee:'ERP şikayet kuyruğu',status:item.status === 'done' ? 'resolved' : 'received',severity:Number(item.review_snapshot?.rating) <= 2 ? 'high' : 'normal',openedAt:Date.parse(item.created_at),slaH:slaHours,review:escape(item.review_snapshot?.comment || '')}));
    replace(APPROVALS, 'reply', item => ({type:'ERP yanıtı · '+escape(item.review_snapshot?.rejection ? 'Reddedildi' : item.status),level:1,total:1,assignedTo:'ERP yetkili onayı',slaH:slaHours,openedAt:Date.parse(item.created_at),review:escape(item.review_snapshot?.comment || '')}));
    for (let i=APPROVALS.length-1;i>=0;i--) {
      const item=items.find(item=>item.id===APPROVALS[i].erpItemId);
      if(item && (item.status !== 'approval_pending' || item.review_snapshot?.rejection)) APPROVALS.splice(i,1);
    }
  }

  const hydrateLiveBranch = hydrateLiveNilufer;

  function markEnvironment() {
    document.documentElement.dataset.erpEmbedded = embedded ? 'true' : 'false';
    const env = document.querySelector('.env');
    if (env) env.innerHTML = '<i></i>' + (parentApi ? 'Bursa ERP bağlantısı · Gebze/İnegöl demo' : 'ERP oturumu yok · canlı işlemler kapalı');
    document.querySelectorAll('option').forEach(option => {
      if (/Gebze|İnegöl/.test(option.textContent || '') && !/Demo/.test(option.textContent || '')) option.textContent += ' · Demo';
    });
    if (true) {
      STATE.onboarded = true;
      const tour = document.getElementById('tourOverlay');
      if (tour) tour.style.display = 'none';
      const role = document.getElementById('roleSelect');
      if (role) { role.disabled = true; role.title = 'Yetkiler ERP hesabınızdan doğrulanır'; if (role.options?.[0]) role.options[0].textContent='ERP oturumu'; }
    }
  }

  const avatar=document.getElementById('userAvatar');if(avatar)avatar.textContent='ERP';
  applyScope();
  hydrateLiveBranch();
  markEnvironment();
  const missing = () => toast('Canlı işlem için ERP oturumu ve Google bağlantısı gerekli.', 'warn');
  const liveRow = id => REVIEWS.find(r => r.id === id && !r.demo);
  const dirty = new Map();
  let pendingApproval = null, busy = false;
  const currentItem = row => getAI()?.getWorkflowItems?.().find(i=>i.kind==='reply' && i.branch_id===currentBranchId() && i.review_id===row.googleReviewId);
  const replyConflict = item => item?.status === 'publish_failed' && item.review_snapshot?.reply_conflict === true;
  const replyProcessing = item => ['preparing','publishing','publish_unknown'].includes(item?.status);
  const isEditing = () => dirty.size>0 || Boolean(pendingApproval) || busy;
  function googleReviewLinks(row) {
    if (!row || row.demo || !row.branchId || !parentApi) return {};
    const review = parentApi.getReviewById?.(row.erpReviewId);
    const branch = parentApi.getBranchById?.(row.branchId);
    const safe = window.parent.OTOTRGoogleComplaintBridge?.safeGoogleUrl || window.parent.googleSafeReviewUrl;
    if (!safe) return {};
    const publicReview = safe(review?.googleMapsUri);
    const snapshot = getAI()?.getWorkflowItems?.().find(item => item.kind==='reply' &&
      item.branch_id===row.branchId && item.review_id===row.googleReviewId)?.review_snapshot;
    const reply = safe(review?.reviewReplyUrl) || safe(snapshot?.review_reply_url);
    const profile = safe(branch?.publicProfileUrl) || safe(branch?.mapsUrl);
    const exact = publicReview || reply;
    const opensMaps = publicReview || /^https:\/\/(?:maps\.google\.com\/|(?:www\.)?google\.com\/maps(?:[/?]|$))/i.test(exact);
    const destination = opensMaps ? 'Google Haritalar’da' : 'Google İşletme Profili’nde';
    const link = (label, fallbackLabel) => exact ? {href:exact,label:`${label} ${destination} aç`} :
      profile ? {href:profile,label:fallbackLabel} : undefined;
    return {
      review: link('Yorumu','Şubenin Google profilini aç'),
      reply: link('Yanıtı','Yanıtı kontrol etmek için şubenin Google profilini aç')
    };
  }
  function addReviewGoogleLink(heading,link) {
    if (!heading || !link) return;
    const anchor = document.createElement('a');
    anchor.href=link.href; anchor.target='_blank'; anchor.rel='noopener noreferrer';
    anchor.className='review-google-link'; anchor.title=link.label;
    anchor.setAttribute('aria-label',link.label);
    anchor.innerHTML='<span aria-hidden="true">G</span>';
    heading.classList.add('review-google-heading');
    heading.append(anchor);
  }
  window.OTOTRReviewBridge = {hydrate:hydrateLiveBranch,isEditing,googleReviewLinks,addReviewGoogleLink};
  const lockEditing = () => getAI()?.setManagementEditing?.(isEditing());
  async function act(id, action, extra={}) {
    const row=liveRow(id); if(!row) return missing();
    // Older ERP shells exposed generate/createTask before manageReview. Keep
    // those calls as a compatibility fallback without bypassing the current
    // authenticated manageReview workflow when it is available.
    const ai = getAI();
    const api = getAI();
    if (!api?.manageReview) {
      if (['prepare','regenerate'].includes(action) && api?.generate) {
        const result = await api.generate(row.erpReviewId);
        hydrateLiveBranch();
        if (typeof renderReviews === 'function') renderReviews();
        return result;
      }
      if (['branch','legal','complaint'].includes(action) && api?.createTask) {
        const result = await api.createTask(row.erpReviewId, action);
        hydrateLiveBranch();
        if (typeof renderReviews === 'function') renderReviews();
        return result;
      }
      return missing();
    }
    if(busy)return;
    busy=true;lockEditing();
    try {
      const item=currentItem(row);
      const result=await (ai && ai.manageReview ? ai.manageReview.bind(ai) : api.manageReview.bind(api))(row.erpReviewId,action,{version:item?.version,...extra});
      dirty.delete(id);
      if(['publish','verify'].includes(action)) {
        toast(result.status==='published'?'Google yayını doğrulandı.':'Yayın sonucu: '+result.status,result.status==='published'?'ok':'warn');
      } else toast(result.status==='draft_failed'?'Taslak üretilemedi; yeniden deneyebilirsiniz.':'ERP kaydı güncellendi.',result.status==='draft_failed'?'warn':'ok');
      hydrateLiveBranch();renderReviews();
      return result;
    } catch(e) {toast(e.message || 'ERP işlemi başarısız; kayıt korunuyor.','warn');}
    finally {busy=false;lockEditing();}
  }
  const originalEmail=window.openEmail, originalConfirm=window.confirmEmail, originalRegen=window.regenDraft, originalEdit=window.editSentReply, originalSendUpdated=window.sendUpdatedReply;
  window.openEmail=id=>{
    const row=liveRow(id);if(!row)return originalEmail(id);
    const item=currentItem(row);
    if(dirty.has(id))return toast('Önce düzenlediğiniz taslağı kaydedin.','warn');
    if(item?.review_snapshot?.rejection)return toast('Bu taslak reddedildi. Önce düzenleyip yeniden kaydedin.','warn');
    if(!item?.reply_text || !['approval_pending','publish_failed'].includes(item.status)) {
      if (!getAI()?.manageReview && getAI()?.generate) return getAI().generate(row.erpReviewId);
      return toast('Önce geçerli bir taslak hazırlayın.','warn');
    }
    pendingApproval={id,version:item.version,text:item.reply_text};lockEditing();
    document.getElementById('emailFrom').textContent=`${branchTarget(currentBranchId())?.city || ''} ${branchTarget(currentBranchId())?.name || 'Şube'} · canlı Google yayını`.trim();
    document.getElementById('emailTo').textContent='Google yorumu';
    document.getElementById('emailReview').textContent=parentApi.getReviewById(row.erpReviewId)?.comment || '';
    document.getElementById('emailResp').textContent=item.reply_text;
    document.getElementById('reviewPublishNotice').textContent = 'Onayladığınız yanıt Google’da herkese açık yayımlanır.';
    document.getElementById('reviewPublishConfirm').textContent = 'Google’da yayımla';
    openModal('emailModal');
    document.querySelector('#emailModal .mfoot button')?.focus();
  };
  window.confirmEmail=async()=>{
    if(!pendingApproval)return originalConfirm();
    const approved={...pendingApproval};
    const result=await act(approved.id,'publish',{version:approved.version,text:approved.text,approved:true});
    if(result){pendingApproval=null;closeModal('emailModal');lockEditing();}
  };
  const originalClose=window.closeModal;
  window.closeModal=id=>{if(id==='emailModal'){pendingApproval=null;lockEditing();}return originalClose(id);};
  async function regenerateLiveReply(id) {
    const row=liveRow(id), item=row && currentItem(row);
    if (!row) return toast('Bu canlı yorum için ERP yanıt kaydı bulunamadı. Önce Bursa’yı yenileyin.','warn');
    if (dirty.has(id)) return toast('Önce açık düzenlemeyi kaydedin veya vazgeçin.','warn');
    if (busy) return;
    const ai = getAI() || await ensureParentAI();
    if (!ai?.manageReview) return missing();
    if (replyProcessing(item)) return toast('Önce devam eden yanıt işleminin sonucunu doğrulayın.','warn');
    if (item?.review_snapshot?.legal_hold) return toast('Hukuki bekletme aktif; canlı yanıt değiştirilemez.','warn');
    if (row.status !== 'gonderildi' && !item?.reply_text) return act(id,'prepare');
    busy=true; lockEditing();
    toast('Yeni AI taslağı hazırlanıyor…','info');
    try {
      await ai.manageReview(row.erpReviewId,'regenerate',{version:item?.version,replacePublished:row.status==='gonderildi'});
      hydrateLiveBranch(); renderReviews();
      toast('Yeni AI taslağı kaydedildi.','ok');
    } catch (error) {
      toast(error.message || 'Alternatif AI yanıtı hazırlanamadı.','warn');
    } finally { busy=false; lockEditing(); }
  }
  async function editLiveReply(id) {
    const row=liveRow(id), box=document.getElementById('draftBox');
    if (!row || !box || !(getAI() || await ensureParentAI())?.manageReview) return missing();
    if (busy) return;
    const item = currentItem(row);
    if (replyProcessing(item)) return toast('Önce devam eden yanıt işleminin sonucunu doğrulayın.','warn');
    if (item?.review_snapshot?.legal_hold) return toast('Hukuki bekletme aktif; canlı yanıt değiştirilemez.','warn');
    box.readOnly=false; box.dataset.liveEditing='1'; box.focus();
    dirty.set(id,{text:box.value,version:item?.version,published:true}); lockEditing();
    renderReviews(); document.getElementById('draftBox')?.focus();
    toast('Yanıt düzenleme modu açıldı. Değişiklikten sonra Kaydet’e basın.','info');
  }
  async function saveLiveUpdatedReply(id) {
    const row=liveRow(id), box=document.getElementById('draftBox');
    if (!row || !box) return missing();
    const text=box.value.trim();
    const edit = dirty.get(id);
    if (busy || !edit?.published) return;
    if (!text || text.length > 4000) return toast('Yanıt 1–4000 karakter olmalıdır.','warn');
    const api = getAI();
    if (!api?.manageReview) return missing();
    busy=true; lockEditing();
    try {
      const data=await api.manageReview(row.erpReviewId,'save',{version:edit.version,text,replacePublished:true});
      dirty.delete(id); box.readOnly=true; box.dataset.liveEditing='';
      hydrateLiveBranch(); renderReviews();
      toast('Taslak kaydedildi. Google’da yayımlamak için “Güncel yanıtı gönder”e basın.','ok');
      return data;
    } catch (e) { toast(e.message || 'Güncel yanıt kaydedilemedi.','warn'); }
    finally { busy=false; lockEditing(); }
  }
  const savedReplacement = item => Boolean(item?.status === 'approval_pending' && item.expected_reply && item.reply_text &&
    !item.review_snapshot?.legal_hold && !item.review_snapshot?.rejection && !item.review_snapshot?.reply_conflict);
  function sendLiveUpdatedReply(id) {
    const row = liveRow(id), item = row && currentItem(row);
    if (busy || dirty.has(id) || !savedReplacement(item)) return;
    return act(id,'publish',{text:item.reply_text,version:item.version,approved:true,replacePublished:true});
  }
  window.cancelLiveReplyEdit = id => {
    if (busy) return;
    dirty.delete(id); lockEditing(); renderReviews();
  };
  window.saveLiveUpdatedReply = saveLiveUpdatedReply;
  window.editSentReply=id=>liveRow(id)?editLiveReply(id):originalEdit?.(id);
  window.sendUpdatedReply=id=>liveRow(id)?sendLiveUpdatedReply(id):originalSendUpdated?.(id);
  window.regenDraft=id=>liveRow(id)?regenerateLiveReply(id):originalRegen(id);
  window.saveLiveDraft=id=>{const edit=dirty.get(id);if(edit)return act(id,'save',{text:edit.text,version:edit.version});};
  window.verifyLiveReply=id=>act(id,'verify');
  async function openContactTask(id) {
    const row=liveRow(id), item=row && currentItem(row), api=getAI();
    if (!item || !api?.contactTaskRequest) return toast('Görev için kayıtlı yorum ve güncel ERP oturumu gerekli.','warn');
    let modal=document.getElementById('reviewContactTask');
    if(modal) modal.remove();
    modal=document.createElement('dialog');modal.id='reviewContactTask';
    modal.style.cssText='width:min(620px,calc(100vw - 32px));max-height:85vh;overflow:auto;background:var(--card,#fff);color:var(--text,#173d39);border:1px solid var(--border,#abb);border-radius:16px;padding:22px';
    modal.setAttribute('aria-label','Şube görüşme görevi');
    const title=document.createElement('h3');title.textContent='Şube görüşme görevi';
    const description=document.createElement('p');description.textContent='Google yanıtı korunur. Görüşme, ERP ve koordinatörde aynı görev üzerinden takip edilir.';
    const content=document.createElement('div'), status=document.createElement('p');status.setAttribute('role','status');
    const close=document.createElement('button');close.className='btn';close.textContent='Kapat';close.onclick=()=>modal.close();
    modal.append(title,description,content,status,close);document.body.append(modal);modal.showModal();
    const field=(label,tag='input')=>{const wrap=document.createElement('label');wrap.style.cssText='display:grid;gap:6px;margin:12px 0';wrap.append(document.createTextNode(label));const input=document.createElement(tag);input.style.cssText='width:100%;box-sizing:border-box;padding:10px;background:inherit;color:inherit;border:1px solid var(--border,#abb);border-radius:8px';wrap.append(input);content.append(wrap);return input;};
    const action=(label,run)=>{const b=document.createElement('button');b.className='btn';b.textContent=label;b.style.margin='4px';b.onclick=async()=>{b.disabled=true;status.textContent='İşlem kaydediliyor…';try{await run();await load();status.textContent='Görev güncellendi; ERP ve ajanlar aynı kaydı izliyor.';}catch(e){status.textContent=e.message;}finally{b.disabled=false;}};content.append(b);};
    async function load(){
      status.textContent='Görev okunuyor…';const data=await api.contactTaskRequest('read',{work_item_id:item.id});content.replaceChildren();
      const task=data.task;
      if(!task){
        const source=field('Gönderen birim','select'), owner=field('Şubedeki sorumlu','select');
        for(const [list,select] of [[data.sources,source],[data.owners,owner]]) for(const option of list||[]){const o=document.createElement('option');o.value=option.id;o.textContent=option.name;select.append(o);}
        const date=field('Son görüşme tarihi');date.type='date';date.value=new Date(Date.now()+2*86400000).toISOString().slice(0,10);
        const note=field('Görüşme talimatı','textarea');note.rows=4;note.maxLength=1500;note.value='Müşteriyle görüş; deneyimini ve iyileştirme beklentisini öğren. Görüşme sonucunu, yapılan işlemi ve gerekiyorsa sonraki adımı kaydet. İletişim bilgisi yoksa bunu belirt; isim benzerliğiyle eşleştirme yapma.';
        action('Görevi ata',()=>api.contactTaskRequest('create',{work_item_id:item.id,source_id:source.value,owner_id:owner.value,due_on:date.value,note:note.value}));
      }else{
        const names={pending:'Şube kabulü bekleniyor',accepted:'Sorumluda · Görüşme sürüyor',submitted:'Sonuç kontrolü bekleniyor',returned:'Düzeltme istendi',closed:'Tamamlandı',cancelled:'İptal edildi',declined:'Şube geri çevirdi'};
        const requested=data.owners?.find(p=>p.id===data.requested_owner);
        const summary=document.createElement('p');summary.textContent=`${names[task.status]||task.status} · ${task.owner_name||(requested?'Önerilen: '+requested.name:'Şube kuyruğu')} · Son tarih: ${task.due_on}`;content.append(summary);
        const history=document.createElement('details'),heading=document.createElement('summary');heading.textContent='Görev geçmişi';history.append(heading);
        for(const event of task.events||[]){const p=document.createElement('p');p.textContent=`${event.actor_name} · ${event.action}: ${event.note||''}`;history.append(p);}content.append(history);
        const note=field('Görüşme sonucu / yapılan işlem / sonraki adım','textarea');note.rows=4;note.maxLength=2000;
        let owner=null;if((task.actions||[]).some(a=>['accept','reassign'].includes(a))){owner=field('Görev sorumlusu','select');for(const person of task.eligible_owners||[]){const o=document.createElement('option');o.value=person.id;o.textContent=person.name;o.selected=person.id===data.requested_owner;owner.append(o);}}
        const labels={accept:'Teslim al ve ata',note:'Takip notunu kaydet',submit:'Sonucu kontrole gönder',close:'Kontrol ettim, kapat',return:'Düzeltme iste',cancel:'Görevi iptal et',reassign:'Başka sorumluya devret'};
        for(const name of task.actions||[])if(labels[name])action(labels[name],()=>{if(['submit','close','return','cancel','note','reassign'].includes(name)&&note.value.trim().length<10)throw Error('En az 10 karakterlik somut sonuç veya gerekçe yazın.');return api.contactTaskRequest(name,{id:task.id,version:task.version,note:note.value,...(owner?{owner_id:owner.value}:{})});});
      }
      status.textContent='';
    }
    try{await load();}catch(e){status.textContent=e.message;}
  }

  const originalRoute=window.routeReview;
  window.routeReview=(id,target)=>liveRow(id)?act(id,target==='store'?'branch':target):originalRoute(id,target);
  const originalCloseRoute=window.closeRouting;
  window.closeRouting=id=>liveRow(id)?toast('Canlı görev durumu ERP kaydı üzerinden takip edilir.','info'):originalCloseRoute(id);
  const originalBulk=window.bulkAction;
  window.bulkAction=action=>{
    if([...SELECTED].some(id=>liveRow(id))&&action!=='clear') {
      toast('Canlı yorumları ayrı ayrı inceleyip onaylayın. Demo toplu işlemler canlı kayıtları değiştirmez.','warn');
      parentApi?.['setCenterView']?.('inbox','waiting');
      return;
    }
    return originalBulk(action);
  };
  const branchFilter=document.createElement('select');branchFilter.id='erpBranchFilter';branchFilter.setAttribute?.('aria-label','Şube ve veri ortamı');
  branchFilter.innerHTML='<option value="live">Bursa Nilüfer · Canlı</option><option value="Kocaeli Gebze">Gebze · Demo</option><option value="Bursa İnegöl">İnegöl · Demo</option><option value="all">Tümü · Canlı + Demo</option>';
  branchFilter.value=parentApi?'live':'all';
  document.getElementById('rvSort')?.after(branchFilter);
  const refreshBranchControls=()=>{
    const registry=window.OTOTRReviewLiveViews?.getBranchRegistry?.()||[];
    const known=registry.filter(item=>item?.id);
    const custom=known.filter(item=>String(item.id).startsWith('branch-custom-'));
    custom.forEach(item=>{ if(!Array.from(branchFilter.options).some(option=>option.value===item.id)){ const option=document.createElement('option');option.value=item.id;option.textContent=`${item.city||''} ${item.name||''} · ${['live','active'].includes(item.lifecycle)?'Canlı':item.lifecycle==='onboarding'?'Onboarding':'Demo'}`.trim();branchFilter.insertBefore(option,branchFilter.querySelector('option[value="all"]')); } });
    const scopeValue=document.getElementById('erpScopeValue');
    if(scopeValue&&document.getElementById('erpScopeLevel')?.value==='branch'){
      scopeValue.innerHTML='<option value="all">Tüm canlı şubeler</option>'+known.map(item=>`<option value="${escape(item.id)}">${escape(`${item.city||''} ${item.name||''}`.trim())} · ${['live','active'].includes(item.lifecycle)?'Canlı':item.lifecycle==='onboarding'?'Onboarding':'Demo'}</option>`).join('');
      scopeValue.value=currentBranchId();
    }
    const count=document.querySelector('#erpGoogleSync')?.parentElement?.querySelector('.chip.ok');
    if(count) count.textContent=`${known.filter(item=>item.lifecycle==='live'||item.id===liveBranchId).length||1} Canlı · ${known.filter(item=>item.lifecycle!=='live'&&item.id!==liveBranchId).length||2} Demo/Onboarding`;
  };
  const originalFiltered=typeof window.getFilteredReviews === 'function' ? window.getFilteredReviews : () => REVIEWS;
  window.getFilteredReviews=()=>originalFiltered().filter(row=>{
    if(branchFilter.value==='all') return true;
    if(branchFilter.value==='live') return !row.demo && (row.branchId===liveBranchId || !row.branchId);
    if(String(branchFilter.value).startsWith('branch-')) return row.branchId===branchFilter.value || row.branch_id===branchFilter.value;
    return row.demo&&row.store===branchFilter.value;
  });
  branchFilter.onchange=()=>{SELECTED.clear();SEL=null;const value=branchFilter.value==='live'? 'live' : branchFilter.value==='Kocaeli Gebze' ? 'gebze' : branchFilter.value==='Bursa İnegöl' ? 'inegol' : branchFilter.value;window.OTOTRReviewLiveViews?.setScope?.(value);hydrateLiveBranch();renderReviews();};
  window.addEventListener('ototr-branch-registry-ready',refreshBranchControls);
  refreshBranchControls();
  const originalRender=window.renderReviews;
  window.renderReviews=(...args)=>{
    const result=originalRender(...args),row=liveRow(SEL),box=document.getElementById('draftBox');
    const filtered=getFilteredReviews();
    document.querySelectorAll('#rvList .row2').forEach((node,index)=>{node.textContent+=' · '+(filtered[index]?.demo?'Demo':'Canlı');});
    const selected=REVIEWS.find(r=>r.id===SEL),meta=document.querySelector('#rvDetail .meta');
    if(selected&&meta){const badge=document.createElement('span');badge.className='chip '+(selected.demo?'warn':'ok');badge.textContent=selected.demo?'Demo · Google’a gönderilmez':'Bursa · Canlı Google kaydı';meta.prepend(badge);}
    if (row && box) {
      const links = googleReviewLinks(row);
      addReviewGoogleLink(document.querySelector('#rvDetail .review-quote h4'),links.review);
      if (row.status==='gonderildi') addReviewGoogleLink(document.querySelector('#rvDetail .draft-label h4'),links.reply);
    }
    if(!row||!box)return result;
    const item=currentItem(row),edit=dirty.get(row.id);
    const editable=Boolean(edit) || (!row.replyDate && row.status!=='gonderildi' && ['approval_pending','publish_failed'].includes(item?.status));
    box.readOnly=!editable;
    box.maxLength=4000;
    if(edit)box.value=edit.text;
    else if(item && (row.status!=='gonderildi' || savedReplacement(item) || replyConflict(item)))box.value=item.reply_text||'';
    box.oninput=()=>{dirty.set(row.id,{text:box.value,version:edit?.version ?? item?.version,published:Boolean(edit?.published)});pendingApproval=null;lockEditing();};
    const actions=document.querySelector('#rvTab-detail .actions');
    if(actions && row.status!=='gonderildi'){
      actions.innerHTML=`<button class="btn p" onclick="openEmail(${row.id})" ${editable?'':'disabled'}>✓ Onayla</button><button class="btn" onclick="regenDraft(${row.id})">↻ ${item?.reply_text?'Yeniden':'Taslak hazırla'}</button><button class="btn" onclick="saveLiveDraft(${row.id})" ${editable?'':'disabled'}>Kaydet</button>${['publishing','publish_unknown','publish_failed'].includes(item?.status)?`<button class="btn" onclick="verifyLiveReply(${row.id})">Yayın sonucunu kontrol et</button>`:''}`;
    } else if(actions){
      actions.innerHTML=replyProcessing(item) ? `<p role="status">Yanıt işleminin sonucu bekleniyor. Önce yayını doğrulayın.</p>${sentReplyFollowup(row.id)}` : `<div class="review-action-group"><h4>Yanıt</h4><div><button class="btn" onclick="editSentReply(${row.id})">Yanıtı düzenle</button><button class="btn" onclick="regenDraft(${row.id})">Alternatif AI</button>${edit?.published ? `<button class="btn p" onclick="saveLiveUpdatedReply(${row.id})">Kaydet</button><button class="btn" onclick="cancelLiveReplyEdit(${row.id})">Vazgeç</button>` : savedReplacement(item) ? `<button class="btn p" onclick="sendUpdatedReply(${row.id})">Güncel yanıtı gönder</button>` : ''}</div></div>${sentReplyFollowup(row.id)}`;
    }
    if (actions && item?.id) {
      const contact = document.createElement('button'); contact.className='btn'; contact.textContent='Şubeye görüşme görevi aç / takip et';
      contact.onclick=()=>openContactTask(row.id); actions.append(contact);
    }
    if (actions && replyConflict(item)) {
      const notice=document.createElement('div');
      notice.setAttribute('role','status');
      const message=document.createElement('p');
      message.textContent='Google’daki yanıt değişti. Taslağınızı yeniden kaydedip onaylayın.';
      notice.append(message);
      const reply=document.createElement('details');
      const summary=document.createElement('summary');
      summary.textContent='Google’daki güncel yanıtı göster';
      const text=document.createElement('p');
      text.textContent=item.review_snapshot.current_reply || 'Google’da mevcut yanıt yok.';
      reply.append(summary,text);
      notice.append(reply);
      actions.prepend(notice);
    }
    const label=document.querySelector('.draft-label .chip');
    if(label)label.textContent=row.status==='gonderildi'?(replyConflict(item)?'Yeniden incelenecek taslak':savedReplacement(item)?'Kaydedilmiş taslak':'Google yanıtı'):item?`${item.draft_source==='openai'?'OpenAI':item.draft_source==='manual'?'Elle düzenlenen':'Şablon'} · ${item.review_snapshot?.rejection ? 'Reddedildi · yeniden düzenleyin' : item.status}`:'ERP taslağı bekleniyor';
    return result;
  };
  const originalOverview = window.renderOverview;
  window.renderOverview = (...args) => {
    const result = originalOverview(...args);
    const alerts=document.getElementById('ovAlerts');if(alerts)alerts.textContent=parentApi?'Bursa canlı; Gebze ve İnegöl örnek verileri ayrı tutulur.':'Canlı veriyi görmek için ERP içinden giriş yapın.';
    const rows = REVIEWS.filter(r => !r.demo), answered = rows.filter(r => r.status === 'gonderildi');
    const timed = answered.filter(r => r.replyDate && r.createdAt);
    const within = timed.filter(r => Date.parse(r.replyDate) - Date.parse(r.createdAt) <= 86400000);
    const overdue = rows.filter(r => r.status !== 'gonderildi' && r.createdAt && Date.now()-Date.parse(r.createdAt)>86400000);
    const metrics = [['Bursa · Yorum',rows.length,'ERP’den alınan kayıtlar'],['Bursa · Puan',rows.length?(rows.reduce((s,r)=>s+r.stars,0)/rows.length).toFixed(1):'—','Alınan yorumların ortalaması'],['Bursa · Yanıt',rows.length?Math.round(answered.length/rows.length*100)+'%':'—','Google’da yanıtı bulunan'],['Bursa · SLA',timed.length?Math.round(within.length/timed.length*100)+'%':'—','Yanıt tarihi bilinen kayıtlar · 24 sa'],['Bursa · Bekleyen',rows.length-answered.length,'Henüz Google yanıtı yok'],['Bursa · Geciken',overdue.length,'24 saati aşan yanıtsız kayıtlar']];
    const box=document.getElementById('ovKpis');
    if(box) box.innerHTML=metrics.map(([label,value,note])=>`<div class="kpi"><div class="kl">${label}</div><div class="kv">${value}</div><div class="kd">${note}</div></div>`).join('');
    const watch=document.getElementById('ovWatchlist');
    if(watch) watch.innerHTML=rows.filter(r=>r.risk>=50&&r.status!=='gonderildi').slice(0,5).map(r=>`<div class="watch-row"><div class="info"><b>${r.author}</b><small>Bursa Nilüfer · ${r.stars} yıldız</small></div><button class="btn sm ghost" onclick="openReviewFromStore(${r.id})">Detay →</button></div>`).join('') || '<div class="empty">Alınan Bursa kayıtlarında yanıtsız kritik yorum yok.</div>';
    const sla=document.getElementById('ovSla');
    if(sla) sla.innerHTML=`<div class="watch-row"><div class="info"><b>Nilüfer</b><small>Bursa · canlı</small></div><div class="metric">${timed.length?Math.round(within.length/timed.length*100)+'%':'—'}</div><span class="chip">${timed.length?'Yanıt tarihi bilinen kayıtlar':'Yanıt tarihi sağlanmadı'}</span></div>` + BRANCHES.filter(b=>b.demo).map(b=>`<div class="watch-row"><div class="info"><b>${b.name}</b><small>Demo</small></div><div class="metric">%${b.slaRate}</div></div>`).join('');
    return result;
  };
  const originalCharts=window.initCharts;
  window.initCharts=()=>{
    originalCharts();
    const chartRegistry = window.__ototrCharts || (typeof charts !== 'undefined' ? charts : null);
    if(!chartRegistry)return;
    const rows=REVIEWS.filter(r=>!r.demo), now=new Date();
    const months=Array.from({length:12},(_,i)=>new Date(now.getFullYear(),now.getMonth()-11+i,1));
    const volumes=months.map(m=>rows.filter(r=>{const d=new Date(r.createdAt);return d.getFullYear()===m.getFullYear()&&d.getMonth()===m.getMonth();}).length);
    if(chartRegistry.chartTrend){const liveTarget=Math.max(1,Number(BRANCHES.find(b=>b.live)?.target)||200);const monthlyTarget=liveTarget/12;const targetSeries=chartRegistry.chartTrend.data.datasets.find(dataset=>/hedef/i.test(dataset.label||''));const actualSeries=chartRegistry.chartTrend.data.datasets.find(dataset=>/gerçek|alınan/i.test(dataset.label||''));chartRegistry.chartTrend.data.labels=months.map(m=>m.toLocaleDateString('tr-TR',{month:'short',year:'2-digit'}));if(targetSeries){targetSeries.data=months.map(()=>monthlyTarget);targetSeries.label='Bursa · aylık hedef';targetSeries.borderColor='#e11d48';targetSeries.borderWidth=3;targetSeries.borderDash=[10,5];targetSeries.pointRadius=3;targetSeries.pointBackgroundColor='#fff';targetSeries.pointBorderColor='#e11d48';targetSeries.pointBorderWidth=2;targetSeries.backgroundColor='transparent';targetSeries.order=2;}if(actualSeries){actualSeries.data=volumes;actualSeries.label='Bursa · alınan yorumlar';}chartRegistry.chartTrend.update();}
    if(chartRegistry.chartRating){chartRegistry.chartRating.data.datasets[0].data=[5,4,3,2,1].map(star=>rows.filter(r=>r.stars===star).length);chartRegistry.chartRating.update();}
    if(chartRegistry.chartResponse){const durations=rows.filter(r=>r.replyDate&&r.createdAt).map(r=>(Date.parse(r.replyDate)-Date.parse(r.createdAt))/3600000).filter(h=>h>=0);chartRegistry.chartResponse.data.datasets[0].data=[durations.filter(h=>h<2).length,durations.filter(h=>h>=2&&h<6).length,durations.filter(h=>h>=6&&h<24).length,durations.filter(h=>h>=24&&h<48).length,durations.filter(h=>h>=48).length];chartRegistry.chartResponse.update();}
  };
  const originalSimulate = window.openSimReview;
  window.openSimReview = () => {
    originalSimulate();
    document.querySelectorAll('#simBranch option').forEach(option => { if (option.value === 'Bursa Nilüfer') option.remove(); });
  };
  const originalSubmit = window.submitSim;
  window.submitSim = () => {
    const store = document.getElementById('simBranch')?.value;
    if (!['Kocaeli Gebze', 'Bursa İnegöl'].includes(store)) return toast('Simülasyon yalnızca demo şubelerde çalışır.', 'warn');
    const previous = new Set(REVIEWS.map(r => r.id));
    const result = originalSubmit();
    REVIEWS.filter(r => !previous.has(r.id)).forEach(r => { r.demo = true; });
    return result;
  };
  const originalDrawer = window.saveDrawer;
  window.saveDrawer = () => {
    if (typeof CURRENT_DRAWER !== 'undefined' && CURRENT_DRAWER === BRANCHES[0]) return toast('Bursa şube ayarları sunucu kaydıdır; demo formu canlı ayarları değiştirmez.', 'info');
    return originalDrawer();
  };
  const originalToggle = window.toggleAuto;
  window.toggleAuto = (id, val) => {
    if (id === BRANCHES[0]?.id) return toast('Bursa yayın politikası ERP sunucusunda yönetilir; yerel anahtar değiştiremez.', 'info');
    return originalToggle(id, val);
  };
  for (const [name, collection] of [['openCase',LEGAL_CASES],['advanceComplaint',COMPLAINTS],['approveApp',APPROVALS],['rejectApp',APPROVALS]]) {
    const original = window[name];
    window[name] = (id, ...args) => {
      const row = collection.find(row => row.id === id);
      if (row?.erpItemId) {
        const publishedReview = name === 'approveApp' && REVIEWS.find(r => !r.demo && r.status === 'gonderildi' && r.googleReviewId === row.googleReviewId);
        if (publishedReview && savedReplacement(currentItem(publishedReview))) return window.openReviewFromStore(publishedReview.id);
        if (getAI()?.['openItem']) return getAI()['openItem'](row.erpItemId);
        const review=REVIEWS.find(r=>!r.demo && currentItem(r)?.id===row.erpItemId);
        if(review){ switchView('reviews',{reviewId:review.id}); if (typeof selectReview === 'function') selectReview(review.id); else { SEL=review.id; renderReviews?.(); } }
        else toast('Bu canlı görev ERP kuyruğunda kayıtlıdır. Demo adımları canlı görevi değiştiremez.', 'info');
        return;
      }
      return original(id, ...args);
    };
  }
  if (typeof window.openCaseDetail !== 'function' && typeof window.openCase === 'function') window.openCaseDetail = window.openCase;
  const originalNewCase = window.saveCase;
  window.saveCase = () => {
    if (document.getElementById('lcBranch')?.value === '0') {
      toast('Bursa hukuki dosyası için canlı yorumu Hukuk birimine sevk edin.', 'info');
      return;
    }
    return originalNewCase();
  };
  const originalTarget=window.setTarget;
  window.setTarget=(id,val)=>id===BRANCHES[0]?.id?toast('Canlı şube hedefi sunucu ayarlarında korunuyor.','info'):originalTarget(id,val);
  const originalHold=window.toggleHold,originalAdvance=window.advanceCase;
  window.toggleHold=()=>LEGAL_CASES.find(c=>c.id===CURRENT_CASE)?.erpItemId?toast('Canlı hukuki kayıt üzerindeki hold demo formundan değiştirilemez.','warn'):originalHold();
  window.advanceCase=()=>LEGAL_CASES.find(c=>c.id===CURRENT_CASE)?.erpItemId?toast('Canlı kayıt demo adımlarıyla ilerletilemez.','warn'):originalAdvance();
  window.confirmGolive=()=>{closeModal('goliveModal');toast('Bu ekran yayın komutu çalıştırmaz. Dağıtım GitHub Actions üzerinden yapılır.','info');};
  if (typeof CHECKLIST !== 'undefined') CHECKLIST.forEach(c=>c.status='warn');
  const originalSaveAI=window.saveAI;
  window.saveAI=()=>{originalSaveAI();toast('Bu ayarlar yalnız demo için kaydedildi; canlı OpenAI yapılandırması sunucuda korunuyor.','info');};
  const originalSystem = window.renderSystem;
  window.renderSystem = (...args) => {
    const result=originalSystem(...args), workflow=getAI()?.getWorkflowState?.();
    document.getElementById('healthMetrics').innerHTML = `<div class="metric"><div class="ml">ERP kayıt bağlantısı</div><div class="mv">${workflow?.loaded && !workflow.error ? 'Hazır' : 'Doğrulanmadı'}</div><div class="md">${escape(workflow?.error || 'Yetkili ERP oturumu üzerinden')}</div></div>`;
    document.getElementById('svcGrid').innerHTML = '<div class="card">Google bağlantısı kontrol ediliyor…</div>';
    document.getElementById('quotaList').textContent = 'Kota, maliyet, SMTP, Slack ve WhatsApp sağlık ölçümleri bu ERP servisinden sağlanmıyor.';
    if(getAI()?.googleBusinessStatus) Promise.resolve(getAI().googleBusinessStatus()).then(status=>{
      document.getElementById('svcGrid').textContent = status?.connected ? 'Google: bağlı · OpenAI: ERP taslak servisinden çağrılır; her taslağın kaynağı kayıtta gösterilir.' : 'Google bağlantısı doğrulanamadı. Bağlantılar ekranını kontrol edin.';
    }).catch(()=>{document.getElementById('svcGrid').textContent='Google bağlantı sorgusu başarısız.';});
    return result;
  };
  // Keep the original layout while identifying views whose auxiliary data is synthetic.
  const originalView = window.switchView;
  window.switchView = (view, ...args) => {
    const result = originalView(view, ...args);
    let note = document.getElementById('erpDataScope');
    if (!note) { note = document.createElement('div'); note.id = 'erpDataScope'; note.className = 'chip warn'; document.getElementById('pageTitle')?.after(note); }
    note.textContent = ['reviews', 'overview','problems','legal','complaint','approval'].includes(view)
      ? (parentApi?'Bursa: canlı ERP verisi':'ERP oturumu yok · Bursa verisi alınmadı')+' · Gebze / İnegöl: demo. Diğer örnek analizler demo kapsamındadır.'
      : 'Bu bölümdeki örnek ayarlar ve raporlar demo kapsamındadır. Canlı kayıtlar ERP kuyruğunda yönetilir.';
    renderSourceObservations(view);
    return result;
  };
  function safeGoogleReplyLink(row) {
    if(!row.reply_access_checked_at || !Number.isFinite(Date.parse(row.reply_access_checked_at)))return null;
    try {
      const url=new URL(row.google_reply_url);
      if(url.origin!=='https://www.google.com' || url.username || url.password || url.hash || !/^\/local\/business\/\d+\/customers\/reviews\/reply$/.test(url.pathname) || url.pathname!==`/local/business/${row.location_id}/customers/reviews/reply` || !url.searchParams.get('p'))return null;
      return url.href;
    }catch(_){return null;}
  }
  function renderSourceObservations(view) {
    let panel = document.getElementById('googleSourceObservations');
    const rows = (getAI()?.getSourceObservations?.() || []).filter(row => row.branch_id === currentBranchId() && !(row.publication_evidence_at && String(row.observed_reply || '').trim()));
    if (!panel) { panel=document.createElement('section'); panel.id='googleSourceObservations'; document.querySelector('main')?.prepend(panel); }
    panel.hidden = !['reviews','overview'].includes(view) || !rows.length;
    panel.replaceChildren();
    if (panel.hidden) return;
    panel.style.cssText='margin:12px 0;padding:16px;border:1px solid var(--border,#a9b9b3);border-radius:14px;background:var(--card);color:inherit;max-width:100%;overflow-wrap:anywhere';
    const replyable=rows.filter(row=>safeGoogleReplyLink(row)).length;
    const title=document.createElement('h3'); title.textContent=replyable ? `Google’dan yanıtlanabilir (${replyable}) · API aktarımı bekleniyor` : `Google’da görüldü · API bekleniyor (${rows.length})`;
    const note=document.createElement('p');
    note.textContent='Bu yorumlar kaynaklarıyla sisteme alındı. Google’ın işletme/API listesinde henüz doğrulanamadıkları için normal yanıt kuyruğuna eklenmedi. API üzerinden otomatik gönderim kapalı. Doğrulanan bağlantı, ilgili yorumun Google yanıt ekranını açar. Açılan ekranda mevcut yanıt varsa değiştirmeyin. Sizden karar beklenmiyor.';
    panel.append(title,note);
    for (const row of rows) {
      const details=document.createElement('details'); details.style.cssText='padding:10px 0;border-top:1px solid var(--border,#a9b9b3)';
      const summary=document.createElement('summary'); summary.style.cursor='pointer';
      summary.textContent=`${row.reviewer_name} · ${row.rating} ★ · ${safeGoogleReplyLink(row)?'Google yanıt ekranı hazır':row.state==='technical_review'?'Teknik incelemede':'Google API bekleniyor'}`;
      const comment=document.createElement('p'); comment.textContent=row.comment || 'Yorum metni paylaşılmamış.';
      const evidence=document.createElement('p');
      evidence.textContent=`Kaynak kontrolü: ${new Date(row.observed_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})} · Google’da görünen tarih: ${row.displayed_age}. Kesin yorum tarihi API’den bekleniyor.`;
      const status=document.createElement('p'); status.textContent=`Sorumlu: ${row.owner_role}. ${row.last_result}`;
      const next=document.createElement('p'); next.textContent=row.next_check_at ? `Sonraki otomatik kontrol: ${new Date(row.next_check_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})}` : 'Sonraki adım: Merkez teknik takip, Google işletme/API erişim tutarsızlığını inceleyecek.';
      const reply=document.createElement('p'); reply.textContent=row.observed_reply ? `Kaynakta mevcut yanıt: ${row.observed_reply}` : 'Son kaynak kontrolünde işletme yanıtı görülmedi. Gönderim yapılmadı.';
      const link=document.createElement('a'); link.textContent='Google kaynak kaydını aç ↗'; link.target='_blank'; link.rel='noopener noreferrer';
      try { const url=new URL(row.source_url); if(url.protocol==='https:' && ['www.google.com','maps.google.com'].includes(url.hostname)) link.href=url.href; } catch (_) {}
      details.append(summary,comment,evidence,reply,status,next,link);
      const replyUrl=safeGoogleReplyLink(row);
      if(replyUrl){
        const access=document.createElement('p'); access.textContent=`Google yanıt ekranı ${new Date(row.reply_access_checked_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})} tarihinde doğru yorum ve boş yanıt alanıyla doğrulandı. Formun açılması yayınlandığı anlamına gelmez.`;
        const action=document.createElement('a');action.className='btn';action.textContent='Google’da yanıt ekranını aç ↗';action.href=replyUrl;action.target='_blank';action.rel='noopener noreferrer';
        details.append(access,action);
      }
      panel.append(details);
    }
  }
  const controls=document.createElement('div');controls.className='pacts';
  controls.innerHTML='<label class="scope-label">Veri kapsamı <select id="erpScopeLevel" aria-label="Veri kapsamı"><option value="hq">Genel merkez</option><option value="region">Bölge</option><option value="city">İl</option><option value="branch">Şube</option></select></label><select id="erpScopeValue" aria-label="Kapsam seçimi"><option value="all">Tüm canlı şubeler</option><option value="Bursa Nilüfer">Bursa · Nilüfer · Canlı</option><option value="Kocaeli Gebze">Gebze · Demo</option><option value="Bursa İnegöl">İnegöl · Demo</option></select><span class="chip ok">1 Canlı · 2 Demo</span><button class="btn sm" id="erpGoogleSync">Bursa’yı yenile</button><button class="btn sm" id="erpGoogleQueue">Canlı yorumlar</button><button class="btn sm" id="erpGoogleConnect">Bağlantı durumu</button>';
  document.querySelector('main')?.prepend?.(controls);
  document.getElementById('erpGoogleSync').onclick=async()=>{
    if(!parentApi)return missing();
    if(isEditing())return toast('Önce açık taslağı kaydedin veya işlemi tamamlayın.','warn');
    const button=document.getElementById('erpGoogleSync');
    button.disabled=true;
    const label=button.textContent; button.textContent='Google’dan okunuyor…';
    let notice=document.getElementById('reviewSyncResult');
    if(!notice){notice=document.createElement('p');notice.id='reviewSyncResult';notice.setAttribute('role','status');document.querySelector('main')?.prepend(notice);}
    notice.textContent='Google yorumları kontrol ediliyor…';
    try {
      const result=await parentApi.syncGoogleReviewsForBranch(currentBranchId(),{quiet:true,forceFull:true});
      if(!result?.syncedBranches) throw Error(parentApi.getRefreshState?.().error||'Google yorumları yenilenemedi. Önceki kayıtlar korunuyor; son liste güncel olmayabilir.');
      hydrateLiveBranch();switchView(STATE.view||'overview');
      notice.textContent=`Google okuması tamamlandı · ${new Date().toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'})} · ${result.receivedReviews} kayıt okundu. Liste seçili tarih filtresine göre gösterilir.`;
    }catch(e){notice.textContent=e.message;toast(e.message,'warn');}
    finally{button.disabled=false;button.textContent=label;}
  };
  document.getElementById('erpGoogleQueue').onclick=()=>switchView('reviews');
  document.getElementById('erpGoogleConnect').onclick=()=>switchView('system');
  const scopeLevel=document.getElementById('erpScopeLevel'),scopeValue=document.getElementById('erpScopeValue');
  const applyScopeFilter=()=>{
    const level=scopeLevel.value,value=scopeValue.value;
    FILTER_REGION=''; FILTER_CITY='';
    if(level==='city'&&value==='Bursa') FILTER_CITY='Bursa';
    if(level==='branch'&&value!=='all'){ branchFilter.value=value; window.OTOTRReviewLiveViews?.setScope?.(value); }
    if(level==='hq'||level==='region'||(level==='branch'&&value==='all')) branchFilter.value='live';
    SELECTED.clear(); renderNav(); switchView(STATE.view||'overview');
  };
  scopeLevel.onchange=()=>{ if(scopeLevel.value==='hq'||scopeLevel.value==='region') scopeValue.innerHTML='<option value="all">Tüm canlı şubeler</option>'; else if(scopeLevel.value==='city'){ const cities=[...new Set((window.OTOTRReviewLiveViews?.getBranchRegistry?.()||[]).map(item=>item.city).filter(Boolean))]; scopeValue.innerHTML=cities.map(city=>`<option value="${escape(city)}">${escape(city)}</option>`).join('')||'<option value="Bursa">Bursa</option>'; } else { scopeValue.innerHTML='<option value="all">Tüm canlı şubeler</option>'; refreshBranchControls(); } applyScopeFilter(); };
  scopeValue.onchange=applyScopeFilter;
  document.getElementById('emailModal')?.addEventListener?.('click',event=>{if(event.target.id==='emailModal'){pendingApproval=null;lockEditing();}});
  window.addEventListener('beforeunload',()=>getAI()?.setManagementEditing?.(false));
  window.addEventListener('message', event => {
    if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== 'ototr-google-refresh') return;
    if(isEditing())return;
    hydrateLiveBranch();
    if (typeof switchView === 'function') switchView(STATE?.view || 'overview');
  });
  if (typeof switchView === 'function') switchView(STATE?.view || 'overview');
  // Workflow refresh uses the existing authenticated ERP gateway. No API secrets live here.
  if (getAI()?.refreshWorkflow) Promise.resolve(getAI().refreshWorkflow()).then(() => {
    hydrateLiveBranch(); switchView(STATE.view || 'overview');
  }).catch(() => toast('ERP kuyruğu alınamadı. Bağlantılar ekranını kontrol edin.', 'warn'));
})();
