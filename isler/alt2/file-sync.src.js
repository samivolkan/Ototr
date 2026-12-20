import {roomKeys,rpc,unseal} from './demo-sync-core.mjs';
import {mayReadTask} from '../gr8r/src/core/task-permissions.mjs';
import {managesTask} from '../gr8r/src/features/task-lifecycle.mjs';

const sessionKey='ototr.alt2.feffb11.shared-demo.v1', encoder=new TextEncoder(), chunkSize=256*1024;
const hex=bytes=>Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
const digest=async bytes=>hex(await crypto.subtle.digest('SHA-256',bytes));
const encode=bytes=>{let b='';for(let i=0;i<bytes.length;i+=16384)b+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');};
const decode=value=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const roomCode=()=>{try{return JSON.parse(localStorage.getItem(sessionKey))?.code;}catch{return null;}};
const vault=()=>window.__alt2FileVault;
let running=false, cachedCode, cachedKeys;
const uploaded=new Set();
async function keysFor(code){if(cachedCode!==code){cachedKeys=await roomKeys(code);cachedCode=code;uploaded.clear();}return cachedKeys;}
async function fileId(keys,attachment){return digest(encoder.encode(keys.room+':'+attachment.id+':'+attachment.sha256));}
const aad=(keys,id,part)=>encoder.encode(keys.room+':file:'+id+':'+part);
async function sealPart(keys,id,part,bytes){const iv=crypto.getRandomValues(new Uint8Array(12));const result=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(keys,id,part)},keys.key,bytes);return encode(iv)+'.'+encode(new Uint8Array(result));}
async function openPart(keys,id,part,ciphertext){const [iv,cipher]=ciphertext.split('.');return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(iv),additionalData:aad(keys,id,part)},keys.key,decode(cipher)));}
const exchange=(keys,id,part=-1,total=0,ciphertext=null)=>rpc('file',keys,{p_file:id,p_part:part,p_total:total,p_ciphertext:ciphertext});
function permitted(data,taskId,attachmentId,actor){const t=data.tasks.find(x=>x.id===taskId);return !!t&&t.attachments?.some(a=>a.id===attachmentId)&&mayReadTask(t,data.projects.find(p=>p.id===t.project),data.members.find(p=>p.id===actor))&&(t.assignee===actor||t.reviewerId===actor||managesTask(data,t,actor));}
async function verifyRemote(keys,taskId,attachment,actor){const result=await rpc('read',keys,{p_known_version:-1});if(!result.found)throw Error('Ortak demo alanı bulunamadı.');const state=await unseal(keys,result.ciphertext);if(!permitted(state.data,taskId,attachment.id,actor))throw Error('Güncel görevde dosya erişim yetkisi yok.');const remote=state.data.tasks.find(t=>t.id===taskId).attachments.find(a=>a.id===attachment.id);if(remote.sha256!==attachment.sha256||remote.size!==attachment.size)throw Error('Dosya kaydı değişti.');}
function stillAllowed(code,actor,taskId,id){return roomCode()===code&&vault()?.actor()===actor&&vault()?.allowed(taskId,id);}
async function uploadPending(){
 const code=roomCode();if(running||!code||!navigator.onLine||!vault())return;running=true;
 try{const keys=await keysFor(code),actor=vault().actor();
  for(const {taskId,attachment} of vault().list()){
   const cache=code+':'+attachment.id;if(uploaded.has(cache))continue;
   if(!stillAllowed(code,actor,taskId,attachment.id))break;
   const id=await fileId(keys,attachment),status=await exchange(keys,id);
   if(status.complete){uploaded.add(cache);continue;}
   let bytes;try{bytes=await vault().read(taskId,attachment.id);}catch{continue;}
   if(!bytes||bytes.length!==attachment.size||await digest(bytes)!==attachment.sha256)continue;
   const total=Math.ceil(bytes.length/chunkSize);
   for(let part=0;part<total;part++){
    if(!stillAllowed(code,actor,taskId,attachment.id))throw Error('Dosya aktarımı için oturum değişti.');
    const result=await exchange(keys,id,part,total,await sealPart(keys,id,part,bytes.slice(part*chunkSize,(part+1)*chunkSize)));
    if(!result.stored)throw Error('Dosya parçası kaydedilemedi.');
   }
   if((await exchange(keys,id)).complete)uploaded.add(cache);
  }
 }catch(e){console.warn('Alt 2 dosya eşitleme:',e.message);}finally{running=false;}
}
async function download(taskId,attachment){
 const code=roomCode();if(!code||!navigator.onLine)return false;
 const actor=vault().actor();if(!stillAllowed(code,actor,taskId,attachment.id))throw Error('Kısıtlı dosya erişimi yok.');
 const keys=await keysFor(code),id=await fileId(keys,attachment),status=await exchange(keys,id);
 if(!status.complete)return false;
 await verifyRemote(keys,taskId,attachment,actor);
 const total=Math.ceil(attachment.size/chunkSize);if(status.total!==total)throw Error('Dosya parça sayısı uyuşmuyor.');
 const bytes=new Uint8Array(attachment.size);
 for(let part=0;part<total;part++){
  if(!stillAllowed(code,actor,taskId,attachment.id))throw Error('Dosya erişimi değişti.');
  const result=await exchange(keys,id,part);if(!result.found)throw Error('Dosya parçası bulunamadı.');
  const clear=await openPart(keys,id,part,result.ciphertext);if(clear.length!==Math.min(chunkSize,attachment.size-part*chunkSize))throw Error('Dosya parça boyutu uyuşmuyor.');
  bytes.set(clear,part*chunkSize);
 }
 if(await digest(bytes)!==attachment.sha256)throw Error('Dosya bütünlüğü doğrulanamadı.');
 await verifyRemote(keys,taskId,attachment,actor);
 if(!stillAllowed(code,actor,taskId,attachment.id))throw Error('Dosya erişimi değişti.');
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'})),link=document.createElement('a');link.href=url;link.download=attachment.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return true;
}
window.__alt2SharedFiles={download,kick:uploadPending,connected:()=>!!roomCode()};
setInterval(uploadPending,2000);window.addEventListener('online',uploadPending);void uploadPending();
