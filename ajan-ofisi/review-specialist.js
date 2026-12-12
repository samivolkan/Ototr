'use strict';
const $=s=>document.querySelector(s),escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const endpoint='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth';
let live=null,profile=null,busy=false,dirty=false;
const fields={mission:'Görev tanımı',scope:'Sorumluluk ve kapsam',tone:'Yanıt üslubu',escalation:'Yönlendirme ve istisnalar',acceptance:'Tamamlanma koşulları'};
async function api(action,extra={}){const session=await window.OTOTRGetERPAuthSession?.();if(!session?.access_token)throw Error('ERP oturumu gerekli. Canlı bağlantı doğrulanamadı.');const r=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({action,branch_id:'branch-google-nilufer',...extra}),signal:AbortSignal.timeout(20000)});const result=await r.json();if(!r.ok)throw Error(result.error||'Servis yanıt vermedi.');return result;}
const queueLabels = {
  preparing:'Hazırlanıyor', waiting:'2 saat bekliyor', human:'Koordinatör kararı',
  due:'Gönderim sırası', unknown:'Otomatik yayın doğrulaması', management:'Üst yönetim kararı',
  published:'Yayımlandı'
};
const actionStatuses = new Set(['human','management']);
const queueDate = new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'});
const queuePageSize=20;
let queueFilter='action', queueLimit=queuePageSize;

const officeBranch='branch-google-nilufer';
const delayMs=120*60*1000;

function queueCategory(item,now,entry) {
  const snapshot=item.review_snapshot||{};
  if (!['published','reply_preserved','cancelled','superseded','done','archived'].includes(item.status)) {
    if (entry?.state==='management') return 'management';
    if (entry?.state==='coordinator' || snapshot.reply_conflict || snapshot.rejection ||
        snapshot.legal_hold || snapshot.google_reply_state==='REJECTED') return 'human';
    if (entry?.state==='automatic') return ['auth_recheck','draft_retry'].includes(entry.reason)?'preparing':'unknown';
  }
  switch(item.status) {
    case 'preparing': return 'preparing';
    case 'published': return 'published';
    case 'draft_failed':
    case 'publish_failed': return 'human';
    case 'publishing':
    case 'publish_unknown': return 'unknown';
    case 'approval_pending': {
      const due=Date.parse(item.auto_send_after);
      const ready=Date.parse(item.draft_ready_at);
      const analysis=snapshot.ai_analysis;
      const eligible=item.draft_source==='openai' && [4,5].includes(Number(snapshot.rating)) &&
        analysis?.requires_human_review===false && Boolean(analysis?.generation_id) &&
        !snapshot.legal_hold && !snapshot.rejection && !snapshot.reply_conflict && !snapshot.manual_replacement &&
        Number.isFinite(ready) && due-ready>=delayMs;
      return eligible ? (due<=now?'due':'waiting') : 'human';
    }
    default: return null;
  }
}

