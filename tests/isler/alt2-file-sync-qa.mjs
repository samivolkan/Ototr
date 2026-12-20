import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {roomKeys,rpc} from '../../isler/alt2/demo-sync-core.mjs';

const root=fileURLToPath(new URL('../../isler/alt2/',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer(async(req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.resolve(root,'.'+name+(name.endsWith('/')?'index.html':''));
 if(!file.startsWith(root)){res.writeHead(403).end();return;}
 try{res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(await fs.readFile(file));}
 catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true});
const url=process.env.ALT2_SYNC_URL||'http://127.0.0.1:'+server.address().port+'/?demo=task';
const storage='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
const errors=[];let keys;const title='QA-FILE-'+Date.now(),bytes=Buffer.alloc(600123);for(let i=0;i<bytes.length;i++)bytes[i]=i%251;
const read=page=>page.evaluate(storage=>JSON.parse(localStorage.getItem(storage)).data,storage);
const go=async(page,route)=>{await page.evaluate(route=>location.hash=route,route);await page.waitForFunction(route=>document.querySelector('#main-content')?.dataset.keep?.split(':')[1]===route,route);};
const role=async(page,id)=>{await page.locator('#demo-persona').selectOption(id);await page.waitForFunction(({storage,id})=>JSON.parse(localStorage.getItem(storage)).data.me===id,{storage,id});};
try{
 const mob=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,acceptDownloads:true});const mobile=await mob.newPage();
 const web=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true});const desktop=await web.newPage();for(const page of [mobile,desktop]){page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);}
 await mobile.goto(url+'#home');await mobile.locator('.alt2-sync-control').click();await mobile.getByRole('button',{name:'Ortak demo başlat',exact:true}).click();const share=mobile.locator('[data-sync-share]');await share.waitFor();const link=await share.inputValue();keys=await roomKeys(new URL(link).hash.slice(6));await mobile.getByRole('button',{name:'Kapat',exact:true}).click();
 await desktop.goto(link);await desktop.locator('[data-sync-pair]').waitFor();await desktop.getByRole('button',{name:'Bağlan',exact:true}).click();await desktop.locator('[data-sync-share]').waitFor();await desktop.getByRole('button',{name:'Kapat',exact:true}).click();
 await mobile.locator('.mo-day [data-a=newTask]').click();await mobile.locator('#f-title').fill(title);await mobile.locator('[data-f=project]').selectOption({label:'Finans'});await mobile.locator('#mobile-wizard-next').click();await mobile.locator('select[name=assignee]').selectOption('demo-finance');await mobile.locator('select[name=reviewerId]').selectOption('demo-yonetici');await mobile.locator('[data-kind=observers][value=demo-viewer]').check();await mobile.locator('#mobile-wizard-next').click();await mobile.locator('[data-in=formFiles]').setInputFiles({name:'qa-kanit.bin',mimeType:'application/octet-stream',buffer:bytes});await mobile.locator('#f-submit').click();await mobile.locator('.mo-wizard').waitFor({state:'detached'});
 await desktop.waitForFunction(({storage,title})=>JSON.parse(localStorage.getItem(storage)).data.tasks.find(t=>t.title===title)?.attachments?.length===1,{storage,title},{timeout:30000});
 const task=(await read(desktop)).tasks.find(t=>t.title===title),attachment=task.attachments[0];const file=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(keys.room+':'+attachment.id+':'+attachment.sha256));const fileId=Buffer.from(file).toString('hex');
 const status=async()=>rpc('file',keys,{p_file:fileId,p_part:-1,p_total:0,p_ciphertext:null});
 for(let i=0;i<30&&!(await status()).complete;i++)await new Promise(r=>setTimeout(r,1000));
 assert.equal((await status()).complete,true);assert.equal((await status()).total,3);
 console.log('Mobile upload: 3 encrypted chunks synced');
 await go(desktop,'tasks');await desktop.locator('.task-table tr[data-id='+JSON.stringify(task.id)+'] .task-title').click();const download=desktop.waitForEvent('download');await desktop.locator('.drawer [data-a=filePreview][data-aid='+JSON.stringify(attachment.id)+']').click();assert.deepEqual(await fs.readFile(await (await download).path()),bytes);console.log('Web authorized download: exact bytes PASS');await desktop.locator('.drawer [data-a=closeDrawer]').click();
 await role(desktop,'demo-viewer');await go(desktop,'tasks');await desktop.locator('.task-table tr[data-id='+JSON.stringify(task.id)+'] .task-title').click();assert.equal(await desktop.locator('.drawer [data-a=filePreview]').count(),0);
 const denied=await desktop.evaluate(async({task,attachment})=>{try{await window.__alt2SharedFiles.download(task,attachment);return false;}catch{return true;}},{task:task.id,attachment});assert.equal(denied,true);console.log('Guest observer UI and direct download handler denied');
 const wrong=await rpc('file',{...keys,access:'0'.repeat(64)},{p_file:fileId,p_part:0,p_total:0,p_ciphertext:null});assert.equal(wrong.found,false);console.log('Unpaired access proof denied at database');
 assert.deepEqual(errors,[]);await mob.close();await web.close();
}finally{await browser.close();server.close();if(keys){await rpc('close',keys);assert.equal((await rpc('read',keys,{p_known_version:-1})).found,false);console.log('Only test room and its file chunks removed');}}
