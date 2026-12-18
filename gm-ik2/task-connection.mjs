// Shared navigation and invalidation only. Signals contain no personnel data
// and never grant permissions; every consumer reads its authenticated service.
export const PERSONNEL_CHANNEL='ototr-hr-directory-v1';
export const PERSONNEL_SIGNAL_KEY='ototr.hr-directory-signal.v1';
const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const intents=new Set(['create','update','invite','list']);
export function hrAccountLink(taskHref,{intent='list',id,organization=false}={}){
 const task=new URL(taskHref),destination=new URL('../../gm-ik2/'+(organization?'personnel.html':'accounts.html'),task);
 if(!/\/isler\/app\/(?:index\.html)?$/.test(task.pathname))throw Error('Geçerli görev çalışma alanı gerekli.');
 const back=new URL(task.href);back.search='';
 if(task.searchParams.get('mobil')==='1')back.searchParams.set('mobil','1');
 back.hash=/^#[a-z-]{1,35}$/.test(task.hash)?task.hash:'#organization';
 destination.searchParams.set('taskReturn',back.pathname+back.search+back.hash);
 if(!organization&&intents.has(intent)&&intent!=='list')destination.searchParams.set('taskIntent',intent);
 if(!organization&&UUID.test(id||''))destination.searchParams.set('taskPerson',id);
 return destination.href;
}
export function taskReturnLink(hrHref){
 const page=new URL(hrHref),value=page.searchParams.get('taskReturn');if(!value)return null;
 const expected=new URL('../isler/app/',page);let target;try{target=new URL(value,page);}catch{return null;}
 if(target.origin!==expected.origin||![expected.pathname,expected.pathname+'index.html'].includes(target.pathname))return null;
 if(target.searchParams.get('mobil')==='1')expected.searchParams.set('mobil','1');
 expected.hash=/^#[a-z-]{1,35}$/.test(target.hash)?target.hash:'#organization';return expected.href;
}
export function hrTaskIntent(href){
 const page=new URL(href),action=page.searchParams.get('taskIntent'),id=page.searchParams.get('taskPerson');
 return {action:intents.has(action)?action:'list',id:UUID.test(id||'')?id:null};
}
export function mountTaskReturn(target=window){
 const back=taskReturnLink(target.location.href);if(!back)return;
 const nav=target.document.querySelector('nav.account-actions');if(!nav)return;
 const link=target.document.createElement('a');link.href=back;link.textContent='← Görev Takip’e dön';link.dataset.taskReturn='';nav.prepend(link);
 for(const a of nav.querySelectorAll('a[href]')){
  if(a===link)continue;const url=new URL(a.href);
  if(url.origin===target.location.origin&&/\/gm-ik2\/(accounts|personnel)\.html$/.test(url.pathname)){
   url.searchParams.set('taskReturn',new URL(back).pathname+new URL(back).search+new URL(back).hash);a.href=url.href;
  }
 }
}
export function publishPersonnelChange(target=window){
 const signal={type:'personnel-changed',at:Date.now(),nonce:target.crypto?.randomUUID?.()||String(Date.now())+Math.random()};
 try{const channel=new target.BroadcastChannel(PERSONNEL_CHANNEL);channel.postMessage(signal);channel.close();}catch{ /* Storage and polling also invalidate the directory. */ }
 try{target.localStorage.setItem(PERSONNEL_SIGNAL_KEY,JSON.stringify(signal));}catch{ /* Private browsing can disable storage. */ }
 target.dispatchEvent?.(new target.CustomEvent(PERSONNEL_CHANNEL,{detail:signal}));
}
export function listenPersonnelChanges(callback,target=window){
 const seen=new Set();let channel;
 const receive=value=>{
  if(value?.type!=='personnel-changed'||typeof value.nonce!=='string'||value.nonce.length>100||!Number.isFinite(value.at)||Math.abs(Date.now()-value.at)>300000||seen.has(value.nonce))return;
  seen.add(value.nonce);if(seen.size>32)seen.delete(seen.values().next().value);callback();
 };
 const storage=e=>{if(e.key===PERSONNEL_SIGNAL_KEY)try{receive(JSON.parse(e.newValue));}catch{ /* Ignore unrelated/corrupt signals. */ }};
 const local=e=>receive(e.detail);
 try{channel=new target.BroadcastChannel(PERSONNEL_CHANNEL);channel.addEventListener('message',e=>receive(e.data));}catch{ /* Focus and periodic reads remain available. */ }
 target.addEventListener('storage',storage);target.addEventListener(PERSONNEL_CHANNEL,local);
 return ()=>{channel?.close();target.removeEventListener('storage',storage);target.removeEventListener(PERSONNEL_CHANNEL,local);};
}
