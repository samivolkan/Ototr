import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {operatingContext,scopedTasks,taskStage,overdue,istanbulDay,assignmentIssues} from '../../isler/gr8r/src/features/operations-context.mjs';
import {canReview,lifecycleBlockers,ensureLifecycle,scanEscalations,stageDeadline} from '../../isler/gr8r/src/features/task-lifecycle.mjs';
import {startFlow} from '../../isler/gr8r/src/features/workflow-engine.mjs';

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
const url='http://127.0.0.1:'+server.address().port+'/?demo=task';
const storage='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
const errors=[];const key='ototr.alt2.feffb11.coordination-handoffs.v1';
const read=page=>page.evaluate(storage=>JSON.parse(localStorage.getItem(storage)),storage);
const handoffs=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)||'{}'),key);
const go=async(page,route)=>{await page.evaluate(route=>location.hash=route,route);await page.waitForFunction(route=>document.querySelector('#main-content')?.dataset.keep?.split(':')[1]===route,route);};
async function persona(page,id,route='coordination'){
 await page.locator('#demo-persona').selectOption(id);await page.waitForFunction(({storage,id})=>JSON.parse(localStorage.getItem(storage)).data.me===id,{storage,id});await go(page,route);
}
async function seed(page){
 const packet=await read(page),d=packet.data,now=Date.now(),project=d.projects.find(p=>p.team==='finance');assert.ok(project.private);assert.ok(!project.members.includes('demo-volkan'));
 const make=(id,status)=>({id,key:'QA-'+id,title:'Kısıtlı finans içeriği '+id,project:project.id,desc:'Yalnız geçici test',status,priority:'high',assignee:'demo-finance',creator:'demo-yonetici',reviewerId:'demo-yonetici',due:istanbulDay(now-86400000),dueTime:'08:00',start:istanbulDay(now-3*86400000),labels:[],subtasks:[],attachments:[],deps:[],helpers:[],participants:[],observers:[],estimate:null,recur:null,fav:false,order:d.tasks.length+1,created:now-3*86400000,updated:now,sourceType:'module',targetUnitId:'finance'});
 const late=make('coord-private','todo'),legacy=make('coord-legacy','progress');ensureLifecycle(d,late,now-3*86400000);ensureLifecycle(d,legacy,now-3*86400000);assert.equal(stageDeadline(d,legacy),null);d.tasks.push(late,legacy);scanEscalations(d,now);
 const event=d.taskOperations.escalations.find(e=>e.taskId===late.id);assert.ok(event);assert.equal(event.recipient,'demo-volkan');
 const flow=startFlow(d,{plan:'franchise',sourceRef:'QA-COORD-FLOW',summary:'Geçici yönetim denetimi',origin:'agent',owners:['demo-franchise','demo-franchise','demo-finance','demo-volkan','demo-volkan','demo-worker'],reviewer:'demo-yonetici',observers:[]},'demo-yonetici',now).task;
 await page.evaluate(({storage,packet})=>localStorage.setItem(storage,JSON.stringify(packet)),{storage,packet});await page.reload();await page.locator('.alt2-home-dashboard').waitFor();return {event,late,legacy,flow};
}
async function fill(row,name,note){const form=row.locator('form').filter({has:row.page().getByRole('button',{name,exact:true})});await form.locator('input[name=note]').fill(note);await form.getByRole('button',{name,exact:true}).click();}
try{
 for(const mobile of [false,true]){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,locale:'tr-TR',reducedMotion:'reduce'});page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(7000);
  await page.goto(url+'#home');await page.locator('.alt2-home-dashboard').waitFor();const {event,late,legacy,flow}=await seed(page);
  await persona(page,'demo-volkan','home');await page.locator('.alt2-coord-home button').click();
  const row=page.locator(`.alt2-coord-row[data-event="${event.id}"]`);await row.waitFor();assert.equal(await row.getAttribute('data-status'),'new');assert.equal(await row.locator('[data-a=openTask]').count(),0);assert.ok(!(await row.innerText()).includes(late.title));
  if(mobile){for(const width of [320,390,430]){await page.setViewportSize({width,height:844});assert.ok(await page.locator('.alt2-coord-queue').evaluate(el=>el.scrollWidth<=el.clientWidth+2));}await page.setViewportSize({width:390,height:844});}
  if(process.env.ALT2_COORD_SCREENSHOT)await page.screenshot({path:process.env.ALT2_COORD_SCREENSHOT+(mobile?'-mobile.png':'-desktop.png'),fullPage:false,animations:'disabled'});
  assert.equal(await row.locator('select[name=target]').inputValue(),'demo-finance');
  await row.locator('input[name=note]').fill('Taslak işlem notu');await page.locator('[data-a=operationScan]').click();assert.equal(await row.locator('input[name=note]').inputValue(),'Taslak işlem notu');
  await fill(row,'Yöneticiye ilet','Süre aşımını inceleyip aksiyon bildir.');await page.waitForFunction(id=>document.querySelector(`.alt2-coord-row[data-event="${id}"]`)?.dataset.status==='routed',event.id);assert.equal((await handoffs(page))[event.id].target,'demo-finance');assert.ok((await handoffs(page))[event.id].targetDueAt>Date.now());assert.equal(await row.locator('form[data-action=route]').count(),0);
  await page.evaluate(({key,id})=>{const d=JSON.parse(localStorage.getItem(key));d[id].targetDueAt=Date.now()-1000;localStorage.setItem(key,JSON.stringify(d));},{key,id:event.id});await page.reload();await page.locator('.alt2-coord-queue').waitFor();await page.locator('.alt2-coord-tabs [data-filter=late]').click();await row.locator('.alt2-coord-late').waitFor();
  await page.locator('.alt2-coord-tabs [data-filter=active]').click();
  await persona(page,'demo-hr');assert.equal(await row.count(),0);
  await persona(page,'demo-viewer');assert.equal(await page.locator('.alt2-coord-queue').count(),0);
  await persona(page,'demo-finance');await row.waitFor();assert.equal(await row.locator('[data-a=openTask]').count(),1);
  await fill(row,'Takibi kabul et','Finans birimi takibi üstlendi.');await page.waitForFunction(id=>document.querySelector(`.alt2-coord-row[data-event="${id}"]`)?.dataset.status==='accepted',event.id);
  await fill(row,'Koordinatöre yanıtla','Sorumlu teslim hazırlığını tamamlıyor.');await page.waitForFunction(id=>document.querySelector(`.alt2-coord-row[data-event="${id}"]`)?.dataset.status==='responded',event.id);
  await persona(page,'demo-volkan');await row.waitFor();await row.locator('details summary').first().click();assert.ok((await row.innerText()).includes('Sorumlu teslim hazırlığını tamamlıyor.'));assert.equal((await handoffs(page))[event.id].history.length,3);
  await fill(row,'Yeniden bilgi iste','Kabul işleminin tamamlandığını doğrula.');await page.waitForFunction(id=>document.querySelector(`.alt2-coord-row[data-event="${id}"]`)?.dataset.status==='routed',event.id);
  await row.locator('summary').filter({hasText:'Takip sorumlusunu değiştir'}).click();await row.locator('form[data-action=reroute] select').selectOption('demo-yonetici');await fill(row,'Yeni yöneticiye ilet','Geçici üst yönetim yönlendirmesi.');
  await persona(page,'demo-finance');assert.equal(await row.locator('form[data-action=accept]').count(),0);
  await persona(page,'demo-volkan');await row.locator('summary').filter({hasText:'Takip sorumlusunu değiştir'}).click();await row.locator('form[data-action=reroute] select').selectOption('demo-finance');await fill(row,'Yeni yöneticiye ilet','Finans yöneticisine geri yönlendirildi.');
  await persona(page,'demo-finance','home');await page.locator('.alt2-coord-home button').filter({hasText:'Bana iletilen takip'}).click();await row.waitFor();await fill(row,'Takibi kabul et','İkinci kontrol kabul edildi.');await fill(row,'Koordinatöre yanıtla','Kabul işlemi başlatıldı.');await row.locator('[data-a=openTask]').click();
  const drawer=page.locator(mobile?'.mo-drawer':'.drawer');await drawer.waitFor();await drawer.locator('[data-a=lifecycleAction][data-action=accept]:visible').first().click();await drawer.locator('[data-a=closeDrawer]').click();
  await persona(page,'demo-volkan');await page.locator('.alt2-coord-tabs [data-filter=resolved]').click();await row.waitFor();assert.equal(await row.getAttribute('data-status'),'resolved');assert.equal(await row.locator('form').count(),0);assert.equal((await handoffs(page))[event.id].history.length,8);
  await persona(page,'demo-finance','tasks');
  if(mobile){await page.locator('#mobile-task-search').fill(legacy.title);await page.locator('.mo-task-main').filter({hasText:legacy.title}).first().click();}
  else await page.locator(`.task-table tr[data-id="${legacy.id}"] .task-title`).click();
  await drawer.waitFor();const form=drawer.locator('.alt2-legacy-transfer [data-submit=lifecycleManage]');await form.waitFor({state:'attached'});
  if(mobile){await drawer.locator('.alt2-legacy-transfer summary').click();}else await drawer.locator('.alt2-legacy-transfer summary').click();
  await form.locator('select[name=to]').selectOption('demo-volkan');await form.locator('input[name=reason]').fill('Gerekçeli eski görev devri');await form.getByRole('button',{name:'Sorumluyu devret'}).click();
  await page.waitForFunction(({storage,id})=>JSON.parse(localStorage.getItem(storage)).data.tasks.find(t=>t.id===id)?.assignee==='demo-volkan',{storage,id:legacy.id});
  const transferred=(await read(page)).data.tasks.find(t=>t.id===legacy.id);assert.equal(transferred.lifecycle.stage,'assigned');assert.equal(transferred.lifecycle.previousCycles.length,1);await drawer.locator('[data-a=closeDrawer]').click();
  await persona(page,'demo-yonetici','tasks');if(mobile){await page.locator('#mobile-task-search').fill(flow.title);await page.locator('.mo-task-main').filter({hasText:flow.title}).first().click();}else await page.locator(`.task-table tr[data-id="${flow.id}"] .task-title`).click();await drawer.waitFor();
  assert.equal(await drawer.locator('[data-submit=lifecycleConfigure]:visible').count(),0);assert.equal(await drawer.locator('[data-submit=lifecycleManage] option[value=reassign]').count(),0);if(mobile)await drawer.locator('.alt2-flow-management').waitFor({state:'attached'});else await drawer.locator('.wf-detail [data-a=flowSelect]').waitFor();
  console.log(`${mobile?'Mobile':'Desktop'}: private routing, acceptance, response, re-request, resolution, legacy reassignment and managed workflow integrity PASS`);
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
