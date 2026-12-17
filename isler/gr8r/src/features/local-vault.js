// Private local drafts/uploads. Shared-device mode encrypts records with a key
// held only by this tab's session, so persisted bytes are unusable after logout.
const dbName='ototr-task2-private-vault-v1',keyName='ototr.task2.vault.key';
let connection;
const draftVersions=new Map();
export async function vaultDb(){if(!connection)connection=new Promise((resolve,reject)=>{const request=indexedDB.open(dbName,1);request.onupgradeneeded=()=>{for(const name of ['drafts','uploads'])request.result.createObjectStore(name,{keyPath:'id'});};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(new Error('Yerel taslak deposu açılamadı.'));});return connection;}
async function operation(store,mode,fn){const db=await vaultDb();return new Promise((resolve,reject)=>{const tx=db.transaction(store,mode);const req=fn(tx.objectStore(store));let value;req.onsuccess=()=>value=req.result;tx.oncomplete=()=>resolve(value);tx.onerror=()=>reject(new Error('Taslak / dosya kaydı tamamlanamadı.'));tx.onabort=()=>reject(new Error('Yerel kayıt kesildi.'));});}
export const vaultGet=(store,id)=>operation(store,'readonly',s=>s.get(id));
export const vaultList=store=>operation(store,'readonly',s=>s.getAll());
export const vaultPut=(store,value)=>operation(store,'readwrite',s=>s.put(value));
export const vaultDelete=(store,id)=>operation(store,'readwrite',s=>s.delete(id));
const encode=buffer=>btoa(String.fromCharCode(...new Uint8Array(buffer)));
const decode=text=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));
async function key(create=true){let stored=sessionStorage.getItem(keyName);if(!stored){if(!create)throw new Error('Taslak bu oturuma ait değil veya oturum sona erdi.');const raw=crypto.getRandomValues(new Uint8Array(32));stored=encode(raw);sessionStorage.setItem(keyName,stored);}return crypto.subtle.importKey('raw',decode(stored),'AES-GCM',false,['encrypt','decrypt']);}
export async function seal(value){const iv=crypto.getRandomValues(new Uint8Array(12)),payload=new TextEncoder().encode(JSON.stringify(value));return {iv:encode(iv),cipher:await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),payload)};}
export async function sealBytes(bytes){const iv=crypto.getRandomValues(new Uint8Array(12));return {iv:encode(iv),cipher:await crypto.subtle.encrypt({name:'AES-GCM',iv},await key(),bytes)};}
export async function unsealBytes(record){try{return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(record.iv)},await key(false),record.cipher));}catch{throw new Error('Dosya taslağı kilitli: özgün oturum anahtarı gerekli.');}}
export async function unseal(record){try{return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(record.iv)},await key(false),record.cipher)));}catch{throw new Error('Taslak kilitli: özgün oturum anahtarı gerekli.');}}
export function lockVault(){sessionStorage.removeItem(keyName);}
export async function savePrivateDraft(actor,id,value){const recordId=actor+':'+id,version=(draftVersions.get(recordId)||0)+1,updatedAt=Date.now();draftVersions.set(recordId,version);const sealed=await seal(value);if(draftVersions.get(recordId)!==version)return;await vaultPut('drafts',{id:recordId,actor,taskId:id,updatedAt,...sealed});}
export async function listPrivateDrafts(actor){const rows=(await vaultList('drafts')).filter(r=>r.actor===actor);return Promise.all(rows.map(async row=>{try{return {...row,value:await unseal(row)}}catch{return {...row,locked:true}}}));}
export async function removePrivateDraft(actor,id){const key=actor+':'+id;draftVersions.set(key,(draftVersions.get(key)||0)+1);await vaultDelete('drafts',key);}
export async function clearPrivateVault(){for(const store of ['drafts','uploads'])for(const row of await vaultList(store))await vaultDelete(store,row.id);lockVault();}
