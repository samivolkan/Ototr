import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../isler/alt2/',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
  const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root,'.'+name+(name.endsWith('/')?'index.html':''));
  if(!file.startsWith(root)){res.writeHead(403).end();return;}
  try{res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(await fs.readFile(file));}
  catch{res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true});
const base='http://127.0.0.1:'+server.address().port+'/?demo=task';

import {operatingContext,scopedTasks,taskTotals} from '../../isler/gr8r/src/features/operations-context.mjs';
const evidence=process.env.ALT2_MOBILE_EVIDENCE||'outputs/alt2-mobile-qa';await fs.mkdir(evidence,{recursive:true});
const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'tr-TR',reducedMotion:'reduce'});
await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
const page=await context.newPage(),errors=[],checks=[];
page.setDefaultTimeout(10000);
page.on('pageerror',e=>errors.push(e.message));
const pass=name=>{checks.push(name);console.log('PASS '+name);};
const data=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')));
const go=async route=>{await page.evaluate(r=>location.hash=r,route);await page.waitForFunction(r=>document.querySelector('#main-content')?.dataset.keep?.startsWith('mobile:'+r+':'),route);};
const snap=async name=>{while(await page.locator('.toast:not(.out)>.ibtn').count())await page.locator('.toast:not(.out)>.ibtn').first().click();await page.waitForFunction(()=>!document.querySelector('#toasts .toast'));if(name==='15-mobil-gorev-detayi')await page.locator('.mo-detail-body').evaluate(e=>e.scrollTop=0);await page.evaluate(()=>{for(const a of document.getAnimations())if(a.effect?.getTiming().iterations!==Infinity)a.finish();});await page.screenshot({path:evidence+'/'+name+'.png'});};
const menu=()=>page.locator('.mo-nav [data-a=mobileMenu]').click();
const persona=async id=>{await page.locator('.mo-header #demo-persona').selectOption(id);await page.locator('.mo-day').waitFor();};
const openTask=async title=>{await go('tasks');await page.locator('#mobile-task-search').fill(title);for(const button of await page.locator('.mo-group-title[aria-expanded=false]').all())await button.click();await page.locator('.mo-task-main').filter({hasText:title}).first().click();await page.locator('.mo-drawer').waitFor();};
const closeTask=()=>page.locator('.mo-drawer [data-a=closeDrawer]').click();
const storedTask=async title=>(await data()).data.tasks.find(t=>t.title===title);
const footerAction=action=>page.locator('.mo-detail-actions [data-action='+action+']');
const createTask=async ({title,project,assignee,reviewer,checklist,observer,participant,file}={})=>{
 await go('home');await page.locator('.mo-day [data-a=newTask]').click();await page.locator('#f-title').fill(title);
 if(project)await page.locator('[data-f=project]').selectOption({label:project});
 await page.locator('#mobile-wizard-next').click();
 if(assignee)await page.locator('select[name=assignee]').selectOption(assignee);
 if(reviewer)await page.locator('select[name=reviewerId]').selectOption(reviewer);
 if(observer)await page.locator('[data-kind=observers][value='+observer+']').check();
 if(participant)await page.locator('[data-kind=participants][value='+participant+']').check();
 await page.locator('#mobile-wizard-next').click();
 if(checklist)await page.locator('[data-in=mobileChecklist]').fill(checklist);
 if(file)await page.locator('[data-in=formFiles]').setInputFiles(file);
 await page.locator('#f-submit').click();await page.locator('.mo-wizard').waitFor({state:'detached'});
};
try{
 await page.goto(base+'#home');await page.locator('.mo-nav').waitFor();
 assert.equal(await page.locator('.mo-brand img').evaluate(e=>e.naturalWidth>0),true);
 assert.equal(await page.locator('.mo-ribbon').evaluate(e=>e.naturalWidth>0),true);
 assert.equal(await page.locator('.mo-nav button').count(),5);await snap('10-mobil-ana-sayfa');pass('Logo, storefront, five persistent mobile destinations');
 await go('tasks');await snap('11-mobil-gorevler');const beforeFab=await page.locator('.mo-fab').boundingBox();await page.locator('.mo-content').evaluate(e=>e.scrollTop=400);const afterFab=await page.locator('.mo-fab').boundingBox();assert.equal(Math.round(afterFab.y),Math.round(beforeFab.y));await page.locator('.mo-content').evaluate(e=>e.scrollTop=0);
 await page.locator('#mobile-task-search').pressSequentially('Kontrol');assert.equal(await page.locator('#mobile-task-search').inputValue(),'Kontrol');assert.equal(await page.locator('#mobile-task-search').evaluate(e=>e===document.activeElement),true);
 await page.locator('#mobile-task-search').fill('');await page.locator('[data-a=mobileFilter]').click();await page.locator('.mo-sheet select[name=project]').selectOption({label:'Finans · Demo'});await page.locator('.mo-sheet select[name=stage]').selectOption('assigned');await page.locator('.mo-sheet button[type=submit]').click();
 assert.equal(await page.locator('.mo-task').count(),1);assert.ok((await page.locator('.mo-task').innerText()).includes('Finans'));
 await page.locator('[data-a=mobileFilter]').click();await page.locator('[data-a=mobileClearFilters]').click();await page.locator('[data-a=mobileView][data-v=board]').click();assert.equal(await page.locator('.mo-board').count(),1);await page.locator('[data-a=mobileView][data-v=list]').click();pass('Search retains focus, combined filters, board and list');
 await go('projects');await snap('12-mobil-projeler');await page.locator('.mo-project-card').first().click();await snap('13-mobil-proje-detayi');await page.locator('[data-a=mobileProjectDetailTab][data-v=members]').click();assert.ok(await page.locator('.mo-member-row').count());await page.locator('[data-a=mobileProjectDetailTab][data-v=timeline]').click();await page.locator('[data-a=mobileProjectDetailTab][data-v=tasks]').click();pass('Project detail links tasks, timeline and actual team members');
 await go('home');await page.locator('.mo-day [data-a=newTask]').click();await snap('14-mobil-yeni-gorev');await page.locator('#f-title').fill('Bağımsız onay denetimi');await page.locator('[data-in=mobileDue]').fill('2026-12-18');assert.equal(await page.locator('.mo-date-text').innerText(),'18 Aralık 2026');await page.locator('[data-f=project]').selectOption({label:'Finans'});await page.locator('#mobile-wizard-next').click();await page.locator('select[name=assignee]').selectOption('demo-finance');await page.locator('#mobile-wizard-next').click();assert.ok((await page.locator('.mo-warning').innerText()).includes('Bağımsız'));assert.equal(await page.locator('#f-submit').count(),0);await page.locator('button[data-a=closeModal]').first().click();pass('Controlled project cannot skip independent reviewer');
 const title='Mobil uçtan uca finans görevi',bytes=Buffer.from('Mobil gerçek dosya kanıtı — OTOTR');
 await createTask({title,project:'Finans',assignee:'demo-finance',reviewer:'demo-yonetici',checklist:'Mutabakatı kontrol et\nRaporu doğrula',observer:'demo-viewer',participant:'demo-coord',file:{name:'mobil-kanit.txt',mimeType:'text/plain',buffer:bytes}});
 let item=await storedTask(title);assert.equal(item.assignee,'demo-finance');assert.equal(item.reviewerId,'demo-yonetici');assert.deepEqual(item.observers,['demo-viewer']);assert.deepEqual(item.participants,['demo-coord']);assert.equal(item.subtasks.length,2);assert.equal(item.attachments.length,1);assert.equal((await data()).data.tasks.filter(t=>t.title===title).length,1);pass('Wizard saves one real task, assignee, reviewer, audience, checklist and actual file');
 await persona('demo-viewer');assert.equal(await page.locator('.mo-day [data-a=newTask]').count(),0);await openTask(title);assert.equal(await page.locator('.mo-detail-actions [data-a=lifecycleAction]').count(),0);assert.equal(await page.locator('.mo-file').count(),0);assert.equal(await page.locator('[data-in=uploadFiles][data-task]').count(),0);assert.equal(await page.locator('.mo-checkrow input:not(:disabled)').count(),0);assert.equal((await storedTask(title)).lifecycle.stage,'assigned');await closeTask();pass('Guest observer sees assigned private task but cannot edit, close or read finance attachments');
 await persona('demo-finance');await openTask(title);assert.equal((await storedTask(title)).lifecycle.stage,'assigned');await footerAction('accept').click();assert.equal((await storedTask(title)).lifecycle.stage,'working');await footerAction('submit').click();assert.equal((await storedTask(title)).lifecycle.stage,'working');
 await page.locator('.mo-sub-form input').fill('Ek belgeyi doğrula');await page.locator('.mo-sub-form button').click();assert.equal((await storedTask(title)).subtasks.length,3);
 for(let i=0;i<3;i++)await page.locator('.mo-checkrow input').nth(i).click();
 const downloaded=page.waitForEvent('download');await page.locator('.mo-file').filter({hasText:'mobil-kanit.txt'}).click();assert.deepEqual(await fs.readFile(await (await downloaded).path()),bytes);
 await page.locator('summary').filter({hasText:'Katılımcılar ve gözlemciler'}).click();await page.locator('[data-a=taskAudienceMenu][data-kind=observers]').click();await page.locator('.audience-menu [data-member=demo-reviews]').click();assert.ok((await storedTask(title)).observers.includes('demo-reviews'));await page.locator('summary').filter({hasText:'Katılımcılar ve gözlemciler'}).click();await page.locator('#mobile-evidence-note').fill('Kontrol listesi ve güncel mutabakat belgesi doğrulandı.');await snap('15-mobil-gorev-detayi');await footerAction('submit').click();assert.equal((await storedTask(title)).lifecycle.stage,'review');assert.equal(await footerAction('approve').count(),0);await closeTask();pass('Assignee accepts, adds checklist, downloads exact file, submits evidence; self approval unavailable');
 await persona('demo-yonetici');await openTask(title);await page.locator('#mobile-evidence-note').fill('Ek teyit gerekli.');await page.locator('.mo-text-red[data-action=return]').click();assert.equal((await storedTask(title)).lifecycle.stage,'correction');await closeTask();
 await persona('demo-finance');await openTask(title);await page.locator('#mobile-evidence-note').fill('Ek teyit alındı, güncel kanıt yeniden sunuldu.');await footerAction('submit').click();await closeTask();await persona('demo-yonetici');await openTask(title);await page.locator('#mobile-evidence-note').fill('Bağımsız inceleme tamamlandı.');await footerAction('approve').click();item=await storedTask(title);assert.equal(item.lifecycle.stage,'closed');assert.equal(item.lifecycle.approvedBy,'demo-yonetici');assert.equal(item.lifecycle.submissions.length,2);assert.equal(await page.locator('.mo-checkrow input:not(:disabled)').count(),0);await closeTask();pass('Return → assignee correction → fresh delivery → independent approval → locked closure');
 await go('home');const homeClosed=Number(await page.locator('.mo-legend [data-v=closed] b').innerText());await go('tasks');assert.equal(Number(await page.locator('.mo-stats>div').nth(3).locator('b').innerText()),homeClosed);await go('reports');assert.ok((await page.locator('.mo-report-grid').first().innerText()).includes(String(homeClosed)));pass('Home, tasks and report closure totals share one scope');
 await go('home');await page.locator('.mo-day [data-a=newTask]').click();await page.locator('#f-title').fill('Mobil çevrimdışı taslak');await page.locator('#mobile-wizard-next').click();await page.locator('select[name=assignee]').selectOption('demo-worker');await page.locator('[data-kind=observers][value=demo-finance]').check();await page.locator('#mobile-wizard-next').click();await page.locator('[data-in=mobileChecklist]').fill('Korunacak taslak maddesi');await context.setOffline(true);await page.locator('#f-submit').click();assert.equal((await data()).data.tasks.some(t=>t.title==='Mobil çevrimdışı taslak'),false);assert.equal(await page.locator('.mo-wizard').count(),1);await context.setOffline(false);await page.locator('button[data-a=closeModal]').first().click();await page.reload();await page.locator('.mo-nav').waitFor();await go('home');await page.locator('.mo-day [data-a=newTask]').click();await page.locator('[data-alt2-drafts]').click();await page.locator('.op-draft').filter({hasText:'Mobil çevrimdışı taslak'}).waitFor();pass('Offline create is blocked and mobile assignment/checklist draft survives reload');
 const people=(await data()).data.members.filter(m=>m.status==='active');
 for(const person of people){
  await persona(person.id);const packet=await data(),d=packet.data,pref=packet.views.operating?.[d.me]||{},ctx=operatingContext(d,d.me,pref.profile),expected=taskTotals(scopedTasks(d,d.me,{...ctx,...pref}),d.me);
  assert.equal(await page.locator('[data-operating-role]').getAttribute('data-operating-role'),ctx.role);
  await go('tasks');assert.equal(Number(await page.locator('.mo-stats>div').first().locator('b').innerText()),expected.total,person.name+' task scope');
  if(person.role!=='Guest'){
   await go('home');await page.locator('.mo-day [data-a=newTask]').click();await page.locator('#f-title').fill('Mobil rol kontrolü '+person.name);await page.locator('#mobile-wizard-next').click();
   const choices=await page.locator('select[name=reviewerId] option').evaluateAll(os=>os.map(o=>o.value).filter(Boolean));if(choices.length)await page.locator('select[name=reviewerId]').selectOption(choices[0]);
   await page.locator('#mobile-wizard-next').click();await page.locator('#f-submit').click();await page.locator('.mo-wizard').waitFor({state:'detached'});assert.equal((await storedTask('Mobil rol kontrolü '+person.name)).assignee,person.id);
  }else assert.equal(await page.locator('[data-a=newTask]').count(),0);
  pass('Mobile scope and task creation permission: '+person.id);
 }
 await persona('demo-yonetici');
 const routes=['home','tasks','projects','reports','mytasks','coordination','approvals','organization','pilot','agent-center','drafts','calendar','timeline','notifications','rules','settings'];
 for(const width of [320,360,390,430,768]){
  await page.setViewportSize({width,height:844});for(const route of routes){await go(route);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,width+' '+route+' document overflow');assert.equal(await page.locator('.mo-nav').isVisible(),true);}
  pass('16 module routes fit '+width+'px with persistent navigation');
 }
 await page.setViewportSize({width:844,height:390});await go('tasks');assert.equal(await page.locator('.mo-workspace').count(),1);await page.locator('.mo-fab').click();assert.equal(await page.locator('#mobile-wizard-next').isVisible(),true);await page.locator('button[data-a=closeModal]').first().click();pass('Landscape and short viewport retain accessible form actions');
 await page.setViewportSize({width:390,height:844});await go('home');await menu();await page.keyboard.press('Escape');assert.equal(await page.locator('.mo-sheet').count(),0);pass('Menu supports Escape without stale overlay');
 const desktop=await context.newPage();await desktop.setViewportSize({width:1440,height:1000});desktop.on('pageerror',e=>errors.push(e.message));await desktop.goto(base+'#home');await desktop.locator('.oh-hero').waitFor();assert.equal(await desktop.locator('.mo-workspace').count(),0);assert.ok((await desktop.evaluate(()=>JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')).data.tasks)).some(t=>t.title==='Mobil uçtan uca finans görevi'));await desktop.screenshot({path:evidence+'/16-korunan-masaustu.png'});await desktop.close();pass('Existing desktop workspace stays intact');
 assert.deepEqual(errors,[]);await fs.writeFile(evidence+'/mobile-test-results.json',JSON.stringify({checks,errors,users:people.length,viewports:[320,360,390,430,768,'844x390'],routes},null,2));console.log(JSON.stringify({checks:checks.length,users:people.length,runtimeErrors:errors.length}));
}catch(error){await page.screenshot({path:evidence+'/99-mobile-test-failure.png'});console.error(error);process.exitCode=1;}finally{await browser.close();server.close();}
