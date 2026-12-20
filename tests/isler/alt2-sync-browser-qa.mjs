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
const errors=[];const syncKey='ototr.alt2.feffb11.shared-demo.v1';let keys;
const title='QA-SYNC-'+Date.now();
const read=page=>page.evaluate(storage=>JSON.parse(localStorage.getItem(storage)).data,storage);
const task=async page=>(await read(page)).tasks.find(t=>t.title===title);
const go=async(page,route)=>{await page.evaluate(route=>location.hash=route,route);await page.waitForFunction(route=>document.querySelector('#main-content')?.dataset.keep?.split(':')[1]===route,route);};
const waitStage=async(page,stage)=>page.waitForFunction(({storage,title,stage})=>JSON.parse(localStorage.getItem(storage))?.data.tasks.find(t=>t.title===title)?.lifecycle?.stage===stage,{storage,title,stage},{timeout:25000});
const waitReady=page=>page.locator('.alt2-sync-control[data-status=ready]').waitFor({timeout:20000});
const role=async(page,id)=>{await page.locator('#demo-persona').selectOption(id);await page.waitForFunction(({storage,id})=>JSON.parse(localStorage.getItem(storage)).data.me===id,{storage,id});};
try{
 const mobileContext=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'tr-TR'});const mobile=await mobileContext.newPage();mobile.on('pageerror',e=>errors.push(e.message));mobile.setDefaultTimeout(10000);
 const desktopContext=await browser.newContext({viewport:{width:1440,height:900},locale:'tr-TR'});const desktop=await desktopContext.newPage();desktop.on('pageerror',e=>errors.push(e.message));desktop.setDefaultTimeout(10000);
 async function createMobile(page,name){await go(page,'home');await page.locator('.mo-day [data-a=newTask]').click();await page.locator('#f-title').fill(name);await page.locator('#mobile-wizard-next').click();await page.locator('select[name=assignee]').selectOption('demo-worker');await page.locator('select[name=reviewerId]').selectOption('demo-yonetici');await page.locator('#mobile-wizard-next').click();await page.locator('#f-submit').click();await page.locator('.mo-wizard').waitFor({state:'detached'});}
 const priorTitle=title+'-önceki';await mobile.goto(url+'#home');await mobile.locator('.mo-day').waitFor();await createMobile(mobile,priorTitle);
 await mobile.locator('.alt2-sync-control').click();await mobile.getByRole('button',{name:'Ortak demo başlat',exact:true}).click();
 const share=mobile.locator('[data-sync-share]');await share.waitFor({timeout:20000});const link=await share.inputValue();keys=await roomKeys(new URL(link).hash.slice(6));await mobile.getByRole('button',{name:'Kapat',exact:true}).click();await waitReady(mobile);
 await desktop.goto(link);await desktop.locator('[data-sync-pair]').waitFor({timeout:20000});await desktop.getByRole('button',{name:'Bağlan',exact:true}).click();await desktop.locator('[data-sync-share]').waitFor({timeout:20000});await desktop.getByRole('button',{name:'Kapat',exact:true}).click();await waitReady(desktop);assert.equal(await desktop.evaluate(()=>location.hash),'#home');
 assert.notEqual(desktopContext,mobileContext);assert.ok((await read(desktop)).tasks.some(t=>t.title===priorTitle));console.log('Mobile existing task → newly paired desktop PASS');
 await createMobile(mobile,title);
 await go(desktop,'tasks');await waitStage(desktop,'assigned');const id=(await task(desktop)).id;assert.equal(id,(await task(mobile)).id);await desktop.locator(`.task-table tr[data-id="${id}"]`).waitFor({timeout:20000});console.log('Mobile create → desktop row PASS');assert.ok((await read(desktop)).notifs.some(n=>n.task===id&&n.recipient==='demo-worker'&&n.type==='assign'));
 await role(desktop,'demo-worker');await go(desktop,'tasks');await desktop.locator(`.task-table tr[data-id="${id}"] .task-title`).click();const drawer=desktop.locator('.drawer');await drawer.waitFor();await drawer.locator('[data-a=lifecycleAction][data-action=accept]').click();await drawer.locator('[data-a=closeDrawer]').click();await waitStage(mobile,'working');await go(mobile,'tasks');await mobile.locator(`.mo-task-main[data-id="${id}"]`).waitFor();assert.equal((await read(mobile)).me,'demo-yonetici');console.log('Desktop accept → mobile state PASS');
 await desktop.locator(`.task-table tr[data-id="${id}"] .task-title`).click();await drawer.locator('[data-in=lifecycleNote]').fill('Senkronizasyon test teslimi ve kanıt notu.');await drawer.locator('[data-a=lifecycleAction][data-action=submit]').click();await drawer.locator('[data-a=closeDrawer]').click();await waitStage(mobile,'review');console.log('Desktop delivery → mobile review PASS');
 await mobile.locator(`.mo-task-main[data-id="${id}"]`).click();const mobileDrawer=mobile.locator('.mo-drawer');await mobileDrawer.locator('#mobile-evidence-note').fill('Bağımsız mobil onay testi.');await mobileDrawer.locator('.mo-detail-actions [data-action=approve]').click();await mobileDrawer.locator('[data-a=closeDrawer]').click();await waitStage(desktop,'closed');assert.equal((await task(desktop)).lifecycle.approvedBy,'demo-yonetici');console.log('Mobile approve → desktop closed PASS');
 await desktop.reload();await waitStage(desktop,'closed');assert.equal((await read(desktop)).me,'demo-worker');await mobile.reload();await waitStage(mobile,'closed');assert.equal((await read(mobile)).me,'demo-yonetici');console.log('Reload persistence and local personas PASS');
 // Hold only the room traffic while both devices independently create a new task in the same project.
 await role(desktop,'demo-yonetici');await desktop.setViewportSize({width:390,height:844});await go(desktop,'home');await waitReady(desktop);
 const endpoint='**/rest/v1/rpc/alt2_demo_room_*';await desktop.route(endpoint,route=>route.abort());await mobile.route(endpoint,route=>route.abort());
 const concurrentA=title+'-mobile',concurrentB=title+'-web';await Promise.all([createMobile(mobile,concurrentA),createMobile(desktop,concurrentB)]);
 await desktop.unroute(endpoint);await mobile.unroute(endpoint);await desktop.setViewportSize({width:1440,height:900});await go(desktop,'home');
 for(const page of [desktop,mobile])await page.waitForFunction(({storage,a,b})=>{const tasks=JSON.parse(localStorage.getItem(storage)).data.tasks;return tasks.some(t=>t.title===a)&&tasks.some(t=>t.title===b);},{storage,a:concurrentA,b:concurrentB},{timeout:30000});
 const concurrent=(await read(desktop)).tasks.filter(t=>[concurrentA,concurrentB].includes(t.title));assert.equal(new Set(concurrent.map(t=>t.key)).size,2);console.log('Concurrent independent creations merged and task numbers unique PASS');
 // Both devices attempt the same task transition while their room traffic is paused.
 const contested=concurrent.find(t=>t.title===concurrentA).id;
 await role(desktop,'demo-worker');await go(desktop,'tasks');await role(mobile,'demo-worker');await go(mobile,'tasks');await waitReady(desktop);await waitReady(mobile);
 await desktop.route(endpoint,route=>route.abort());await mobile.route(endpoint,route=>route.abort());
 await desktop.locator(`.task-table tr[data-id="${contested}"] .task-title`).click();await mobile.locator(`.mo-task-main[data-id="${contested}"]`).click();
 await Promise.all([desktop.locator('.drawer [data-a=lifecycleAction][data-action=accept]').click(),mobile.locator('.mo-drawer .mo-detail-actions [data-action=accept]').click()]);
 await desktop.locator('.drawer [data-a=closeDrawer]').click();await mobile.locator('.mo-drawer [data-a=closeDrawer]').click();await desktop.unroute(endpoint);await mobile.unroute(endpoint);
 const conflictPage=await Promise.any([desktop,mobile].map(async page=>{await page.locator('.alt2-sync-control[data-status=conflict]').waitFor({timeout:20000});return page;}));
 const conflictRecord=await conflictPage.evaluate(()=>JSON.parse(localStorage.getItem('ototr.alt2.feffb11.sync-conflict.v1')));assert.ok(conflictRecord.pending&&conflictRecord.local&&conflictRecord.remote);
 await conflictPage.locator('.alt2-sync-control').click();await conflictPage.locator('[data-sync-export]').waitFor();conflictPage.once('dialog',d=>d.accept());await conflictPage.locator('[data-sync-resolve]').click();await waitReady(conflictPage);await conflictPage.getByRole('button',{name:'Kapat',exact:true}).click();
 assert.equal((await read(conflictPage)).tasks.find(t=>t.id===contested).lifecycle.events.filter(e=>e.action==='accept').length,1);console.log('Concurrent same-task write pauses, preserves both versions and resolves explicitly PASS');
 const separate=await browser.newPage({viewport:{width:1440,height:900}});await separate.goto(url+'#tasks');await separate.locator('.task-table').waitFor();assert.equal(await task(separate),undefined);await separate.close();console.log('Unpaired context cannot see test task PASS');
 assert.deepEqual(errors,[]);await desktopContext.close();await mobileContext.close();
}finally{await browser.close();server.close();if(keys){await rpc('close',keys);assert.equal((await rpc('read',keys,{p_known_version:-1})).found,false);console.log('Only test room deleted');}}
