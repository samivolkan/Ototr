import assert from 'node:assert/strict';import fs from 'node:fs/promises';import {chromium} from 'playwright';import {TASK_TEST_ROSTER} from './task-user-roster.mjs';
const origin=process.env.MOBILE_ERP_USERS_ORIGIN||'http://127.0.0.1:43988';if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin))throw Error('Only the isolated roster server is allowed.');
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']}),checks=[],errors=[],stamp=Date.now();
try{
 for(const person of TASK_TEST_ROSTER){
  const ctx=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'tr-TR',reducedMotion:'reduce'});await ctx.route('https://fonts.googleapis.com/**',r=>r.fulfill({contentType:'text/css',body:''}));const p=await ctx.newPage();p.setDefaultTimeout(18000);p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/isler/app/');await p.locator('input[name=email]').fill(person.actor+'@example.invalid');await p.locator('input[name=password]').fill('local-test-only');await p.locator('button[type=submit]').click();await p.locator('.mo-day').waitFor();
  const data=async()=>{const r=await p.request.get(origin+'/api/workspace',{headers:{Authorization:'Bearer '+person.actor,'X-Kokpit-Request':'1'}});assert.equal(r.status(),200);return r.json();};
  let packet=await data();assert.equal(packet.identity.id,person.id);assert.equal(await p.evaluate(()=>localStorage.getItem('gr8r.v2')),null);
  const title='ROL-'+stamp+' '+person.role+' '+person.index;
  if(packet.identity.role==='izleyici'){assert.equal(await p.locator('[data-a=newTask]').count(),0);checks.push({actor:person.actor,role:person.role,result:'read only as server identity'});await ctx.close();continue;}
  await p.locator('.mo-day [data-a=newTask]').click();await p.locator('#f-title').fill(title);await p.locator('#mobile-wizard-next').click();assert.equal(await p.locator('select[name=assignee]').inputValue(),person.id);await p.locator('#mobile-wizard-next').click();await p.locator('#f-submit').click();await p.locator('.mo-wizard').waitFor({state:'detached'});
  await p.locator('.mo-nav [data-r=tasks]').click();await p.locator('#mobile-task-search').fill(title);await p.locator('.mo-task-main').filter({hasText:title}).click();await p.locator('.mo-detail-actions [data-command=accept]').click();await p.locator('[data-delivery-reference]').fill('record:role-'+person.actor+'-'+stamp);await p.locator('.mo-detail-actions [data-command=submit]').click();await p.waitForFunction(()=>document.querySelector('.mo-status')?.classList.contains('review'));
  packet=await data();const t=packet.data.tasks.find(t=>t.title===title);assert.equal(t.status,'review');assert.equal(t.assignee,person.id);assert.equal(t.creator,person.id);assert.equal(await p.locator('.mo-detail-actions [data-command=approve]').count(),0);await p.reload();await p.locator('#mobile-task-search').fill(title);await p.locator('.mo-task-main').filter({hasText:title}).waitFor();
  checks.push({actor:person.actor,role:person.role,scope:person.branch||'hq',result:'login → own create → acceptance → evidence delivery → no self approval → reload'});console.log('PASS '+person.actor+' '+person.role);await ctx.close();
 }
 assert.deepEqual(errors,[]);await fs.mkdir('/workspace/work/erp-mobile-evidence',{recursive:true});await fs.writeFile('/workspace/work/erp-mobile-evidence/users-results.json',JSON.stringify({checks,errors},null,2));console.log(JSON.stringify({accounts:checks.length,errors}));
}catch(error){console.error(error);process.exitCode=1;}finally{await browser.close();}
