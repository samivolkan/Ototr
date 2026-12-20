import {demoSyncConfig} from './demo-sync-config.js';
import {roomKeys,rpc} from './demo-sync-core.mjs';
const roomKey='ototr.alt2.feffb11.shared-demo.v1',dataKey='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1',bindingKey='ototr.alt2.feffb11.push-binding.v1';
const parse=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
const room=()=>parse(roomKey);
const actor=()=>parse(dataKey)?.data?.me;
const name=id=>parse(dataKey)?.data?.members?.find(p=>p.id===id)?.name||id;
const binding=()=>parse(bindingKey);
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
async function endpoint(keys,action,body={}){
 const result=await fetch(demoSyncConfig.url+'/functions/v1/alt2-demo-push',{method:'POST',headers:{apikey:demoSyncConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({room:keys.room,access:keys.access,action,...body}),signal:AbortSignal.timeout(25000)});
 const value=await result.json();if(!result.ok)throw Error(value.error||'Telefon bildirim hizmeti cevap vermedi.');return value;
}
export async function assignmentEvents(remote,next){
 const old=new Map(remote.data.tasks.map(t=>[t.id,t])),events=[];
 for(const t of next.data.tasks){
  if(!t.assignee||t.lifecycle?.stage==='closed'||t.status==='done'||t.archived||!next.data.members.some(p=>p.id===t.assignee&&p.status==='active'))continue;
  const prior=old.get(t.id);if(prior?.assignee===t.assignee)continue;
  const raw=t.id+':'+t.assignee+':'+(t.lifecycle?.cycle||0)+':'+(t.updated||t.created||0);
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw));events.push({actor:t.assignee,id:Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('')});
 }
 return events.slice(0,50);
}
async function write(keys,version,ciphertext,remote,next){
 const events=await assignmentEvents(remote,next);
 return events.length?endpoint(keys,'write',{version,ciphertext,events}):rpc('write',keys,{p_expected_version:version,p_ciphertext:ciphertext});
}
let flushing=false;
async function flush(){const current=room();if(!current||flushing||!navigator.onLine)return;flushing=true;try{await endpoint(await roomKeys(current.code),'flush');}catch{}finally{flushing=false;}}
const available=()=>('serviceWorker'in navigator)&&('PushManager'in window)&&('Notification'in window);
async function registration(){const reg=await navigator.serviceWorker.register('./alt2-push-sw.js',{scope:'./'});const until=Date.now()+12000;while(!reg.active&&Date.now()<until)await new Promise(resolve=>setTimeout(resolve,150));if(!reg.active)throw Error('Telefon bildirim bileşeni başlatılamadı.');return reg;}
async function enable(){
 const current=room(),person=actor();if(!current||!person)throw Error('Önce ortak demo alanına bağlanın.');
 if(!available())throw Error('Bu tarayıcı Web Push desteklemiyor. iPhone’da ana ekrana eklenen web uygulamasını kullanın.');
 if(await Notification.requestPermission()!=='granted')throw Error('Telefon bildirim izni verilmedi.');
 const keys=await roomKeys(current.code),pair=await endpoint(keys,'keys',{version:current.version}),reg=await registration();
 let sub=await reg.pushManager.getSubscription();
 const publicKey=decode(pair.publicKey);if(sub?.options?.applicationServerKey&&String(new Uint8Array(sub.options.applicationServerKey))!==String(publicKey)){await sub.unsubscribe();sub=null;}if(!sub){try{sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});}catch(e){throw Error('Push aboneliği oluşturulamadı. Telefon bildirim iznini kontrol edin. ('+(e.name||'Push')+')');}}
 if(room()?.code!==current.code||actor()!==person)throw Error('Demo odası veya çalışan değişti. Tekrar deneyin.');
 await endpoint(keys,'register',{actor:person,subscription:sub.toJSON(),version:current.version});
 localStorage.setItem(bindingKey,JSON.stringify({code:current.code,actor:person,endpoint:sub.endpoint}));
}
async function disable(){
 if(!('serviceWorker'in navigator)){localStorage.removeItem(bindingKey);return;}
 const current=binding();if(!current)return;const reg=await navigator.serviceWorker.getRegistration('./');const sub=reg?.scope===new URL('./',location.href).href?await reg.pushManager.getSubscription():null;
 if(sub){if(current)try{await endpoint(await roomKeys(current.code),'remove',{actor:current.actor,subscription:sub.toJSON()});}catch{}await sub.unsubscribe();}
 localStorage.removeItem(bindingKey);
}
async function testPush(){
 const b=binding(),current=room();if(!b||b.code!==current?.code)throw Error('Önce bu oda için bildirimleri etkinleştirin.');
 const reg=await navigator.serviceWorker.getRegistration('./'),sub=reg?.scope===new URL('./',location.href).href?await reg.pushManager.getSubscription():null;if(!sub)throw Error('Telefon aboneliği bulunamadı.');
 const result=await endpoint(await roomKeys(b.code),'test',{actor:b.actor,subscription:sub.toJSON(),version:current.version});
 if(!result.accepted)throw Error('Bildirim sağlayıcısı teslimi henüz kabul etmedi.');
 return 'Bildirim sağlayıcısı gönderimi kabul etti. Telefonun kilit ekranında bildirimi kontrol edin.';
}
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function panel(){
 const root=node('section',null,'alt2-push-panel');root.append(node('h3','Telefon bildirimleri'));
 const b=binding(),current=room(),active=b&&b.code===current?.code;
 const text=node('p',active?'Bildirim hesabı: '+name(b.actor):'Seçili çalışan için telefon bildirimlerini etkinleştirin.','alt2-sync-note');root.append(text);
 const status=node('p','','alt2-push-status');status.setAttribute('role','status');
 const buttons=node('div',null,'alt2-sync-actions');
 const action=(label,fn,done)=>{const button=node('button',label,'btn btn-secondary');button.type='button';button.addEventListener('click',async()=>{button.disabled=true;status.textContent='İşlem sürüyor…';try{status.textContent=await fn()||done;text.textContent=binding()?'Bildirim hesabı: '+name(binding().actor):'Telefon bildirimleri kapalı.';}catch(e){status.textContent=e.message;}finally{button.disabled=false;}});return button;};
 buttons.append(action(active?'Seçili role bağla':'Telefon bildirimini aç',enable,'Telefon bildirimleri etkinleştirildi.'),action('Test bildirimi gönder',testPush,''),action('Bildirimleri kapat',disable,'Telefon bildirimleri kapatıldı.'));
 root.append(buttons,status);return root;
}
function openNotification(){
 const url=new URL(location.href),person=url.searchParams.get('pushActor'),b=binding();
 if(!person)return;
 url.searchParams.delete('pushActor');history.replaceState(null,'',url);
 if(b?.actor!==person||b.code!==room()?.code)return;
 const select=()=>{const input=document.querySelector('#demo-persona');if(!input||!Array.from(input.options).some(o=>o.value===person))return false;input.value=person;input.dispatchEvent(new Event('change',{bubbles:true}));location.hash='mytasks';return true;};
 if(!select()){const timer=setInterval(()=>{if(select())clearInterval(timer);},300);setTimeout(()=>clearInterval(timer),10000);}
}
if(typeof window!=='undefined'){window.__alt2Push={write,panel,disable};setInterval(flush,15000);window.addEventListener('online',flush);openNotification();}
