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
let keys;const title='QA-PUSH-'+Date.now(),errors=[];
const go=async(page,route)=>{await page.evaluate(route=>location.hash=route,route);await page.waitForFunction(route=>document.querySelector('#main-content')?.dataset.keep?.split(':')[1]===route,route);};
const role=async(page,id)=>{await page.locator('#demo-persona').selectOption(id);await page.waitForFunction(({storage,id})=>JSON.parse(localStorage.getItem(storage)).data.me===id,{storage,id});};
try{
 const desktopContext=await browser.newContext({viewport:{width:1440,height:900}}),desktop=await desktopContext.newPage();
 const mobileContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true}),mobile=await mobileContext.newPage();
 for(const page of [desktop,mobile]){page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));}
 await desktop.goto(url+'#home');await desktop.locator('.alt2-sync-control').click();await desktop.getByRole('button',{name:'Ortak demo başlat',exact:true}).click();const link=await desktop.locator('[data-sync-share]').inputValue();keys=await roomKeys(new URL(link).hash.slice(6));await desktop.getByRole('button',{name:'Kapat',exact:true}).click();
 await mobile.goto(link);await mobile.locator('[data-sync-pair]').waitFor();await mobile.getByRole('button',{name:'Bağlan',exact:true}).click();await mobile.locator('[data-sync-share]').waitFor();await mobile.getByRole('button',{name:'Kapat',exact:true}).click();await role(mobile,'demo-worker');await go(mobile,'notifications');
 await go(desktop,'tasks');await desktop.locator('#main-content [data-a=newTask]:visible').first().click();await desktop.locator('#f-title').fill(title);await desktop.locator('.task-form [data-pop=assignee]').click();await desktop.locator('[data-a=popPick][data-v=demo-worker]').click();await desktop.locator('#f-submit').click();await desktop.locator('.task-form').waitFor({state:'hidden'});
 await mobile.waitForFunction(({storage,title})=>{const d=JSON.parse(localStorage.getItem(storage)).data,t=d.tasks.find(t=>t.title===title);return t&&d.notifs.some(n=>n.task===t.id&&n.recipient==='demo-worker'&&n.type==='assign');},{storage,title},{timeout:25000});
 await mobile.locator('#main-content .nrow').filter({hasText:title}).waitFor();console.log('Desktop assignment → addressed mobile in-app notification PASS');
 await role(mobile,'demo-hr');await go(mobile,'notifications');assert.equal(await mobile.locator('#main-content .nrow').filter({hasText:title}).count(),0);console.log('Other mobile role has no assignment notification PASS');
 assert.deepEqual(errors,[]);await desktopContext.close();await mobileContext.close();
}finally{await browser.close();server.close();if(keys){await rpc('close',keys);assert.equal((await rpc('read',keys,{p_known_version:-1})).found,false);console.log('Only test room deleted');}}
