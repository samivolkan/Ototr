import { mergeWorkspaceEdits } from '../gr8r/src/features/workspace-merge.mjs';
import { demoSyncConfig } from './demo-sync-config.js';

const encoder=new TextEncoder(),decoder=new TextDecoder();
const base64url=bytes=>{let binary='';for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const fromBase64=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const digest=async value=>new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(value)));
export const validCode=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{43}$/.test(value);
export const createCode=()=>base64url(crypto.getRandomValues(new Uint8Array(32)));
export async function roomKeys(code){
 if(!validCode(code))throw Error('Geçerli eşleştirme kodunu veya bağlantısını girin.');
 const [room,access,material]=await Promise.all([digest('ototr-alt2-room-v1:'+code),digest('ototr-alt2-access-v1:'+code),digest('ototr-alt2-encryption-v1:'+code)]);
 return {room:hex(room),access:hex(access),key:await crypto.subtle.importKey('raw',material,'AES-GCM',false,['encrypt','decrypt'])};
}
export async function seal(keys,state){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=encoder.encode(JSON.stringify(state));if(bytes.length>1000000)throw Error('Demo alanı saklama boyutunu aştı.');
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(keys.room)},keys.key,bytes);
 return `${base64url(iv)}.${base64url(new Uint8Array(encrypted))}`;
}
export async function unseal(keys,ciphertext){
 const [iv,encrypted]=String(ciphertext).split('.');
 if(!iv||!encrypted)throw Error('Ortak demo verisi doğrulanamadı.');
 const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:fromBase64(iv),additionalData:encoder.encode(keys.room)},keys.key,fromBase64(encrypted));
 const state=JSON.parse(decoder.decode(clear));
 if(state?.schema!==1||!Array.isArray(state.data?.tasks)||!Array.isArray(state.data?.members)||!Array.isArray(state.data?.projects)||!state.handoffs||typeof state.handoffs!=='object')throw Error('Ortak demo veri biçimi uyumsuz.');
 return state;
}
export async function rpc(action,keys,values={}){
 const response=await fetch(`${demoSyncConfig.url}/rest/v1/rpc/alt2_demo_room_${action}`,{method:'POST',headers:{apikey:demoSyncConfig.publishableKey,'Content-Type':'application/json'},body:JSON.stringify({p_room:keys.room,p_access:keys.access,...values}),signal:AbortSignal.timeout(12000),cache:'no-store'});
 if(!response.ok)throw Error(`Ortak demo bağlantısı doğrulanamadı (${response.status}).`);
 return response.json();
}
const localFields=['me','sessions','recentSearches','notifPrefs','tfa','invoices'];
export function sharedState(packet,handoffs={}){
 const data=structuredClone(packet.data);for(const key of localFields)delete data[key];
 return {schema:1,data,handoffs:structuredClone(handoffs)};
}
export function localPacket(packet,shared){
 const data=structuredClone(shared.data);
 for(const key of localFields)if(Object.hasOwn(packet.data,key))data[key]=structuredClone(packet.data[key]);
 if(!data.members.some(p=>p.id===data.me&&p.status==='active'))data.me=data.members.find(p=>p.status==='active'&&p.role==='Owner')?.id||data.members.find(p=>p.status==='active')?.id;
 return {...packet,data,prefs:{...packet.prefs,name:data.members.find(p=>p.id===data.me)?.name||packet.prefs?.name}};
}
export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function rejectRecordConflict(base,local,remote,label){
 for(const id of new Set([...Object.keys(base),...Object.keys(local),...Object.keys(remote)]))if(!same(local[id],base[id])&&!same(remote[id],base[id])&&!same(local[id],remote[id]))throw Error(`${label} aynı anda değiştirildi. İki sürüm de korunuyor.`);
}
const index=rows=>Object.fromEntries(rows.map(t=>[t.id,t]));
function uniqueNewTaskKeys(base,local,remote,merged){
 const old=index(base.data.tasks),theirs=index(remote.data.tasks),mine=index(local.data.tasks);
 const used=new Set(remote.data.tasks.map(t=>t.key).filter(Boolean));
 const allKeys=new Set(merged.data.tasks.map(t=>t.key).filter(Boolean));
 for(const task of merged.data.tasks){
  if(!mine[task.id]||theirs[task.id]?.key===task.key||old[task.id]?.key===task.key||!task.key)continue;
  if(!used.has(task.key)){used.add(task.key);continue;}
  const match=task.key.match(/^(.*-)(\d+)$/);if(!match)throw Error('Görev numarası çakıştı. İki sürüm de korunuyor.');
  const prefix=match[1];let number=Math.max(Number(match[2]),...Array.from(allKeys).filter(k=>k.startsWith(prefix)).map(k=>Number(k.slice(prefix.length))).filter(Number.isSafeInteger));
  do{number++;task.key=prefix+number;}while(allKeys.has(task.key));
  allKeys.add(task.key);used.add(task.key);
 }
 return merged;
}
export function mergeShared(base,local,remote){
 rejectRecordConflict(index(base.data.tasks),index(local.data.tasks),index(remote.data.tasks),'Aynı görev');
 rejectRecordConflict(base.handoffs,local.handoffs,remote.handoffs,'Aynı koordinasyon takibi');
 return uniqueNewTaskKeys(base,local,remote,mergeWorkspaceEdits(base,local,remote));
}