async function loadQueue(operations, approvalOwnerLabel, reviewActions) {
  const now=Date.now();
  const summary=Object.fromEntries(Object.keys(queueLabels).map(key=>[key,0]));
  summary.next_due=null;
  const queue=[];
  const seen=new Set();
  const cases=new Map((operations?.cases||[]).map(entry=>[entry.work_item_id,entry]));
  const approvals=new Map((operations?.queue_entries||[]).map(entry=>[entry.work_item_id,entry]));
  let offset=0;
  do {
    const page=await api('workflow_list',{offset});
    if(!Array.isArray(page.items))throw Error('İşlem kuyruğu okunamadı.');
    for(const item of page.items) {
      if(item.kind!=='reply'||item.branch_id!==officeBranch||!item.review_id||seen.has(item.id))continue;
      seen.add(item.id);
      const entry=cases.get(item.id);
      const approval=approvals.get(item.id);
      const category=queueCategory(item,now,entry||approval);
      if(!category)continue;
      summary[category]++;
      const due=category==='waiting'||category==='due'?item.auto_send_after:null;
      if(due && (!summary.next_due||Date.parse(due)<Date.parse(summary.next_due)))summary.next_due=due;
      const snapshot=item.review_snapshot||{};
      queue.push({
        id:item.id,version:item.version,entry,
        currentReply:snapshot.reply_conflict===true?snapshot.current_reply:null,
        owner:category==='human' ? approvalOwnerLabel?.(item,approval)||'Koordinatör kuyruğu' :
          category==='management' ? approvalOwnerLabel?.(item,approval)||'Üst yönetim' : category==='published' ? 'Tamamlandı' :
          category==='preparing' ? 'Yorum ve Yanıt Uzmanı' : 'Yorum otomasyonu',
        canVerify:reviewActions?.(item).verify===true,
        canEscalate:operations?.can_coordinate===true && entry?.state==='coordinator',
        canPreserve:entry?.reason==='conflict' && Boolean(snapshot.current_reply?.trim()) &&
          (entry.state==='coordinator' && operations?.can_coordinate===true ||
           entry.state==='management' && operations?.is_management===true),
        canReturn:entry?.state==='management' && operations?.is_management===true,
        review_id:item.review_id,category,status:item.status,rating:Number(snapshot.rating)||null,
        updated_at:item.updated_at,due_at:due,
        google_state:snapshot.google_reply_state,google_accepted:snapshot.google_reply_accepted===true,
        reply_conflict:snapshot.reply_conflict===true,legal_hold:snapshot.legal_hold===true
      });
    }
    const next=page.next_offset;
    if(next!=null&&(!Number.isSafeInteger(next)||next<=offset||next>10000))throw Error('İşlem kuyruğu sayfalaması doğrulanamadı.');
    offset=next;
  } while(offset!=null);
  queue.sort((a,b)=>Date.parse(b.updated_at)-Date.parse(a.updated_at));
  return {summary,queue};
}
function queueStep(row) {
  if (row.category==='management') return ['Üst yönetim kararı bekleniyor','Vakanın gerekçesini ve yorum kaydını inceleyin.','Kaydı incele'];
  if (row.legal_hold) return ['Hukuki bekletme','Hukuk incelemesinin sonucunu takip edin.','Kaydı incele'];
  if (row.reply_conflict) return ['Mevcut yanıt değişti','Google’daki yanıtı taslakla karşılaştırın. Uygunsa mevcut yanıtı koruyun.','Yanıtları karşılaştır'];
  if (row.google_state==='REJECTED') return ['Google reddetti','Ret nedenini inceleyin ve taslağı değerlendirin.','Taslağı incele'];
  if (row.category==='unknown') return ['Yayın sonucu bekleniyor','Sistem Google’daki yanıtı kontrol eder. Sonucu şimdi de doğrulayabilirsiniz.','Kaydı aç'];
  if (row.entry?.reason==='moderation') return ['Google moderasyonu incelenmeli','Google İşletme Profili’nde moderasyon durumunu kontrol edin.','Kaydı incele'];
  if (row.entry?.reason==='revision') return ['Taslak iade edildi','İade gerekçesini inceleyin ve yeni taslağı değerlendirin.','Kaydı incele'];
  if (row.canVerify) return ['Yayın sonucu incelenmeli','Yeniden gönderimden önce Google’daki yayın sonucunu doğrulayın.','Kaydı incele'];
  if (row.status==='draft_failed'||row.status==='publish_failed') return ['İşlem hatası','Hata kaydını inceleyin ve sonraki adımı belirleyin.','Hatayı incele'];
  if (row.category==='human') return ['İnsan onayı bekleniyor','Taslağı inceleyin. Uygunsa onaylayın veya düzeltme isteyin.','Taslağı incele'];
  const next={preparing:'Taslak hazırlanıyor.',waiting:'İnceleme süresinin dolması bekleniyor.',due:'Sistem yayın koşullarını kontrol edecek.',published:'Yayın Google’da doğrulandı.'};
  return [queueLabels[row.category],next[row.category],row.category==='published'?'Yanıtı gör':'Kaydı aç'];
}

function formatQueueDate(value) {
  const time=Date.parse(value);
  return Number.isFinite(time)?queueDate.format(time):'—';
}

