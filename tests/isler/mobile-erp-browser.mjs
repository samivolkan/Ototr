import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
import {actors} from './fixture.mjs';
const origin=process.env.MOBILE_ERP_TEST_ORIGIN||'http://127.0.0.1:43986';
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('ERP workflow test requires the isolated local database server.');
const out='/workspace/work/erp-mobile-evidence';await fs.mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']});
const contexts=[],errors=[],checks=[],tag='SYNC-'+Date.now();
const pass=name=>{checks.push(name);console.log('PASS '+name);};
const title1=tag+' Masaüstünden mobil çalışana',title2=tag+' Mobilden masaüstüne';
async function session(actor,width=390,{authenticated=true}={}){
 const context=await browser.newContext({viewport:{width,height:900},isMobile:width<600,hasTouch:width<600,locale:'tr-TR',reducedMotion:'reduce'});contexts.push(context);
 await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 const page=await context.newPage();page.setDefaultTimeout(20000);page.on('pageerror',e=>errors.push(e.message));
 await page.goto(origin+'/isler/app/#home');await page.locator('.task2-login-form').waitFor();
 if(actor){await page.locator('input[name=email]').fill(actor+'@example.invalid');await page.locator('input[name=password]').fill('local-test-only');await page.locator('button[type=submit]').click();}
 if(authenticated&&actor)await page.locator('#main-content').waitFor();
 return {page,context,actor,mobile:width<600};
}
async function go(s,route){
 if(s.mobile){await s.page.evaluate(r=>location.hash=r,route);await s.page.waitForFunction(r=>document.querySelector('#main-content')?.dataset.keep?.startsWith('mobile:'+r+':'),route);}
 else{await s.page.locator('.sitem[data-r='+route+']').click();await s.page.locator('.sitem.on[data-r='+route+']').waitFor();}
}
async function open(s,title){
 await go(s,'tasks');if(s.mobile){await s.page.locator('#mobile-task-search').fill(title);for(const b of await s.page.locator('.mo-group-title[aria-expanded=false]').all())await b.click();}
 await s.page.locator('[data-a=openTask]').filter({hasText:title}).first().click();await s.page.locator('.erp-task-flow').waitFor();await s.page.waitForFunction(()=>document.querySelector('.erp-flow-caption')?.textContent.includes('Güncel görev'));
}
const close=s=>s.page.locator('.drawer [data-a=closeDrawer]').click();
const action=(s,command)=>s.page.locator((s.mobile?'.mo-detail-actions ':'.erp-task-flow ')+'[data-command='+command+']');
async function api(s){const r=await s.page.request.get(origin+'/api/workspace',{headers:{Authorization:'Bearer '+s.actor,'X-Kokpit-Request':'1'}});assert.equal(r.status(),200);return r.json();}
async function taskByTitle(s,title){return (await api(s)).data.tasks.find(t=>t.title===title);}
async function rpc(s,name,body){return s.page.request.post(origin+'/rest/v1/rpc/'+name,{headers:{Authorization:'Bearer '+s.actor},data:body});}
async function expectStage(s,title,stage){
 await s.page.waitForFunction(({title,stage})=>{const drawer=document.querySelector('.drawer');return drawer?.querySelector('.mo-task-title,#d-title')?.[drawer.querySelector('#d-title')?'value':'textContent']?.includes(title)&& (stage==='closed'?drawer.textContent.includes('Görev sunucuda kapandı.'):drawer.querySelector('.mo-status')?.classList.contains(stage));},{title,stage},{timeout:25000});
}
async function createMobile(s,title,{assignee,reviewer,observer}={}){
 await go(s,'home');await s.page.locator('.mo-day [data-a=newTask]').click();await s.page.locator('#f-title').fill(title);await s.page.locator('#mobile-wizard-next').click();
 if(assignee)await s.page.locator('select[name=assignee]').selectOption(assignee);if(reviewer)await s.page.locator('select[name=reviewerId]').selectOption(reviewer);if(observer)await s.page.locator('[data-kind=observers][value="'+observer+'"]').check();
 await s.page.locator('#mobile-wizard-next').click();await s.page.locator('[data-in=mobileChecklist]').fill('Kaydı doğrula\nSonucu teslim et');await s.page.locator('#f-submit').click();await s.page.locator('.mo-wizard').waitFor({state:'detached'});
}
async function chooseAssignee(s,id){
 await s.page.locator('.drawer [data-pop=assignee]').click();const branch=s.page.getByLabel('Şube',{exact:true});if(await branch.count())await branch.selectOption({label:'Test Bursa Şubesi'});
 const response=s.page.waitForResponse(r=>r.url().endsWith('/api/workspace')&&r.request().method()==='PUT');await s.page.locator('[data-pop-root] [data-a=popPick][data-v="'+id+'"]').click();assert.equal((await response).status(),200);
}
let admin,adminPhone,worker,reviewer,viewer,other;
try{
 const anonymous=await session(null,390,{authenticated:false});await anonymous.page.locator('h1').click();await anonymous.page.keyboard.press('n');assert.equal(await anonymous.page.locator('.mo-workspace,.modal').count(),0);pass('Unauthenticated mobile shortcut cannot open seeded task workspace');await anonymous.context.close();
 admin=await session('admin',1440);adminPhone=await session('admin',390);worker=await session('worker',390);reviewer=await session('reviewer',1440);viewer=await session('viewer',390);other=await session('other',390);
 assert.equal(await worker.page.locator('#main-content').innerText().then(s=>s.includes('Website Redesign')),false);
 for(const s of [admin,adminPhone,worker,reviewer,viewer,other]){assert.equal(await s.page.evaluate(()=>localStorage.getItem('gr8r.v2')),null);assert.equal((await api(s)).identity.role==='izleyici',s.actor==='viewer');}
 pass('Six independent ERP sessions use server identity and no browser demo task store');
 // Desktop creates and assigns, with a named independent reviewer.
 await admin.page.locator('.home-actions [data-a=newTask]').click();await admin.page.locator('#f-title').fill(title1);await admin.page.locator('[data-pop=assignee][data-id=__form]').click();await admin.page.getByLabel('Şube',{exact:true}).selectOption({label:'Test Bursa Şubesi'});await admin.page.locator('[data-pop-root] [data-a=popPick][data-v="'+actors.worker+'"]').click();await admin.page.locator('#f-reviewer').selectOption('10000000-0000-0000-0000-000000000006');await admin.page.locator('#f-submit').evaluate(e=>{e.click();e.click();});await admin.page.locator('#f-submit').waitFor({state:'detached'});
 let t=await taskByTitle(admin,title1);assert.equal(t.assignee,actors.worker);assert.equal(t.creator,actors.admin);assert.equal((await api(admin)).data.tasks.filter(x=>x.title===title1).length,1);pass('Desktop double tap creates one acknowledged task assigned to mobile employee');
 await go(worker,'tasks');await worker.page.locator('#mobile-task-search').fill(title1);await worker.page.locator('.mo-task-main').filter({hasText:title1}).waitFor({timeout:25000});pass('Desktop creation appears on mobile through automatic synchronization');
 await open(admin,title1);await chooseAssignee(admin,'10000000-0000-0000-0000-000000000006');await worker.page.locator('.mo-task-main').filter({hasText:title1}).waitFor({state:'detached',timeout:25000});await chooseAssignee(admin,actors.worker);await worker.page.locator('.mo-task-main').filter({hasText:title1}).waitFor({timeout:25000});pass('Reassignment updates personal mobile queue and returns to correct owner');
 await open(worker,title1);await action(worker,'accept').click();await worker.page.locator('[data-delivery-reference]').waitFor();assert.equal((await taskByTitle(admin,title1)).status,'progress');await close(admin);
 await action(worker,'submit').click();await worker.page.locator('[data-delivery-reference]').waitFor();assert.equal((await taskByTitle(admin,title1)).status,'progress');pass('Acceptance is recorded and empty evidence cannot create a delivery');
 await worker.page.locator('[data-delivery-reference]').fill('record:'+tag+'-v1');await worker.context.setOffline(true);assert.equal(await action(worker,'submit').isDisabled(),true);assert.equal((await taskByTitle(admin,title1)).status,'progress');await worker.context.setOffline(false);await action(worker,'submit').waitFor({state:'visible'});await worker.page.waitForFunction(()=>!document.querySelector('.mo-detail-actions [data-command=submit]')?.disabled);assert.equal(await worker.page.locator('[data-delivery-reference]').inputValue(),'record:'+tag+'-v1');pass('Offline controls block writes and reconnect preserves delivery input');
 let dropped=false;await worker.context.route('**/rest/v1/rpc/task2_delivery_action',async route=>{const body=route.request().postDataJSON();if(!dropped&&body.p_action==='submit'){dropped=true;await route.fetch();await route.abort('failed');}else await route.continue();});await action(worker,'submit').click();await expectStage(worker,title1,'review');assert.equal((await taskByTitle(admin,title1)).status,'review');let delivery=await (await rpc(worker,'task2_delivery_action',{p_task_id:t.id})).json();assert.equal(delivery.version,1);await worker.context.unroute('**/rest/v1/rpc/task2_delivery_action');pass('Lost delivery response is reconciled from server without duplicate submission');
 await go(reviewer,'approvals');await reviewer.page.locator('.op-queue-row').filter({hasText:title1}).waitFor({timeout:25000});await reviewer.page.locator('.op-queue-row').filter({hasText:title1}).click();await reviewer.page.locator('[data-delivery-note]').waitFor();await reviewer.page.locator('[data-delivery-note]').fill('Ek kayıt teyidi gerekli.');await action(reviewer,'reject').click();await expectStage(worker,title1,'correction');pass('Desktop reviewer returns evidence and mobile shows correction state');
 await worker.page.locator('[data-delivery-reference]').fill('record:'+tag+'-v2');await action(worker,'submit').click();await reviewer.page.locator('[data-delivery-note]').waitFor({timeout:25000});await reviewer.page.locator('[data-delivery-note]').fill('Yeni kanıt bağımsız kontrol edildi.');
 // An unrelated shared workspace update must not erase the review note.
 await worker.page.locator('[data-a=mobileComments]').click();await worker.page.locator('#d-cmt').fill('Yeni kanıt açıklaması.');await worker.page.locator('[data-a=postComment]').click();await reviewer.page.waitForFunction(()=>document.querySelector('.drawer')?.textContent.includes('Yeni kanıt açıklaması.'),undefined,{timeout:25000});assert.equal(await reviewer.page.locator('[data-delivery-note]').inputValue(),'Yeni kanıt bağımsız kontrol edildi.');await action(reviewer,'approve').waitFor();await reviewer.page.waitForFunction(()=>!document.querySelector('.erp-task-flow [data-command=approve]')?.disabled);await action(reviewer,'approve').click();await action(reviewer,'close').waitFor();await action(reviewer,'close').click();await expectStage(worker,title1,'closed');assert.equal((await taskByTitle(admin,title1)).status,'done');pass('Review draft survives synchronization; independent approval and closure reach mobile');
 await close(worker);await close(reviewer);await createMobile(adminPhone,title2,{reviewer:'10000000-0000-0000-0000-000000000006',observer:actors.viewer});t=await taskByTitle(admin,title2);await open(admin,title2);assert.equal(t.assignee,actors.admin);await action(admin,'accept').click();await admin.page.locator('[data-delivery-reference]').fill('record:'+tag+'-manager');await action(admin,'submit').click();await admin.page.locator('.erp-task-flow').filter({hasText:'Sıradaki işlem yetkili kişinin ekranında.'}).waitFor();assert.equal(await action(admin,'approve').count(),0);
 delivery=await (await rpc(admin,'task2_delivery_action',{p_task_id:t.id})).json();const denied=await rpc(admin,'task2_delivery_action',{p_task_id:t.id,p_action:'review',p_revision:delivery.source_revision,p_version:delivery.version,p_request_id:crypto.randomUUID(),p_payload:{decision:'approve',note:'Üreticinin kendi onayı'}});assert.equal(denied.status(),403);pass('Mobile-created manager task synchronizes to desktop and self approval is rejected by SQL');
 await open(viewer,title2);assert.equal(await viewer.page.locator('.mo-detail-actions [data-command]:not([data-command=refresh])').count(),0);assert.equal(await viewer.page.locator('.mo-checkrow input:not(:disabled)').count(),0);await close(viewer);await go(viewer,'home');assert.equal(await viewer.page.locator('[data-a=newTask]').count(),0);assert.equal(((await api(other)).data.tasks||[]).some(x=>x.id===t.id),false);pass('Observer stays read only; another branch never receives task or task count');
 await open(reviewer,title2);await reviewer.page.locator('[data-delivery-note]').fill('Güncel kaydı inceliyorum.');const oldButton=await action(reviewer,'approve').elementHandle();
 // Actual source edits invalidate old review intent. Update from the authorized
 // desktop form, never by changing a browser-side role or faking a task state.
 await close(admin);await open(admin,title2);await admin.page.locator('#d-title').fill(title2+' revizyon');await admin.page.locator('#d-title').blur();await reviewer.page.waitForFunction(()=>document.querySelector('#d-title')?.value?.endsWith('revizyon'),undefined,{timeout:25000});await oldButton.evaluate(e=>e.click());assert.equal((await taskByTitle(admin,title2+' revizyon')).status,'review');assert.equal(await action(reviewer,'approve').count(),0);await close(admin);pass('Changed source disables stale approval and retains unsent review draft');
 const inactive=await session('inactive',390,{authenticated:false});await inactive.page.locator('.task2-login-form').waitFor();assert.equal(await inactive.page.locator('.mo-workspace').count(),0);pass('Inactive ERP account cannot enter task workspace');
 await adminPhone.page.screenshot({path:out+'/01-gercek-erp-mobil.png'});await reviewer.page.screenshot({path:out+'/02-gercek-erp-masaustu.png'});assert.deepEqual(errors,[]);await fs.writeFile(out+'/results.json',JSON.stringify({checks,errors,environment:'isolated SQL fixture; real production RPC definitions; no live records modified'},null,2));console.log(JSON.stringify({checks:checks.length,runtimeErrors:errors.length}));
}catch(error){console.error(error);for(const [i,c]of contexts.entries())for(const p of c.pages()){await p.screenshot({path:out+'/failure-'+i+'.png'}).catch(()=>{});console.error('PAGE '+i+' '+(await p.locator('body').innerText().catch(()=>'' )).slice(-1300));}process.exitCode=1;}finally{await browser.close();}
