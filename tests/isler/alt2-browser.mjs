import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {chromium} from 'playwright';
const origin=process.env.ALT2_TEST_ORIGIN||'http://127.0.0.1:44114';
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('Reference tests require loopback.');
const root='/workspace/work/hr-directory-alt2';await fs.mkdir(root,{recursive:true});
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']}),errors=[],requests=[],checks=[];
const context=await browser.newContext({viewport:{width:1440,height:960},locale:'tr-TR',reducedMotion:'reduce'});
await context.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
const p=await context.newPage();p.setDefaultTimeout(15000);p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&m.text().includes('RangeError'))errors.push(m.text());});p.on('request',r=>{if(/supabase\.co|\/api\/|\/functions\/v1\//.test(r.url()))requests.push(r.url());});
const pass=s=>{checks.push(s);console.log('PASS '+s);};
try{
 await p.goto(origin+'/isler/alt2/');await p.locator('.pcard').first().waitFor();assert.equal(new URL(p.url()).searchParams.get('demo'),'task');assert.equal(new URL(p.url()).hash,'#projects');
 assert.equal(await p.evaluate(()=>document.documentElement.hasAttribute('data-task2-alt2')),true);pass('Alt 2 opens the pinned project design as a demo even without query parameters');
 await p.evaluate(()=>localStorage.setItem('ototr.isler.public-task-demo.v1','protected-current-demo'));
 await p.locator('.pcard').first().click();await p.locator('[data-a=newTask]').first().click();await p.locator('#f-title').fill('Alt 2 bağımsız örnek görevi');await p.locator('#f-submit').click();await p.waitForFunction(()=>localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')?.includes('Alt 2 bağımsız örnek görevi'));
 assert.equal(await p.evaluate(()=>localStorage.getItem('ototr.isler.public-task-demo.v1')),'protected-current-demo');pass('Reference task creation saves only in the Alt 2 store and leaves current demo data untouched');
 await p.reload();await p.locator('#main-content').waitFor();assert.ok(await p.evaluate(()=>JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')).data.tasks.some(t=>t.title==='Alt 2 bağımsız örnek görevi')));pass('Alt 2 reference edits survive reload independently');
 await p.evaluate(()=>location.hash='organization');await p.locator('.og-card').first().waitFor();await p.screenshot({path:root+'/alt2-organization.png'});await p.evaluate(()=>location.hash='projects');await p.locator('.pcard').first().waitFor();await p.screenshot({path:root+'/alt2-projects.png'});pass('Historical organization and project screens remain reachable without current mobile redesign');
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);pass('Reference emits no live API requests or JavaScript errors');
 const currentContext=await browser.newContext({viewport:{width:1440,height:960},locale:'tr-TR',reducedMotion:'reduce'});
 await currentContext.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));
 const current=await currentContext.newPage();current.on('pageerror',e=>errors.push(e.message));
 await current.goto(origin+'/isler/app/?demo=task#projects');await current.locator('.pcard').first().waitFor();assert.doesNotMatch(await current.locator('#main-content').innerText(),/NaN|undefined|Invalid time|Recently/);pass('Current desktop project cards render ERP-style activity timestamps without crashing');
 await current.evaluate(()=>{const key='ototr.isler.public-task-demo.v1',state=JSON.parse(localStorage.getItem(key));state.data.projects[0].last=30;state.data.projects[1].last=null;localStorage.setItem(key,JSON.stringify(state));});
 await current.reload();await current.locator('.pcard').first().waitFor();assert.doesNotMatch(await current.locator('#main-content').innerText(),/NaN|undefined|Invalid time|Recently/);pass('Current desktop projects also tolerate legacy elapsed minutes and missing activity values');await currentContext.close();assert.deepEqual(errors,[]);
 await fs.writeFile(root+'/results.json',JSON.stringify({checks,errors,liveRequests:requests},null,2));console.log(JSON.stringify({checks:checks.length,errors}));
}catch(error){await p.screenshot({path:root+'/failed.png'}).catch(()=>{});console.error(error);process.exitCode=1;}finally{await browser.close();}