function reviewQueueRow(row) {
  const li=document.createElement('li');
  const link=document.createElement('a');
  const params=new URLSearchParams({page:'google-reviews',review:row.review_id});
  link.href='../?'+params+'#google-reviews';
  const subject=document.createElement('span');
  const title=document.createElement('strong');
  title.textContent='Bursa Nilüfer · '+(row.rating?row.rating+' ★':'Puan yok');
  const detail=document.createElement('small');
  detail.textContent=formatQueueDate(row.due_at||row.updated_at)+(row.due_at?' · En erken gönderim':' · Son işlem')+' · #'+row.review_id.slice(-6);
  subject.append(title,detail);
  const [state,instruction,action]=queueStep(row);
  const status=document.createElement('span');
  status.className='queue-state';
  status.dataset.state=row.category;
  status.textContent=state;
  link.textContent=action+' →';
  const owner=document.createElement('small');
  owner.textContent='Sorumlu · '+row.owner;
  subject.append(owner);
  const next=document.createElement('p');
  next.textContent=instruction;
  const actions=document.createElement('div');
  actions.className='queue-actions';
  actions.append(link);
  for (const [enabled,kind,label] of [
    [row.canVerify,'verify','Yayın sonucunu doğrula'],
    [row.canPreserve,'preserve','Mevcut yanıtı koru ve kapat'],
    [row.canEscalate,'escalate','Üst yönetime gönder'],
    [row.canReturn,'return','Koordinatöre iade et']
  ]) {
    if (!enabled) continue;
    const button=document.createElement('button');
    button.type='button';
    button.textContent=label;
    button.addEventListener('click',()=>openQueueAction(row,kind,label));
    actions.append(button);
  }
  li.className='queue-card';
  li.replaceChildren(subject,status,next,actions);
  return li;
}

const metricButtons=Object.entries(queueLabels).map(([key,label])=>{
  const button=document.createElement('button');
  button.type='button';
  button.className='metric';
  const value=document.createElement('b');
  const text=document.createElement('span');
  text.textContent=label;
  button.append(value,text);
  button.addEventListener('click',()=>setQueueFilter(key));
  $('#metrics').append(button);
  return {key,button,value};
});

function setQueueFilter(filter) {
  queueFilter=filter;
  queueLimit=queuePageSize;
  renderQueue();
}
$('#queueAction').addEventListener('click',()=>setQueueFilter('action'));
$('#queueMore').addEventListener('click',()=>{
  queueLimit+=queuePageSize;
  renderQueue();
  $('#queueList').children[queueLimit-queuePageSize]?.querySelector('a')?.focus();
});

function renderQueue() {
  const entries=live?.queue;
  for (const {key,button,value} of metricButtons) {
    button.disabled=!entries;
    button.setAttribute('aria-pressed',String(queueFilter===key));
    value.textContent=entries?String(live.summary[key]):'—';
  }
  const actionButton=$('#queueAction');
  actionButton.disabled=!entries;
  actionButton.setAttribute('aria-pressed',String(queueFilter==='action'));
  const rows=(entries||[]).filter(row=>queueFilter==='action'?actionStatuses.has(row.category):row.category===queueFilter);
  const title=queueFilter==='action'?'Karar bekleyenler':queueLabels[queueFilter];
  $('#queueStatus').textContent=!entries?'Kuyruk verisi alınamadı. Canlı bağlantıyı kontrol edin.':
    rows.length ? title+' · '+rows.length+' kayıt' : title+' · Kayıt yok.';
  $('#queueList').replaceChildren(...rows.slice(0,queueLimit).map(reviewQueueRow));
  $('#queueMore').hidden=rows.length<=queueLimit;
}

