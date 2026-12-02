'use strict';
const $=s=>document.querySelector(s),escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const endpoint='https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth';
let live=null,profile=null,busy=false,dirty=false;
const fields={mission:'Görev tanımı',scope:'Sorumluluk ve kapsam',tone:'Yanıt üslubu',escalation:'Yönlendirme ve istisnalar',acceptance:'Tamamlanma koşulları'};
async function api(action,extra={}){const session=await window.OTOTRGetERPAuthSession?.();if(!session?.access_token)throw Error('ERP oturumu gerekli. Canlı bağlantı doğrulanamadı.');const r=await fetch(endpoint,{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({action,branch_id:'branch-google-nilufer',...extra}),signal:AbortSignal.timeout(20000)});const result=await r.json();if(!r.ok)throw Error(result.error||'Servis yanıt vermedi.');return result;}
const queueLabels = {
  preparing:'Hazırlanıyor', waiting:'2 saat bekliyor', human:'İnsan onayı',
  due:'Gönderim sırası', unknown:'Yayın doğrulama', failed:'Hata / inceleme',
  published:'Yayımlandı'
};
const actionStatuses = new Set(['human','unknown','failed']);
const queueDate = new Intl.DateTimeFormat('tr-TR',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Istanbul'});
const queuePageSize=20;
let queueFilter='action', queueLimit=queuePageSize;

const officeBranch='branch-google-nilufer';
const delayMs=120*60*1000;

function queueCategory(item,now) {
  const snapshot=item.review_snapshot||{};
  switch(item.status) {
    case 'preparing': return 'preparing';
    case 'published': return 'published';
    case 'draft_failed':
    case 'publish_failed': return 'failed';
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

async function loadQueue() {
  const now=Date.now();
  const summary=Object.fromEntries(Object.keys(queueLabels).map(key=>[key,0]));
  summary.next_due=null;
  const queue=[];
  const seen=new Set();
  let offset=0;
  do {
    const page=await api('workflow_list',{offset});
    if(!Array.isArray(page.items))throw Error('İşlem kuyruğu okunamadı.');
    for(const item of page.items) {
      if(item.kind!=='reply'||item.branch_id!==officeBranch||!item.review_id||seen.has(item.id))continue;
      seen.add(item.id);
      const category=queueCategory(item,now);
      if(!category)continue;
      summary[category]++;
      const due=category==='waiting'||category==='due'?item.auto_send_after:null;
      if(due && (!summary.next_due||Date.parse(due)<Date.parse(summary.next_due)))summary.next_due=due;
      const snapshot=item.review_snapshot||{};
      queue.push({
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
  if (row.legal_hold) return ['Hukuki bekletme','Kaydı incele'];
  if (row.reply_conflict) return ['Mevcut yanıt değişti','Taslağı incele'];
  if (row.google_state==='REJECTED') return ['Google reddetti','Taslağı incele'];
  if (row.category==='unknown') {
    return [row.google_accepted||row.google_state==='PENDING'?'Google kontrolü bekleniyor':'Yayın sonucu bekleniyor','Yayını kontrol et'];
  }
  if (row.category==='failed') return [row.status==='draft_failed'?'Taslak hazırlanamadı':'Yayın başarısız','Hatayı incele'];
  return [queueLabels[row.category],{human:'Taslağı incele',published:'Yanıtı gör'}[row.category]||'Kaydı aç'];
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
  const [state,action]=queueStep(row);
  const status=document.createElement('span');
  status.className='queue-state';
  status.dataset.state=row.category;
  status.textContent=state;
  const next=document.createElement('span');
  next.className='queue-next';
  next.textContent=action+' →';
  link.append(subject,status,next);
  li.append(link);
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
  $('#queueList').children[queueLimit-queuePageSize]?.firstElementChild?.focus();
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
  const title=queueFilter==='action'?'İşlem gerekenler':queueLabels[queueFilter];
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
async function refresh(){if(busy||document.hidden)return;busy=true;$('#refresh').disabled=true;try{const [office,status,data]=await Promise.all([api('office_review_status'),api('automation_status'),loadQueue()]);live=data;profile=office.profile;metrics(data.summary);const a=status.automation;const last=Date.parse(a?.last_google_success_at),healthy=a?.enabled&&a?.status!=='failed'&&Date.now()-last<15*60000;$('#connectionTitle').textContent=healthy?'Canlı · Google bağlantısı doğrulandı':a?.enabled?'Otomasyon açık · son çalışma kontrol edilmeli':'Otomasyon kapalı';$('#connectionText').textContent=`Son Google kontrolü: ${Number.isFinite(last)?new Date(last).toLocaleString('tr-TR'):'doğrulanmadı'} · Kontrol aralığı ${a?.interval_minutes??'—'} dakika · Sayfa verisi ${new Date().toLocaleTimeString('tr-TR')}`;$('#agentState').textContent=data.summary.preparing?'Taslak hazırlanıyor':data.summary.waiting?'Taslaklar iki saatlik sürede':data.summary.human?'İnsan incelemesi bekleniyor':data.summary.failed||data.summary.unknown?'İncelenecek kayıt var':data.summary.due?'Gönderim sırası bekleniyor':'Yeni iş bekliyor';}catch(e){live=null;metrics(null);$('#connectionTitle').textContent='Canlı bağlantı doğrulanamadı';$('#connectionText').textContent=e.message;$('#agentState').textContent='Bağlantı bekleniyor';}finally{busy=false;$('#refresh').disabled=false;}}
$('#refresh').addEventListener('click',refresh);
$('#profileOpen').addEventListener('click',()=>{const p=profile?.profile||{mission:'Yorumları ve yanıt taslağı sürecini yönetmek.',scope:'Nilüfer şubesi · tek uzman · iki saatlik bekleme.',tone:'Doğal, nazik Türkçe; kişisel bilgi tekrarlama.',escalation:'Riskli yorumları insan incelemesine yönlendir.',acceptance:'Google sonucu doğrulanmadan yayımlandı deme.'};$('#profileFields').innerHTML=Object.entries(fields).map(([key,title])=>`<label>${title}<textarea name="${key}" minlength="5" maxlength="2000" required>${escapeHTML(p[key])}</textarea></label>`).join('');$('#profileApprove').checked=false;$('#profileSave').disabled=!profile;$('#profileMessage').textContent=profile?`Kayıtlı sürüm ${profile.version}. Değişiklikler onayından sonra sunucuda saklanır.`:'Canlı kart okunamadı. Örnek tanım gösteriliyor; kayıt kapalı.';dirty=false;$('#profileDialog').showModal();});
$('#profileClose').addEventListener('click',()=>$('#profileDialog').close());$('#profileForm').addEventListener('input',()=>dirty=true);
$('#profileForm').addEventListener('submit',async e=>{e.preventDefault();if(!profile||!$('#profileApprove').checked)return;$('#profileSave').disabled=true;const values=Object.fromEntries(new FormData(e.target));try{const result=await api('office_review_profile_save',{profile:values,version:profile.version});profile=result.profile;dirty=false;$('#profileMessage').textContent=`Görev kartı sunucuda kaydedildi · sürüm ${profile.version}.`;$('#profileApprove').checked=false;}catch(err){$('#profileMessage').textContent=err.message;}finally{$('#profileSave').disabled=false;}});
metrics(null);let attempts=0;const startup=setInterval(()=>{if(window.OTOTRGetERPAuthSession||++attempts>=20){clearInterval(startup);refresh();}},500);setInterval(()=>{if(!$('#profileDialog').open)refresh();},30000);
