import {D,S,save,task,canWriteTask} from '../core/store.js';
import {render} from '../shell/render.js';
import {toast} from '../ui/toast.js';
import {isHostedDemo} from '../data/member-demo.js';
import {mayReadTask} from '../core/task-permissions.mjs';
import {managesTask} from './task-lifecycle.mjs';
import {vaultGet,vaultList,vaultPut,vaultDelete,sealBytes,unsealBytes} from './local-vault.js';
import {esc} from '../core/utils.js';
import {fsize} from '../ui/helpers.js';
const chunkSize=128*1024,maxSize=10*1024*1024;
export function mayReadAttachment(data,t,actor){return !!t&&mayReadTask(t,data.projects.find(p=>p.id===t.project),data.members.find(p=>p.id===actor))&&(t.assignee===actor||t.reviewerId===actor||managesTask(data,t,actor));}
const hex=buffer=>[...new Uint8Array(buffer)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function storeFile(file,ctx){
 if(!isHostedDemo)throw new Error('Canlı dosya servisi bu yerel pilot kapsamında etkin değil. Dosya yüklenmiş gibi kaydedilmedi.');
 const actor=D().me,t=task(ctx.task);if(!t||!canWriteTask(t)||!mayReadAttachment(D(),t,actor)||t.lifecycle?.stage==='closed')throw new Error('Açık ve yazma yetkiniz olan görev gerekli.');
 if(!file.size||file.size>maxSize)throw new Error('Dosya 1 bayt–10 MB arasında olmalı.');
 const bytes=new Uint8Array(await file.arrayBuffer()),sha256=hex(await crypto.subtle.digest('SHA-256',bytes));
 // Encrypt the actual bytes; resumable offsets refer to checked storage chunks.
 const encrypted=await sealBytes(bytes);
 if(D().me!==actor||!mayReadAttachment(D(),task(t.id),actor))throw new Error('Oturum veya görev yetkisi değişti; dosya taslağı oluşturulmadı.');
 const record={id:'local-file-'+crypto.randomUUID(),kind:'manifest',actor,taskId:t.id,project:t.project,name:file.name,size:file.size,sha256,offset:0,state:'pending',at:Date.now()};
 await vaultPut('uploads',{id:record.id+':source',kind:'source',parentId:record.id,...encrypted});
 await vaultPut('uploads',record);return record;
}
export async function resumeUpload(id){
 const record=await vaultGet('uploads',id),actor=D().me;
 let t=task(record?.taskId);
 if(!record||record.actor!==actor||!t||!canWriteTask(t)||!mayReadAttachment(D(),t,actor)||t.lifecycle?.stage==='closed')throw new Error('Yüklemeye devam etmek için aynı yetkili oturum gerekli.');
 const bytes=await unsealBytes(await vaultGet('uploads',id+':source'));
 while(record.offset<record.size){t=task(record.taskId);if(S.ui.offline||!navigator.onLine)throw new Error('Yükleme kesildi; şifreli taslak korundu.');if(actor!==D().me||!canWriteTask(t)||!mayReadAttachment(D(),t,actor)||t.lifecycle?.stage==='closed')throw new Error('Oturum veya görev yetkisi değişti; yükleme durdu.');
  const end=Math.min(record.size,record.offset+chunkSize),sealed=await sealBytes(bytes.slice(record.offset,end));
  await vaultPut('uploads',{id:id+':chunk:'+record.offset,parentId:id,kind:'chunk',start:record.offset,size:end-record.offset,...sealed});
  record.offset=end;record.state='staging';await vaultPut('uploads',record);
  const bar=document.querySelector(`[data-upload-progress="${record.id}"]`);if(bar){bar.value=record.offset;bar.max=record.size;}
 }
 t=task(record.taskId);if(actor!==D().me||!canWriteTask(t)||!mayReadAttachment(D(),t,actor)||t.lifecycle?.stage==='closed')throw new Error('Dosya eklenmeden önce yetki değişti; taslak korundu.');
 if(!t.attachments.some(a=>a.id===id)){
  const attachment={id,name:record.name,type:record.name.split('.').pop().toLowerCase(),size:record.size,sha256:record.sha256,by:actor,at:Date.now(),local:true,restricted:true};
  t.attachments.push(attachment);D().files.push({...attachment,project:t.project,task:t.id});if(!save()){t.attachments=t.attachments.filter(a=>a.id!==id);D().files=D().files.filter(a=>a.id!==id);throw new Error('Görev kaydı tamamlanamadı; dosya taslakta kaldı.');}
 }
 record.state='complete';await vaultPut('uploads',record);await vaultDelete('uploads',id+':source');return record;
}
export async function uploadLocalFiles(files,ctx){
 if(!files?.length)return;
 for(const file of files){try{const record=await storeFile(file,ctx);await refreshUploads();render();await resumeUpload(record.id);toast('Dosya yerel örnek depoya kaydedildi.');}catch(e){toast(e.message,{kind:'err',ms:8000});}}
 await refreshUploads();render();
}
export async function refreshUploads(){S.ui.privateUploads=(await vaultList('uploads')).filter(r=>r.kind==='manifest'&&r.actor===D().me&&r.state!=='complete').map(({id,name,size,offset,taskId,state})=>({id,name,size,offset,taskId,state}));}
export function uploadsPanel(t){const rows=(S.ui.privateUploads||[]).filter(r=>r.taskId===t.id);return rows.length?`<section class="panel op-upload" translate="no"><div class="panel-h"><h3>Kesilen dosya taslakları</h3></div><div class="panel-b">${rows.map(r=>`<p>${esc(r.name)} · ${fsize(r.offset)} / ${fsize(r.size)}</p><progress data-upload-progress="${r.id}" value="${r.offset}" max="${r.size}"></progress><button class="btn btn-secondary" data-a="resumePrivateUpload" data-id="${r.id}">Devam et</button><button class="btn btn-ghost" data-a="discardPrivateUpload" data-id="${r.id}">Taslağı sil</button>`).join('')}</div></section>`:'';}
export async function downloadLocalAttachment(t,id){
 if(!mayReadAttachment(D(),t,D().me))throw new Error('Kısıtlı dosya erişimi sona erdi veya yetki yok.');
 const attachment=t.attachments.find(a=>a.id===id),record=await vaultGet('uploads',id);if(!attachment?.local||!record||record.state!=='complete')throw new Error('Yerel dosya içeriği bulunamadı.');
 const bytes=new Uint8Array(record.size);for(const chunk of (await vaultList('uploads')).filter(r=>r.parentId===id&&r.kind==='chunk'))bytes.set(await unsealBytes(chunk),chunk.start);
 if(hex(await crypto.subtle.digest('SHA-256',bytes))!==record.sha256)throw new Error('Dosya bütünlüğü doğrulanamadı.');
 const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'})),link=document.createElement('a');link.href=url;link.download=record.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
export async function discardUpload(id){const r=await vaultGet('uploads',id);if(!r||r.actor!==D().me||r.state==='complete')throw new Error('Yalnız kendi tamamlanmamış taslağınız silinebilir.');for(const part of await vaultList('uploads'))if(part.parentId===id||part.id===id)await vaultDelete('uploads',part.id);await refreshUploads();}