function metrics(s) {
  renderQueue();
  $('#flowPreparing').textContent=s?s.preparing+' taslak hazırlanıyor':'Bağlantı bekleniyor';
  $('#flowWaiting').textContent=s?s.waiting+' süre · '+s.human+' insan incelemesi':'Durum bilinmiyor';
  $('#flowPublished').textContent=s?s.published+' doğrulandı · '+s.unknown+' sonucu bekleniyor':'Durum bilinmiyor';
  $('#nodePreparing').classList.toggle('active',!!s?.preparing);
  $('#nodeWaiting').classList.toggle('pending',!!(s?.waiting||s?.human));
  $('#nodePublished').classList.toggle('active',!!s?.unknown);
  $('#nextDue').textContent=s?.next_due?'En erken uygunluk: '+formatQueueDate(s.next_due)+'. Uygun taslak sonraki sunucu kontrolünde işlenir.':
    s?'Süreli gönderim bekleyen uygun taslak yok.':'Gönderim zamanı bağlantı sonrası doğrulanır.';
}
const operationsModule=()=>import('./review-operations.mjs');
async function loadLiveQueue() {
  const [{reviewOperations},{approvalOwnerLabel},{reviewActions}]=await Promise.all([
    operationsModule(),import('./review-queue-model.mjs?v=review-approver-1'),import('./office-review-model.mjs')
  ]);
  const operations=await reviewOperations().catch(()=>null);
  return loadQueue(operations,approvalOwnerLabel,reviewActions);
}

let selectedAction=null,queueActionBusy=false;
function openQueueAction(row,kind,label) {
  if (busy||queueActionBusy) return;
  selectedAction={row,kind};
  $('#queueDialogTitle').textContent=label;
  $('#queueDialogSubject').textContent='Bursa Nilüfer · #'+row.review_id.slice(-6);
  $('#queueCurrentReply').hidden=kind!=='preserve';
  $('#queueCurrentReply').querySelector('blockquote').textContent=kind==='preserve'?row.currentReply:'';
  const needsNote=kind==='escalate'||kind==='return';
  $('#queueNoteLabel').hidden=!needsNote;
  const note=$('#queueNote');
  note.required=needsNote;
  note.value='';
  $('#queueDialogResult').textContent='';
  $('#queueSubmit').textContent=label;
  $('#queueSubmit').disabled=false;
  $('#queueDialog').showModal();
}

$('#queueCancel').addEventListener('click',()=>$('#queueDialog').close());
$('#queueDialog').addEventListener('cancel',event=>{if(queueActionBusy)event.preventDefault();});
$('#queueDecisionForm').addEventListener('submit',async event=>{
  event.preventDefault();
  if (queueActionBusy||busy||!selectedAction) return;
  const {row,kind}=selectedAction;
  const note=$('#queueNote').value.trim();
  if ((kind==='escalate'||kind==='return') && note.length<12) {
    $('#queueDialogResult').textContent='Gerekçe en az 12 karakter olmalı.';
    return;
  }
  queueActionBusy=true;
  $('#queueCancel').disabled=true;
  $('#queueSubmit').disabled=true;
  $('#queueDialogResult').textContent='İşlem sürüyor…';
  let message;
  try {
    if (kind==='verify') {
      const result=await api('verify_reply',{item_id:row.id,expected_version:row.version});
      if(result.item?.id!==row.id)throw Error('İşlem sonucu doğrulanamadı.');
      message=result.item.status==='published'?'Google yayını doğrulandı.':
        result.item.review_snapshot?.reply_conflict?'Google’daki yanıt farklı. Kayıt incelemeye alındı.':
        'Yayın henüz doğrulanamadı. Güncel durumu karttan takip edin.';
    } else {
      const {reviewOperations}=await operationsModule();
      const result=await reviewOperations(kind,row.entry,note);
      const expected={preserve:'resolved',escalate:'management',return:'coordinator'};
      if(result.state!==expected[kind])throw Error('İşlem sonucu doğrulanamadı.');
      message={preserve:'Mevcut Google yanıtı korunarak kayıt kapatıldı.',
        escalate:'Kayıt üst yönetimin karar kuyruğuna gönderildi.',
        return:'Kayıt koordinatöre iade edildi.'}[kind];
    }
    $('#queueDialog').close();
    $('#queueResult').textContent=message;
    window.dispatchEvent(new Event('office-review-changed'));
  } catch (error) {
    $('#queueDialogResult').textContent=error.message+' Kayıt değiştiyse pencereyi kapatıp listeyi yenileyin.';
  } finally {
    queueActionBusy=false;
    $('#queueCancel').disabled=false;
    $('#queueSubmit').disabled=false;
  }
  if(message)await refresh();
});

