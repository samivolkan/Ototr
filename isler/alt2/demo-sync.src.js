// Build: npm exec --yes --package=esbuild@0.28.2 -- esbuild isler/alt2/demo-sync.src.js --bundle --format=esm --tree-shaking=true --outfile=isler/alt2/demo-sync.js
import {validCode,createCode,roomKeys,seal,unseal,rpc,sharedState,localPacket,same,mergeShared} from './demo-sync-core.mjs';
const dataKey='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
const handoffKey='ototr.alt2.feffb11.coordination-handoffs.v1';
const sessionKey='ototr.alt2.feffb11.shared-demo.v1';
const backupKey='ototr.alt2.feffb11.local-demo-backup.v1';
const conflictKey='ototr.alt2.feffb11.sync-conflict.v1';
const pendingKey='ototr.alt2.feffb11.pending-pair';
let busy=false,status='local',message='Bu cihazdaki yerel demo.',lastSync=null,dialog,conflict=null,derivedCode,derivedKeys,unavailableCode;
const app=document.querySelector('#app');
const parse=(key,fallback=null)=>{try{return JSON.parse(localStorage.getItem(key))??fallback;}catch{return fallback;}};
const write=(key,value)=>localStorage.setItem(key,JSON.stringify(value));
const meta=()=>parse(sessionKey);
function current(){const packet=parse(dataKey);return packet?.data?{packet,shared:sharedState(packet,parse(handoffKey,{}))}:null;}
function node(tag,className,text){const e=document.createElement(tag);if(className)e.className=className;if(text!==undefined)e.textContent=text;return e;}
function setStatus(next,detail){status=next;message=detail;renderControls();renderDialogStatus();}
async function keysFor(code){if(derivedCode!==code){derivedKeys=await roomKeys(code);derivedCode=code;}return derivedKeys;}
function editing(){return !!document.querySelector('.modal,.mo-drawer,.drawer')||!!document.activeElement?.matches('input:not([readonly]),textarea,[contenteditable=true],select');}
function rememberLocal(){const state=current();if(state)write(backupKey,{packet:state.packet,handoffs:state.shared.handoffs,at:Date.now()});}
function install(shared){
 const state=current();if(!state)throw Error('Demo henüz hazırlanmadı.');
 const oldData=localStorage.getItem(dataKey),oldHandoff=localStorage.getItem(handoffKey);
 const packet=localPacket(state.packet,shared),newData=JSON.stringify(packet),newHandoff=JSON.stringify(shared.handoffs);
 try{localStorage.setItem(dataKey,newData);localStorage.setItem(handoffKey,newHandoff);}catch(e){if(oldData!==null)localStorage.setItem(dataKey,oldData);if(oldHandoff===null)localStorage.removeItem(handoffKey);else localStorage.setItem(handoffKey,oldHandoff);throw e;}
 window.dispatchEvent(new StorageEvent('storage',{key:dataKey,oldValue:oldData,newValue:newData,storageArea:localStorage,url:location.href}));
}
function saveMeta(code,version,base,expiresAt){write(sessionKey,{code,version,base,expiresAt});lastSync=Date.now();}
async function startRoom(){
 if(meta())throw Error('Yeni bir demo alanı oluşturmadan mevcut bağlantıyı kesin.');
 if(editing()&&!dialog?.open)throw Error('Önce açık görev formunu tamamlayın.');
 const original=current();if(!original)throw Error('Demo hazırlanıyor.');
 const code=createCode(),keys=await keysFor(code);
 const result=await rpc('create',keys,{p_ciphertext:await seal(keys,original.shared)});
 const remote=await unseal(keys,result.ciphertext);
 rememberLocal();saveMeta(code,result.version,remote,result.expires_at);
 setStatus('ready','Ortak demo alanı oluşturuldu. Bağlantıyı diğer cihazda açın.');
 renderDialog();
}
function codeFrom(value){const v=String(value).trim();if(validCode(v))return v;try{const url=new URL(v);const match=url.hash.match(/^#pair=([A-Za-z0-9_-]{43})$/);if(match)return match[1];}catch{}throw Error('Geçerli eşleştirme kodunu veya bağlantısını girin.');}
async function joinRoom(value){
 if(meta())throw Error('Önce mevcut demo bağlantısını kesin.');
 const code=codeFrom(value),keys=await keysFor(code),result=await rpc('read',keys,{p_known_version:-1});
 if(!result.found)throw Error('Demo alanı bulunamadı veya bağlantı süresi doldu.');
 const remote=await unseal(keys,result.ciphertext);rememberLocal();saveMeta(code,result.version,remote,result.expires_at);
 try{install(remote);}catch(e){localStorage.removeItem(sessionKey);throw e;}
 sessionStorage.removeItem(pendingKey);setStatus('ready','Ortak demo alanına bağlandınız.');renderDialog();
}
async function synchronize(){
 const room=meta();if(!room||conflict)return;
 if(!navigator.onLine){setStatus('offline','Çevrimdışı: görevler bu cihazda korunuyor.');return;}
 const state=current();if(!state)return;
 const keys=await keysFor(room.code);
 const result=await rpc('read',keys,{p_known_version:room.version});
 if(!result.found){unavailableCode=room.code;setStatus('error','Ortak demo alanı kapatılmış veya süresi dolmuş. Yerel kayıtlar korunuyor.');return;}
 if(meta()?.code!==room.code)return;
 const latest=current();if(!latest)return;
 const remote=result.ciphertext?await unseal(keys,result.ciphertext):room.base;
 const local=latest.shared;
 const changed=!same(local,room.base),remoteChanged=!same(remote,room.base);
 let next=local;
 if(remoteChanged){
  if(changed&&!same(local,remote)){
   try{next=mergeShared(room.base,local,remote);}catch(e){conflict={remote,version:result.version,expiresAt:result.expires_at};write(conflictKey,{roomCode:room.code,pending:true,local,remote,version:result.version,expiresAt:result.expires_at,at:Date.now()});setStatus('conflict',e.message);renderDialogStatus();return;}
  }else next=remote;
  if(!same(next,local)&&editing()){setStatus('waiting','Yeni görev güncellemesi geldi. Açık formu veya görev detayını kapatınca eşitlenecek.');return;}
 }
 if(!same(next,remote)){
  const ciphertext=await seal(keys,next);
  // Do not overwrite a new edit made while encryption or the network was in progress.
  if(!same(current()?.shared,local))return;
  const saved=window.__alt2Push?await window.__alt2Push.write(keys,result.version,ciphertext,remote,next):await rpc('write',keys,{p_expected_version:result.version,p_ciphertext:ciphertext});
  if(!saved.found)throw Error('Ortak demo alanı artık erişilebilir değil.');
  if(saved.conflict){setStatus('waiting','Başka cihazda güncelleme yapıldı. Yeniden karşılaştırılıyor.');return;}
  if(meta()?.code!==room.code)return;
  if(!same(next,local)&&editing()){setStatus('waiting','Ortak değişiklik kaydedildi. Açık görev tamamlanınca bu cihaz güncellenecek.');return;}
  saveMeta(room.code,saved.version,next,saved.expires_at);
  const now=current()?.shared;
  if(!same(next,local)){
   if(same(now,local))install(next);
   else {try{install(mergeShared(local,now,next));}catch(e){conflict={remote:next,version:saved.version,expiresAt:saved.expires_at};write(conflictKey,{roomCode:room.code,pending:true,local:now,remote:next,version:saved.version,expiresAt:saved.expires_at,at:Date.now()});setStatus('conflict',e.message);return;}}
  }
 }else{
  if(!same(current()?.shared,local))return;
  if(!same(remote,local))install(remote);
  if(result.version!==room.version||!same(remote,room.base))saveMeta(room.code,result.version,remote,result.expires_at);
  else lastSync=Date.now();
 }
 setStatus('ready','Görevler ortak demo alanıyla güncel.');
}
async function tick(){
 if(busy||!meta()||unavailableCode===meta().code)return;busy=true;
 try{if(navigator.locks)await navigator.locks.request('ototr-alt2-demo-sync',{ifAvailable:true},lock=>lock?synchronize():undefined);else await synchronize();}
 catch(e){setStatus('error',e.message||'Eşitleme başarısız; yerel görevler korunuyor.');}finally{busy=false;}
}
function disconnect(restore=false){
 if(restore){const backup=parse(backupKey);if(!backup?.packet)throw Error('Önceki yerel demo bulunamadı.');const before=current();if(before)write(conflictKey,{local:before.shared,at:Date.now()});const old=localStorage.getItem(dataKey),next=JSON.stringify(backup.packet);localStorage.setItem(dataKey,next);write(handoffKey,backup.handoffs||{});window.dispatchEvent(new StorageEvent('storage',{key:dataKey,oldValue:old,newValue:next,storageArea:localStorage,url:location.href}));}
 localStorage.removeItem(sessionKey);conflict=null;derivedCode=null;derivedKeys=null;unavailableCode=null;setStatus('local','Ortak bağlantı kesildi. Bu cihazdaki kayıtlar korunuyor.');renderDialog();
}
function shareLink(code){const url=new URL(location.href),version=url.searchParams.get('v');url.search='?demo=task';if(version)url.searchParams.set('v',version);url.hash='pair='+code;return url.href;}
function renderControls(){
 const candidate=app?.querySelector('.topbar')||app?.querySelector('.mo-workspace > .mo-header');if(!candidate)return;
 let control=candidate.querySelector('.alt2-sync-control');
 if(!control){control=node('button','btn btn-secondary alt2-sync-control');control.type='button';control.addEventListener('click',openDialog);const connection=candidate.querySelector('.op-connection:not(.problem)');if(connection){connection.classList.add('alt2-sync-native');connection.append(control);}else candidate.append(control);}
 const labels={local:'Cihaz bağla',ready:'Ortak demo ✓',offline:'Çevrimdışı',waiting:'Eşitleme bekliyor',error:'Bağlantı sorunu',conflict:'Kayıt çakışması'};
 const label=labels[status]||labels.local;if(control.textContent!==label)control.textContent=label;control.dataset.status=status;control.title=message;control.setAttribute('aria-label','Cihaz senkronizasyonu: '+label);
}
function renderDialogStatus(){if(!dialog?.open)return;const line=dialog.querySelector('.alt2-sync-message');if(line){line.textContent=message+(lastSync?' · Son kontrol '+new Date(lastSync).toLocaleTimeString('tr-TR'):'');line.dataset.status=status;}const resolve=dialog.querySelector('[data-sync-resolve]');if(resolve)resolve.hidden=!conflict;const exportButton=dialog.querySelector('[data-sync-export]');if(exportButton)exportButton.hidden=!conflict;}
function action(label,operation,primary=false){const button=node('button',`btn ${primary?'btn-primary':'btn-secondary'}`,label);button.type='button';button.addEventListener('click',async()=>{button.disabled=true;const until=Date.now()+12000;while(busy&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,100));if(busy){setStatus('waiting','Eşitleme sürüyor. Tekrar deneyin.');button.disabled=false;return;}busy=true;try{await operation();}catch(e){setStatus('error',e.message);}finally{busy=false;button.disabled=false;}});return button;}
function renderDialog(){
 if(!dialog)return;
 const room=meta(),header=node('div','alt2-sync-head');const close=node('button','btn btn-secondary','Kapat');close.type='button';close.addEventListener('click',()=>dialog.close());header.append(node('h2','','Ortak demo ve cihaz eşleştirme'),close);
 const detail=node('p','alt2-sync-note','Bu alan yalnız örnek TASK2 verileri içindir. Bağlantısı olan cihazlar aynı demo alanını kullanır. Gerçek müşteri bilgisi girmeyin.');
 const line=node('p','alt2-sync-message');line.setAttribute('role','status');
 const body=node('div','alt2-sync-body');
 if(room){
  const label=node('label','','Diğer cihazda açılacak eşleştirme bağlantısı');const input=node('input','input');input.type='text';input.readOnly=true;input.value=shareLink(room.code);input.dataset.syncShare='';input.addEventListener('focus',()=>input.select());label.append(input);
  body.append(label,action('Bağlantıyı kopyala',async()=>{try{await navigator.clipboard.writeText(input.value);setStatus('ready','Bağlantı kopyalandı. Diğer cihazda açın.');}catch{input.focus();input.select();setStatus('ready','Bağlantı seçildi. Cihazınızın kopyalama seçeneğini kullanın.');}},true),node('p','alt2-sync-note','Bağlantıyı yalnız demo testine katılacak kişiye gönderin. Kanıt dosyaları şifreli eşitlenir. Cihaz ayarları yerel kalır. Son yazımdan 30 gün sonra oda süresi dolar.'));
  const controls=node('div','alt2-sync-actions');const resolve=action('Sunucu sürümünü yükle',async()=>{if(!conflict)return;if(!confirm('Çakışan yerel sürüm ayrı yedek olarak saklanacak. Ortak sürümü yüklemek istiyor musunuz?'))return;const keys=await keysFor(room.code);const latest=await rpc('read',keys,{p_known_version:-1});if(!latest.found)throw Error('Ortak demo alanı bulunamadı.');const remote=await unseal(keys,latest.ciphertext);const backup=parse(conflictKey,{});write(conflictKey,{...backup,pending:false,local:current()?.shared||backup.local});install(remote);saveMeta(room.code,latest.version,remote,latest.expires_at);conflict=null;setStatus('ready','Ortak sürüm yüklendi.');});resolve.dataset.syncResolve='';resolve.hidden=!conflict;
    const exportButton=action('Çakışan yerel kopyayı indir',()=>{const backup=parse(conflictKey);if(!backup?.local)throw Error('Yerel çakışma kopyası bulunamadı.');const url=URL.createObjectURL(new Blob([JSON.stringify(backup.local,null,2)],{type:'application/json'}));const link=node('a');link.href=url;link.download='ototr-alt2-cakisma-kopyasi.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});exportButton.dataset.syncExport='';exportButton.hidden=!conflict;
  controls.append(resolve,exportButton,action('Şimdi eşitle',async()=>{unavailableCode=null;await synchronize();}),action('Bağlantıyı kes',async()=>{await window.__alt2Push?.disable();disconnect();}),action('Önceki yerel demoya dön',async()=>{if(confirm('Bu cihazdaki önceki yerel demoya dönülsün mü? Ortak oda diğer cihazlarda kalır.')){await window.__alt2Push?.disable();disconnect(true);}}),action('Ortak odayı kapat',async()=>{if(!confirm('Bu ortak demo odası tüm eşleşen cihazlar için kapatılsın mı? Bu cihazdaki görevler korunur.'))return;const keys=await keysFor(room.code);await rpc('close',keys);await window.__alt2Push?.disable();disconnect();}));body.append(controls);if(window.__alt2Push)body.append(window.__alt2Push.panel());
 }else{
  body.append(action('Ortak demo başlat',startRoom,true));
  const label=node('label','','Mevcut demo bağlantısı veya kodu');const input=node('input','input');input.type='text';input.autocomplete='off';input.placeholder='Eşleştirme bağlantısını yapıştırın';input.dataset.syncPair='';input.value=sessionStorage.getItem(pendingKey)||'';label.append(input);
  body.append(label,action('Bağlan',()=>joinRoom(input.value),true),node('p','alt2-sync-note','Başka bir cihazdaki ortak alana bağlandığınızda bu cihazın önceki demosu ayrı bir yerel yedekte saklanır.'));
 }
 dialog.replaceChildren(header,detail,line,body);renderDialogStatus();
}
function openDialog(){if(!dialog){dialog=node('dialog','alt2-sync-dialog');dialog.setAttribute('translate','no');document.body.append(dialog);}renderDialog();if(!dialog.open)dialog.showModal();renderDialogStatus();}
if(app){new MutationObserver(renderControls).observe(app,{childList:true,subtree:true});setInterval(tick,1800);window.addEventListener('online',tick);window.addEventListener('focus',tick);document.addEventListener('visibilitychange',()=>{if(!document.hidden)void tick();});renderControls();if(meta()){const stored=parse(conflictKey);if(stored?.pending&&stored.roomCode===meta().code){conflict={remote:stored.remote,version:stored.version,expiresAt:stored.expiresAt};setStatus('conflict','Çakışan yerel ve ortak kayıtlar korunuyor.');}else{status='waiting';void tick();}}if(sessionStorage.getItem(pendingKey)){setTimeout(openDialog,400);}}
