import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',args:['--no-sandbox']}),context=await browser.newContext({viewport:{width:1440,height:1000}}),page=await context.newPage(),errors=[],checks=[];
page.setDefaultTimeout(10000);page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:43975/isler/app/?demo=task';
const go=async route=>{await page.evaluate(r=>location.hash=r,route);await page.locator('.sitem.on[data-r="'+route+'"]').waitFor();};
const persona=async id=>{await page.locator('#demo-persona').selectOption(id);await go('home');};
const pass=s=>{checks.push(s);console.log('PASS '+s)};
try{
 await page.goto(base+'#home');await page.locator('.oh-hero').waitFor();
 for(const [id,role] of [['demo-worker','branch'],['demo-finance','department'],['demo-volkan','coordinator'],['demo-coord','executive'],['demo-viewer','employee'],['demo-yonetici','executive']]){await persona(id);assert.equal(await page.locator('[data-operating-role]').getAttribute('data-operating-role'),role);pass('G01 role '+id);}
 await page.locator('select[data-in=operatingProfile]').selectOption('administrator');assert.equal(await page.locator('[data-operating-role]').getAttribute('data-operating-role'),'administrator');await page.locator('select[data-in=operatingProfile]').selectOption('executive');pass('G01 explicit admin alternate');
 const expectedOpen=await page.evaluate(()=>{const d=JSON.parse(localStorage.getItem('ototr.isler.public-task-demo.v1')).data;return d.tasks.filter(t=>!t.archived&&t.status!=='done'&&!d.projects.find(p=>p.id===t.project)?.archived).length;});assert.equal(Number(await page.locator('.oh-stats .stat .v').first().innerText()),expectedOpen);pass('G06 exact operational counts on first frame');
 assert.equal(await page.locator('.home-actions [data-a=openTaskCommand]').isVisible(),false);await page.locator('.oh-create-menu>summary').click();assert.equal(await page.locator('.home-actions [data-a=openTaskCommand]').isVisible(),true);pass('G02 optional command is in menu');
 await go('tasks');assert.equal(await page.locator('[role=toolbar][aria-label="Görev filtreleri"]').count(),1);pass('G02 one filter toolbar');
 await go('organization');await page.locator('[data-org-operation-scope]').waitFor();pass('G06 org shares labelled scope');
 await go('home');await page.locator('.home-actions [data-a=newTask]').click();await page.locator('#f-title').fill('P0 kabul ve kanıt tarayıcı denemesi');
 // The create form starts assigned to its author.
 await page.locator('#f-submit').click();await page.locator('#f-submit').waitFor({state:'detached'});
 await go('tasks');await page.locator('[data-a=openTask]').filter({hasText:'P0 kabul ve kanıt tarayıcı denemesi'}).first().click();await page.locator('[data-lifecycle]').waitFor();
 await page.locator('[data-a=lifecycleAction][data-action=accept]').click();assert.ok((await page.locator('[data-lifecycle]').innerText()).includes('Çalışılıyor'));
 await page.locator('[data-in=lifecycleNote]').fill('İş sonucu kontrol edildi, güncel örnek belge açıklaması.');await page.locator('[data-a=lifecycleAction][data-action=submit]').click();assert.ok((await page.locator('[data-lifecycle]').innerText()).includes('Kapandı'));pass('G03 regular task accept evidence close');
 await page.locator('[data-a=closeDrawer]').click();await go('coordination');await page.getByRole('heading',{name:'Koordinasyon ve iş kabul kuyruğu'}).waitFor();await go('approvals');await page.getByRole('heading',{name:'Onay merkezi',exact:true}).waitFor();pass('G07 G08 queues render');
 await go('home');await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);pass('G01 mobile role home fits');
 await fs.mkdir('/workspace/work/operations-evidence',{recursive:true});await page.screenshot({path:'/workspace/work/operations-evidence/home-mobile.png',fullPage:true});assert.deepEqual(errors,[]);console.log(JSON.stringify({checks:checks.length,errors}));
}finally{await browser.close()}