async function refresh(){if(busy||document.hidden||queueActionBusy)return;busy=true;$('#refresh').disabled=true;try{const [office,status,data]=await Promise.all([api('office_review_status'),api('automation_status'),loadLiveQueue()]);live=data;profile=office.profile;metrics(data.summary);const a=status.automation;const last=Date.parse(a?.last_google_success_at),healthy=a?.enabled&&a?.status!=='failed'&&Date.now()-last<15*60000;$('#connectionTitle').textContent=healthy?'Canlı · Google bağlantısı doğrulandı':a?.enabled?'Otomasyon açık · son çalışma kontrol edilmeli':'Otomasyon kapalı';$('#connectionText').textContent=`Son Google kontrolü: ${Number.isFinite(last)?new Date(last).toLocaleString('tr-TR'):'doğrulanmadı'} · Kontrol aralığı ${a?.interval_minutes??'—'} dakika · Sayfa verisi ${new Date().toLocaleTimeString('tr-TR')}`;$('#agentState').textContent=data.summary.preparing?'Taslak hazırlanıyor':data.summary.waiting?'Taslaklar iki saatlik sürede':data.summary.human?'İnsan incelemesi bekleniyor':data.summary.management||data.summary.unknown?'İncelenecek kayıt var':data.summary.due?'Gönderim sırası bekleniyor':'Yeni iş bekliyor';}catch(e){live=null;metrics(null);$('#connectionTitle').textContent='Canlı bağlantı doğrulanamadı';$('#connectionText').textContent=e.message;$('#agentState').textContent='Bağlantı bekleniyor';}finally{busy=false;$('#refresh').disabled=false;}}
$('#refresh').addEventListener('click',refresh);
$('#profileOpen').addEventListener('click',()=>{const p=profile?.profile||{mission:'Yorumları ve yanıt taslağı sürecini yönetmek.',scope:'Nilüfer şubesi · tek uzman · iki saatlik bekleme.',tone:'Doğal, nazik Türkçe; kişisel bilgi tekrarlama.',escalation:'Riskli yorumları insan incelemesine yönlendir.',acceptance:'Google sonucu doğrulanmadan yayımlandı deme.'};$('#profileFields').innerHTML=Object.entries(fields).map(([key,title])=>`<label>${title}<textarea name="${key}" minlength="5" maxlength="2000" required>${escapeHTML(p[key])}</textarea></label>`).join('');$('#profileApprove').checked=false;$('#profileSave').disabled=!profile;$('#profileMessage').textContent=profile?`Kayıtlı sürüm ${profile.version}. Değişiklikler onayından sonra sunucuda saklanır.`:'Canlı kart okunamadı. Örnek tanım gösteriliyor; kayıt kapalı.';dirty=false;$('#profileDialog').showModal();});
$('#profileClose').addEventListener('click',()=>$('#profileDialog').close());$('#profileForm').addEventListener('input',()=>dirty=true);
$('#profileForm').addEventListener('submit',async e=>{e.preventDefault();if(!profile||!$('#profileApprove').checked)return;$('#profileSave').disabled=true;const values=Object.fromEntries(new FormData(e.target));try{const result=await api('office_review_profile_save',{profile:values,version:profile.version});profile=result.profile;dirty=false;$('#profileMessage').textContent=`Görev kartı sunucuda kaydedildi · sürüm ${profile.version}.`;$('#profileApprove').checked=false;}catch(err){$('#profileMessage').textContent=err.message;}finally{$('#profileSave').disabled=false;}});
metrics(null);let attempts=0;const startup=setInterval(()=>{if(window.OTOTRGetERPAuthSession||++attempts>=20){clearInterval(startup);refresh();}},500);setInterval(()=>{if(!$('#profileDialog').open&&!$('#queueDialog').open)refresh();},30000);
