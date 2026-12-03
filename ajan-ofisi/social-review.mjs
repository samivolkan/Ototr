import {socialRequest} from './social-review-api.mjs';
import {decide} from './social-review-model.mjs';
const $=s=>document.querySelector(s),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const labels={pending:'Onay bekliyor',approved:'İçerik onaylı · Yayınlanmadı',revision:'Düzeltme istendi'};
let posts=[],history=[],busy=false,connected=false;
const effective=p=>p.state;
const selectedPost=new URLSearchParams(location.search).get('post');
function controls(){document.querySelectorAll('[data-action]').forEach(b=>b.disabled=busy||!connected);$('#export').disabled=busy||!connected;$('#refresh').disabled=busy;}
function accept(result){
 if(JSON.stringify([posts,history])===JSON.stringify([result.posts,result.history])){connected=true;$('#connection').textContent='Sunucuya bağlı · Son eşitleme: '+new Date(result.serverTime).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'});controls();return;}
 const drafts=new Map([...document.querySelectorAll('.post')].map(c=>[c.dataset.id,{note:c.querySelector('textarea').value,checked:c.querySelector('[data-confirm]').checked,version:posts.find(p=>p.id===c.dataset.id)?.version,revision:posts.find(p=>p.id===c.dataset.id)?.decisionRevision}]));
 posts=result.posts;history=result.history;connected=true;render();
 for(const c of document.querySelectorAll('.post')){const draft=drafts.get(c.dataset.id),post=posts.find(p=>p.id===c.dataset.id);if(draft){c.querySelector('textarea').value=draft.note;c.querySelector('[data-confirm]').checked=draft.checked&&draft.version===post.version&&draft.revision===post.decisionRevision;}}
 $('#connection').textContent='Sunucuya bağlı · Son eşitleme: '+new Date(result.serverTime).toLocaleString('tr-TR',{timeZone:'Europe/Istanbul'});controls();
}
async function reload(){if(busy)return;busy=true;controls();try{accept(await socialRequest());}catch(err){connected=false;$('#connection').textContent='Eşitleme başarısız · Görünen eski veriler güncel olmayabilir. Karar kaydı kapalı.';$('#notice').textContent=err.message;}finally{busy=false;controls();}}
function render(){
 $('#counts').textContent=`${posts.filter(p=>effective(p,history)==='approved').length} / ${posts.length} içerik onaylı · 0 yayın`;
 const visible=posts.filter(p=>!selectedPost||p.id===selectedPost).filter(p=>$('#filter').value==='all'||effective(p,history)===$('#filter').value);
 $('#posts').innerHTML=visible.map(p=>{const state=effective(p,history),old=history.filter(e=>e.id===p.id),last=old.at(-1);return `<article class="post" data-id="${p.id}"><small>${esc(p.day)} · ${esc(p.channel)}</small><h2>${p.id} / ${esc(p.title)}</h2><span class="status ${state}">${labels[state]}</span><p class="meta">Hedef: ${esc(p.target)}<br>${esc(p.format)} · Sürüm ${p.version.slice(0,12)}</p>${last&&last.version!==p.version?'<p>İçerik sürümü değişti. Önceki karar bu sürüm için geçersiz; yeniden incele.</p>':''}<div class="assets">${p.assets.map((a,i)=>`<a href="${a}" target="_blank" rel="noopener"><img loading="lazy" src="${a}" alt="${esc(p.title)} — ${i+1}. görsel"></a>`).join('')}</div>${p.video?`<video controls preload="metadata" src="${p.video}"></video><p class="meta">30 saniye · Sessiz grafik kurgu; seslendirme ve müzik eklenmedi.</p>`:''}<h3>Paylaşım metni</h3><pre>${esc(p.text)}</pre>${p.voice?`<details><summary>Seslendirme metni</summary><p>${esc(p.voice)}</p></details>`:''}<p class="meta">Kaynak: ${p.source.startsWith('https://')?`<a target="_blank" rel="noopener" href="${esc(p.source)}">${esc(p.source)}</a>`:esc(p.source)}</p><label for="note-${p.id}">Karar veya düzeltme notu</label><textarea id="note-${p.id}" maxlength="2000" placeholder="Değişmesini istediğin metni veya görseli belirt."></textarea><label class="confirm"><input type="checkbox" data-confirm> Bu sürümün metnini, görsellerini ve hedefini inceledim. Vereceğim onay yalnız içerik içindir; paylaşım başlatmaz.</label><div class="actions"><button data-action="approved">İçeriği onayla</button><button data-action="revision">Düzeltme iste</button><button data-action="pending">Onayı geri al / beklet</button></div><details><summary>Karar geçmişi (${old.length})</summary><ul class="history">${old.map(e=>`<li>${esc(e.at)} · ${esc(labels[e.status]||e.status)} · ${esc(e.note||'Not yok')} · sürüm ${esc(e.version.slice(0,12))}</li>`).join('')}</ul></details></article>`;}).join('')||'<p class="empty">Bu durumda içerik yok.</p>';
}
$('#filter').addEventListener('change',()=>{render();controls();});
$('#refresh').addEventListener('click',()=>{ $('#notice').textContent='';void reload(); });
$('#posts').addEventListener('click',async e=>{
 const button=e.target.closest('[data-action]');if(!button||busy||!connected)return;
 const card=button.closest('[data-id]'),post=posts.find(p=>p.id===card.dataset.id);
 try{
  const confirmed=card.querySelector('[data-confirm]').checked;
  const event=decide(post,button.dataset.action,card.querySelector('textarea').value,confirmed);
  busy=true;controls();
  accept(await socialRequest('decide',{id:post.recordId,version:post.version,expected:post.decisionRevision,status:event.status,note:event.note,confirmed},crypto.randomUUID()));
  const updated=document.querySelector(`[data-id="${post.id}"]`);if(updated){updated.querySelector('textarea').value='';updated.querySelector('[data-confirm]').checked=false;}
  if(window.parent!==window)window.parent.postMessage({type:'social-review-saved'},location.origin);
  $('#notice').textContent=`${post.id}: ${labels[event.status]}. Sunucuda kalıcı kaydedildi. Paylaşım yapılmadı.`;
 }catch(err){$('#notice').textContent=err.message;if(busy){connected=false;$('#connection').textContent='Karar doğrulanamadı. Yenile ile sunucudaki son durumu kontrol edin.';}}
 finally{busy=false;controls();}
});
$('#export').addEventListener('click',()=>{if(!connected||busy)return;const body={agent:'SEO-03',week:'2026-11-30',exportedAt:new Date().toISOString(),publicationAuthorized:false,notice:'ERP hesabına bağlı sunucu içerik kararları; yayın talimatı değildir.',posts:posts.map(p=>({id:p.id,version:p.version,target:p.target,state:effective(p,history)})),history};const url=URL.createObjectURL(new Blob([JSON.stringify(body,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='SEO-03-hafta-01-kararlar.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
render();controls();void reload();
window.addEventListener('focus',()=>void reload());
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void reload();});
setInterval(()=>{if(document.visibilityState==='visible')void reload();},30000);
