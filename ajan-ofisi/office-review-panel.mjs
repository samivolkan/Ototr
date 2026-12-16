import {approvalOwnerLabel,openReviewItems,reviewStage} from './review-queue-model.mjs?v=review-approver-1';
import { reviewOperations } from './review-operations.mjs';
import {reviewReasons,reviewActions,savePayload,reviewComment} from './office-review-model.mjs?v=review-operations-1';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const host=document.querySelector('.office-command'),ops=document.querySelector('.office-operation-panel');
const panel=document.createElement('aside');panel.className='office-operation-panel office-review-panel';panel.hidden=true;panel.setAttribute('aria-label','Canlı yorum ve koordinatör onayı');host.append(panel);
let rows=[],selected=null,busy=false,dirty=false,confirmation=null,error='',note='',opened=false,uncertain=new Set(),humanCount=0,checked=null,draftBuffer=null,requestedId=null,verification=null;
let approvalEntries = new Map();
const current=()=>rows.find(r=>r.id===selected);
async function api(action,payload={}){const auth=await window.OTOTRGetERPAuthSession?.();if(!auth?.access_token)throw Error('ERP oturumu doğrulanamadı.');const response=await fetch('https://bsjkohwbtrfwrqcyhsfz.supabase.co/functions/v1/google-business-oauth',{method:'POST',headers:{Authorization:`Bearer ${auth.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({action,branch_id:'branch-google-nilufer',...payload}),signal:AbortSignal.timeout(40000)});const data=await response.json();if(!response.ok)throw Error(data.error||'İşlem tamamlanamadı.');return data;}
const names={approval_pending:'Onay bekliyor',preparing:'Taslak hazırlanıyor',draft_failed:'Taslak oluşturulamadı',publishing:'Yayın sürüyor',publish_unknown:'Yayın sonucu doğrulanmalı',publish_failed:'Yayın kontrol edilmeli',published:'Google yayını doğrulandı',reply_preserved:'Mevcut Google yanıtı korundu'};
const reviewLabel=item=>item.review_snapshot?.rejection?'Düzeltme bekliyor':item.review_snapshot?.legal_hold?'Hukuki bekletme':item.review_snapshot?.reply_conflict?'Google’da mevcut yanıt korunuyor':item.status==='reply_preserved'?names.reply_preserved:item.status==='published'?names.published:reviewStage(item).label;
function render(){const item=current(),s=item?.review_snapshot||{},a=item?reviewActions(item):{};
 const approver = approvalOwnerLabel(item, approvalEntries.get(item?.id));
 panel.innerHTML=`<header class="review-toolbar"><nav aria-label="Yorum araçları"><a href="../?page=google-reviews#google-reviews">Yorum yönetimi ↗</a><a href="review-specialist.html">Uzman ekranını aç →</a><button data-review-refresh ${busy?'disabled':''}>${busy?'İşlem sürüyor…':'Yenile'}</button></nav><button data-review-close aria-label="Yorum panelini kapat">×</button></header><p class="ops-source">CANLI · Nilüfer · ${checked?'ERP listesi '+new Date(checked).toLocaleTimeString('tr-TR',{timeZone:'Europe/Istanbul'}):'Kaynak okunuyor'}</p><p class="review-notice" role="status">${esc(error||note)}</p>${rows.length?`<label class="ops-picker">İşlem bekleyen yorum<select id="officeReviewSelect" ${busy||dirty||confirmation?'disabled':''}>${rows.map(r=>`<option value="${esc(r.id)}" ${r.id===selected?'selected':''}>${esc(r.review_snapshot?.reviewer_name||'Google kullanıcısı')}</option>`).join('')}</select></label>`:!busy?`<p>${error?'Bekleyen kayıtlar doğrulanamadı.':'Bu kaynakta bekleyen yanıt kaydı bulunamadı.'}</p>`:''}${item?`<article class="office-review-detail"><h3>${esc(s.reviewer_name||'Google kullanıcısı')} · ${esc(s.rating??'—')}/5</h3><div class="review-next"><strong>${esc(reviewLabel(item))}</strong>${approver ? `<p><b>Onay sahibi</b> · ${esc(approver)}</p>` : ''}<p>${esc(s.reply_conflict?'Google’daki yanıtı inceleyin. Mevcut yanıt korunuyor.':a.verify?'Yayın sonucunu Google’da kontrol edin.':dirty?'Onaydan önce taslağı kaydedin.':a.publish?'Taslağı inceleyin ve uygunsa onaylayın.':a.editable?'Taslağı düzenleyip kaydedin.':'Bir sonraki işlem kayıt durumuna bağlı.')}</p></div>${item.status==='draft_failed'?'<p>Yanıtı yazıp taslak olarak kaydedebilirsiniz.</p>':''}<blockquote>${esc(reviewComment(s.comment))}</blockquote><details><summary>İşlem ayrıntısı</summary><ul>${(item.status==='approval_pending'&&reviewStage(item).group==='monitoring'?[reviewStage(item).waiting]:reviewReasons(item)).map(x=>`<li>${esc(x)}</li>`).join('')}</ul></details>${s.current_reply?`<section class="review-comparison"><h4>Google’daki mevcut yanıt</h4><blockquote>${esc(s.current_reply)}</blockquote><small>Son Google okuması ${esc(s.verification_at?new Date(s.verification_at).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'}):'kayıt yok')}</small></section>`:item.expected_reply?`<details><summary>Google’daki önceki yanıt</summary><p>${esc(item.expected_reply)}</p></details>`:''}<label for="officeReviewDraft">Hazırlanan cevap</label>${a.editable&&!uncertain.has(item.id)?`<textarea id="officeReviewDraft" rows="4" maxlength="4000" ${busy?'readonly':''}>${esc(draftBuffer??item.reply_text??'')}</textarea>`:`<p class="review-draft-preview" id="officeReviewDraft">${esc(item.reply_text||'Kayıtlı taslak yok.')}</p>`}<p class="review-save-state">${s.reply_conflict?'Google’daki yanıt korundu · Koordinatör kararı gerekli':a.verify&&!a.editable?'Taslak, yayın doğrulaması sırasında kilitli':'Kayıtlı sürüm '+esc(item.version)}</p><div class="review-actions"><button data-review-save ${!a.editable||busy||uncertain.has(item.id)?'disabled':''}>Taslağı kaydet</button><button data-review-approve ${!a.publish||busy||dirty||uncertain.has(item.id)?'disabled':''}>Onayı incele</button>${a.verify||uncertain.has(item.id)?`<button data-review-verify ${busy?'disabled':''}>Yayın sonucunu doğrula</button>`:''}</div><p class="review-verification" role="status" tabindex="-1">${verification?.id===item.id?esc(verification.message):''}</p>
    ${s.reply_conflict?`<p><a href="reporter.html#review-operations">Koordinatör kararına git ↗</a></p>`:''}${!confirmation?renderCoordinatorActions(item,a):''}${confirmation&&!s.reply_conflict?`<section class="review-confirm"><h3>Google’da yayımlama onayı</h3><p>Bu yanıt ilgili Google yorumunda herkese açık yayımlanır. Google’da mevcut yanıt bulunursa korunur.</p><blockquote>${esc(confirmation.text)}</blockquote><button data-review-publish ${busy?'disabled':''}>Onayla ve Google’da yayımla</button><button data-review-cancel ${busy?'disabled':''}>Vazgeç</button></section>`:''}</article>`:''}<footer><a href="review-team.html">Şube hedefleri ve yorum ekibi ↗</a></footer>`;
}

function renderCoordinatorActions(item, actions) {
 if (!actions.editable || uncertain.has(item.id)) return '';
 return `<details><summary>Koordinatör değerlendirmesi</summary>
   <form data-review-routing>
     <label>Sonraki adım<select name="destination" required>
       <option value="">Seçin</option>
       ${['approval_pending','publish_failed'].includes(item.status)?'<option value="revision">Düzeltme iste</option>':''}
       <option value="legal">Hukuk dosyası aç ve yayını beklet</option>
       <option value="complaint">Müşteri şikâyeti aç</option>
       <option value="branch">Şube görevi aç</option>
     </select></label>
     <label><input type="checkbox" name="technical"> Nilüfer şubesine teknik inceleme görevi de aç (müşteri şikâyeti için)</label>
     <label for="officeReviewRouteNote">Bulgular ve istenen işlem</label>
     <textarea id="officeReviewRouteNote" name="reason" rows="3" maxlength="1000" required></textarea>
     <button type="submit" ${busy?'disabled':''}>İşlemi kaydet</button>
   </form>
   <p>Üst yönetim kararı gerekiyorsa bulguları ve karar sorusunu Raportör üzerinden Karar Masası’na taşıyın.</p>
   <a href="reporter.html">Raportör’ü aç</a>
 </details>`;
}
panel.addEventListener('submit',async event=>{
 const form=event.target;
 if (!form.matches('[data-review-routing]')) return;
 event.preventDefault();
 const item=current();
 if (!item || busy || confirmation || uncertain.has(item.id) || !reviewActions(item).editable) return;
 const fields=new FormData(form), destination=fields.get('destination'), reason=String(fields.get('reason')||'').trim();
 const status=panel.querySelector('.review-notice');
 if (!reason || reason.length>1000 || !['revision','legal','complaint','branch'].includes(destination)) {
   status.textContent='İstenen işlemi ve gerekçesini girin.';
   return;
 }
 if (dirty) {status.textContent='Yönlendirmeden önce açık yanıt taslağını kaydedin.';return;}
 busy=true;
 form.querySelector('button').disabled=true;
 let legalOpened=false, complaintOpened=false, succeeded=false;
 try {
   if (destination==='revision') {
     const result=await api('reject_draft',{item_id:item.id,expected_version:item.version,reason});
     if (result.item?.id!==item.id || !result.item.review_snapshot?.rejection) throw Error('Düzeltme isteği doğrulanamadı.');
     rows=rows.map(row=>row.id===item.id?result.item:row);
     note='Düzeltme isteği kaydedildi. Yeni taslak onaylanana kadar yayın bekler.';
   } else {
     const {branch_id,account_id,location_id,review_id}=item;
     const result=await api('create_task',{branch_id,account_id,location_id,review_id,kind:destination,note:reason});
     let task=result.item;
     if (!task?.id || task.kind!==destination || task.review_id!==review_id || task.branch_id!==branch_id) throw Error('Görev doğrulanamadı.');
     if (task.status!=='open') throw Error('Bu yorumun ilgili görevi kapalı. İş Takibi’nde dosyayı inceleyin.');
     if (destination==='complaint') {
       complaintOpened=true;
       if (!task.note?.trim()) {
         const saved=await api('update_task',{item_id:task.id,expected_version:task.version,status:'open',note:reason});
         if (saved.item?.id!==task.id || saved.item.note!==reason) throw Error('Şikâyet notu doğrulanamadı.');
         task=saved.item;
       }
       if (fields.get('technical')==='on') {
         const branch=await api('create_task',{branch_id,account_id,location_id,review_id,kind:'branch',
           note:'Teknik inceleme · Şikâyet '+task.id+' · '+reason});
         const work=branch.item;
         if (!work?.id || work.kind!=='branch' || work.review_id!==review_id || work.branch_id!==branch_id || work.status!=='open')
           throw Error('Açık şube inceleme görevi doğrulanamadı.');
         if (branch.existing && !work.note?.includes(task.id)) {
           const note='Teknik inceleme · Şikâyet '+task.id+' · '+reason+'\n'+(work.note||'');
           const linked=await api('update_task',{item_id:work.id,expected_version:work.version,status:'open',note:note.slice(0,2000)});
           if (linked.item?.id!==work.id || !linked.item.note?.includes(task.id))
             throw Error('Mevcut şube görevinin şikâyet bağlantısı doğrulanamadı.');
         }
       }
     }
     if (destination==='legal' && !task.review_snapshot?.legal_hold) {
       legalOpened=true;
       const held=await api('management_update',{entity:'task',item_id:task.id,expected_version:task.version,hold:true});
       if (held.item?.id!==task.id || held.item.review_snapshot?.legal_hold!==true) throw Error('Yayın kilidi doğrulanamadı.');
     }
     note=destination==='complaint'?(fields.get('technical')==='on'?'Şikâyet Müşteri Şikâyetleri kuyruğunda, teknik inceleme Nilüfer şube kuyruğunda.':'Şikâyet Müşteri Şikâyetleri kuyruğunda.'):destination==='legal'?'Hukuk dosyası açık. Google yanıtı hukuki bekletmede.':result.existing?'Bu yorumun ilgili birimde açık görevi var.':'Görev oluşturuldu. İş Takibi’nden izlenebilir.';
   }
   error='';
   succeeded=true;
   window.dispatchEvent(new Event('office-review-changed'));
 } catch(e) {
   error=complaintOpened?'Şikâyet açık. Yönlendirmenin kalan adımı doğrulanamadı: '+e.message:legalOpened?'Hukuk dosyası açık ancak yayın kilidi doğrulanamadı. İş Takibi’nde kilidi kontrol edin.':e.message;
   status.textContent=error;
 } finally {
   busy=false;
   form.querySelector('button').disabled=false;
 }
 if (succeeded) await refresh();
});

async function refresh(){if(busy)return;if(dirty||confirmation){note='Düzenlemeyi önce kaydet veya onay önizlemesinden vazgeç; açık taslak yenilenmedi.';panel.querySelector('.review-notice').textContent=note;return;}busy=true;error='';render();try{const source = reviewOperations().catch(() => null);let all=[],offset=0;do{const d=await api('workflow_list',{offset});if(!Array.isArray(d.items))throw Error('Görev listesi doğrulanamadı.');all.push(...d.items);if(all.length>10000||d.next_offset!=null&&(!Number.isSafeInteger(d.next_offset)||d.next_offset<=offset))throw Error('Liste sayfalaması doğrulanamadı.');offset=d.next_offset;}while(offset!=null);rows=openReviewItems(all).sort((a,b)=>Number(b.status==='approval_pending')-Number(a.status==='approval_pending'));const candidate=rows.find(r=>r.id===selected)||rows[0];if(candidate&&['approval_pending','publish_failed','draft_failed'].includes(candidate.status)&&!candidate.review_snapshot?.reply_conflict){try{const reconciled=await api('reconcile_existing_reply',{item_id:candidate.id,expected_version:candidate.version});if(reconciled.item?.id===candidate.id){rows=rows.map(r=>r.id===candidate.id?reconciled.item:r);if(reconciled.reconciled)note='Google’da mevcut yanıt bulundu; mevcut yanıt korunuyor ve yeniden yayın kapalı.';}}catch(reconcileError){note='Google mevcut yanıt kontrolü tamamlanamadı; yayın kapısı kapalı tutuldu.';}}if(requestedId){selected=rows.some(r=>r.id===requestedId)?requestedId:null;if(!selected)note='Seçilen iş artık bekleyen listede değil. Başka bir yorum otomatik seçilmedi.';requestedId=null;}else if(!rows.some(r=>r.id===selected))selected=rows[0]?.id;const operations = await source;approvalEntries = new Map((operations?.queue_entries || []).map(entry => [entry.work_item_id, entry]));checked=Date.now();}catch(e){error=e.message;rows=[];approvalEntries.clear();checked=null;}finally{busy=false;render();}}
function show(){document.dispatchEvent(new CustomEvent('office-panel-open',{detail:'reviews'}));opened=true;panel.hidden=false;host.classList.add('review-panel-open');ops.hidden=true;render();refresh();if(innerWidth<800)panel.scrollIntoView({behavior:'smooth',block:'nearest'});}
function close(){if(document.body.classList.contains('command-office'))document.dispatchEvent(new Event('office-panel-default'));opened=false;panel.hidden=true;host.classList.remove('review-panel-open');ops.hidden=false;}
// Capture before existing office navigation so review and handoff stay in the cockpit.
window.addEventListener('click',e=>{if(e.target.closest('[data-team="REV"]')||e.target.closest('#coordinatorRoom')&&humanCount>0||e.target.closest('.review-transfer-label')){e.preventDefault();e.stopImmediatePropagation();show();}else if(e.target.closest('.operations-zone'))close();},true);
panel.addEventListener('input',e=>{if(e.target.id==='officeReviewDraft'){dirty=true;draftBuffer=e.target.value;confirmation=null;panel.querySelector('[data-review-approve]').disabled=true;panel.querySelector('.review-save-state').textContent='Kaydedilmemiş değişiklik · Onaydan önce kaydet';panel.querySelector('.review-confirm')?.remove();}});
panel.addEventListener('change',e=>{if(e.target.id==='officeReviewSelect'){selected=e.target.value;draftBuffer=null;error='';note='';confirmation=null;render();}});
panel.addEventListener('click',async e=>{
 if(e.target.closest('[data-review-close]')){close();return;}
 if(e.target.closest('[data-review-refresh]')){refresh();return;}
 const item=current();if(!item||busy)return;
 if(e.target.closest('[data-review-cancel]')){confirmation=null;render();return;}
 if(e.target.closest('[data-review-approve]')){if(dirty||!reviewActions(item).publish||uncertain.has(item.id))return;confirmation={id:item.id,version:item.version,text:item.reply_text};render();return;}
 const action=e.target.closest('[data-review-save]')?'save_draft':e.target.closest('[data-review-publish]')?'publish_reply':e.target.closest('[data-review-verify]')?'verify_reply':null;if(!action)return;
 const text=panel.querySelector('#officeReviewDraft')?.value??item.reply_text??'';
 if(action==='save_draft'&&(!reviewActions(item).editable||!text.trim()||text.trim().length>4000)){error='Taslak 1–4000 karakter olmalı ve düzenlenebilir durumda bulunmalı.';panel.querySelector('.review-notice').textContent=error;return;}
 if(action==='publish_reply'&&(dirty||!confirmation||confirmation.id!==item.id||confirmation.version!==item.version||confirmation.text!==item.reply_text||!reviewActions(item).publish||uncertain.has(item.id)))return;
 busy=true;error='';panel.querySelectorAll('button,select,textarea').forEach(n=>n.disabled=true);
 if(action==='verify_reply'){
   verification={id:item.id,message:'Google’da yayın sonucu kontrol ediliyor…'};
   panel.querySelector('.review-verification').textContent=verification.message;
 }
 try{const payload=action==='save_draft'?savePayload(item,text):{item_id:item.id,expected_version:item.version,...(action==='publish_reply'?{approved:true}:{})};const d=await api(action,payload);if(!d.item||d.item.id!==item.id)throw Error('İşlem kaydı doğrulanamadı; listeyi kontrol edin.');rows=rows.map(r=>r.id===item.id?d.item:r);dirty=false;draftBuffer=null;confirmation=null;uncertain.delete(item.id);note=d.item.status==='published'?'Google yayını doğrulandı.':action==='save_draft'?'Taslak kaydedildi. Yeni metin için insan onayı gerekiyor.':'Sonuç: '+reviewLabel(d.item);if(action==='verify_reply')verification={id:item.id,message:d.item.status==='published'?'Google yayını doğrulandı.':d.item.last_error||reviewLabel(d.item)};
 window.dispatchEvent(new Event('office-review-changed'));}
 catch(e){error=e.message;if(action==='verify_reply')verification={id:item.id,message:'Doğrulama tamamlanamadı. '+e.message};if(action==='publish_reply'){uncertain.add(item.id);confirmation=null;error+=' Tekrar göndermeden önce yayın sonucunu doğrula.';}if(action==='save_draft'){panel.querySelectorAll('button,select,textarea').forEach(n=>n.disabled=false);panel.querySelector('.review-notice').textContent=error;panel.querySelector('[data-review-approve]').disabled=true;panel.querySelector('#officeReviewSelect').disabled=dirty;return;}}
 finally{busy=false;}
 render();
 if(action==='verify_reply')panel.querySelector('.review-verification')?.focus();
});
const transfer=document.createElement('button');transfer.className='review-transfer-label';transfer.hidden=true;document.querySelector('#scene').append(transfer);
window.addEventListener('review-office-status',e=>{humanCount=e.detail?.human||0;transfer.hidden=!humanCount;transfer.textContent=`${humanCount} iş → Koordinatör incelemesi`;document.querySelector('#reviewHandoff')?.classList.toggle('neural-transfer',humanCount>0);});
setInterval(()=>{if(opened&&!document.hidden&&!dirty&&!confirmation&&!panel.contains(document.activeElement))refresh();},30000);

document.addEventListener('office-panel-open',e=>{if(e.detail!=='reviews'){opened=false;panel.hidden=true;host.classList.remove('review-panel-open');}});
window.addEventListener('office-open-review',e=>{if(typeof e.detail?.id==='string'&&!dirty&&!confirmation){requestedId=e.detail.id;selected=e.detail.id;}show();});

const directReview=new URLSearchParams(location.search).get('review');
if(/^[0-9a-f-]{36}$/i.test(directReview||'')){
 const openWhenReady=setInterval(()=>{
   if(!window.OTOTRGetERPAuthSession)return;
   clearInterval(openWhenReady);
   requestedId=directReview;
   show();
 },250);
 setTimeout(()=>clearInterval(openWhenReady),10_000);
}
