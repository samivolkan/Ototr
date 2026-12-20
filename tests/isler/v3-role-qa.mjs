import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {scopedTasks} from '../../isler/gr8r/src/features/operations-context.mjs';
import {mayReadTask} from '../../isler/gr8r/src/core/task-permissions.mjs';
import {lifecycleActions} from '../../isler/gr8r/src/features/task-lifecycle.mjs';

const root=fileURLToPath(new URL('../../isler/',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.json':'application/json'};
const server=http.createServer(async(req,res)=>{
 const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
 const file=path.resolve(root,'.'+name+(name.endsWith('/')?'index.html':''));
 if(!file.startsWith(root)){res.writeHead(403).end();return;}
 try{const contents=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(contents);}
 catch{if(!res.headersSent)res.writeHead(404).end();else res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true});
const url='http://127.0.0.1:'+server.address().port+'/v3/?demo=task';
const storage='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
const errors=[],network=[],results=[];
const desktopRoutes=['home','inbox','mytasks','favorites','notifications','overview','projects','tasks','coordination','approvals','pilot','reports','rules','drafts','calendar','timeline','organization','agent-center','activity','archive','settings'];
const mobileRoutes=['home','tasks','projects','reports','mytasks','coordination','approvals','pilot','rules','drafts','calendar','timeline','organization','agent-center','notifications','settings'];

async function state(page){return page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storage);}
async function role(page,id){
 await page.locator('#demo-persona').selectOption(id);
 await page.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key))?.data.me===id,{key:storage,id});
}
async function goto(page,route,mobile=false){
 await page.evaluate(route=>location.hash=route,route);
 await page.waitForFunction(({route,mobile})=>document.querySelector('#main-content')?.dataset.keep?.startsWith((mobile?'mobile:':'c:')+route+':'),{route,mobile});
}
function observe(page){page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/supabase\.co|\/api\/|\/functions\/v1\//.test(r.url()))network.push(r.url());});page.setDefaultTimeout(4000);}
async function test(person,name,fn){try{await fn();results.push({role:person.id,test:name,status:'PASS'});}catch(e){results.push({role:person.id,test:name,status:'FAIL',error:String(e.message).slice(0,450)});}}
async function assertNoError(page){assert.equal(await page.locator('#main-content .fullstate').filter({hasText:/ERROR 404|Something went wrong|Bir şeyler ters/}).count(),0);}
async function inspectDesktopTask(page,person,id){
 await page.locator('.task-table tr[data-id='+JSON.stringify(id)+'] .task-title').click();
 const drawer=page.locator('.drawer');await drawer.waitFor();
 assert.equal(await drawer.locator('.alt2-task-fields > .alt2-primary-field').count(),4);
 const data=(await state(page)).data,t=data.tasks.find(t=>t.id===id),p=data.projects.find(p=>p.id===t.project);
 assert.ok(mayReadTask(t,p,person));
 const actual=await drawer.locator('[data-a="lifecycleAction"]').evaluateAll(nodes=>[...new Set(nodes.map(n=>n.dataset.action))].sort());
 assert.deepEqual(actual,[...lifecycleActions(data,t,person.id)].sort());
 await drawer.locator('[data-a="closeDrawer"]').click();
}
async function verifyTable(page,person){
 const packet=await state(page);
 const scope=await page.locator('.th-scope-select').inputValue();
 const period=await page.locator('.th-period-select').inputValue();
 const pref=packet.views.operating?.[person.id]||{};
 const expected=scopedTasks(packet.data,person.id,{...pref,scope,period}).map(t=>t.id).sort();
 const rows=await page.locator('.task-table tbody tr[data-id]').evaluateAll(rows=>rows.map(r=>r.dataset.id).sort());
 assert.deepEqual(rows,expected);
 return rows;
}
try{
 const desktop=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});observe(desktop);
 await desktop.goto(url+'#tasks');await desktop.locator('#demo-persona').waitFor();
 const people=(await state(desktop)).data.members.filter(m=>m.status==='active');
 console.log('Desktop and mobile accounts: '+people.length);
 for(const person of people){
  await role(desktop,person.id);
  for(const route of desktopRoutes)await test(person,'desktop route '+route,async()=>{
   await goto(desktop,route);await assertNoError(desktop);
   assert.equal(await desktop.locator('.topbar #demo-persona').count(),1);
   assert.ok(await desktop.locator('.topbar').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  });
  await goto(desktop,'tasks');
  const scopes=await desktop.locator('.th-scope-select option').evaluateAll(x=>x.map(o=>o.value));
  for(const scope of scopes)await test(person,'desktop scope '+scope,async()=>{
   await desktop.locator('.th-scope-select').selectOption(scope,{force:true});
   await desktop.waitForFunction(scope=>document.querySelector('.th-scope-select')?.value===scope,scope);
   await verifyTable(desktop,person);
  });
  await desktop.locator('.th-scope-select').selectOption('authorized',{force:true});
  const rows=await verifyTable(desktop,person);
  for(const id of rows)await test(person,'desktop task '+id,async()=>{await inspectDesktopTask(desktop,person,id);});
  const views=await desktop.locator('.th-view-select option').evaluateAll(x=>x.map(o=>o.value));
  for(const view of views)await test(person,'desktop view '+view,async()=>{
   await desktop.locator('.th-view-select').selectOption(view,{force:true});
   await desktop.waitForFunction(view=>document.querySelector('.th-view-select')?.value===view,view);
   await assertNoError(desktop);
   if(person.role==='Guest') assert.equal(await desktop.locator('#main-content [data-a="newTask"]:visible,#main-content [data-a="startComposer"]:visible').count(),0);
  });
  await desktop.locator('.th-view-select').selectOption('table',{force:true});
  if(person.role==='Guest')await test(person,'desktop guest create denied',async()=>{
   assert.equal(await desktop.locator('#main-content [data-a="newTask"]:visible,#main-content [data-a="startComposer"]:visible').count(),0);
  });
  console.log('Desktop '+person.title+' '+results.filter(r=>r.role===person.id&&r.status==='PASS').length+' passed, '+results.filter(r=>r.role===person.id&&r.status==='FAIL').length+' failed');
 }
 await desktop.close();

 const mobile=await browser.newPage({viewport:{width:390,height:844},locale:'tr-TR',isMobile:true,hasTouch:true,reducedMotion:'reduce'});observe(mobile);
 await mobile.goto(url+'#home');await mobile.locator('#demo-persona').waitFor();
 for(const person of people){
  await role(mobile,person.id);
  for(const route of mobileRoutes)await test(person,'mobile route '+route,async()=>{
   await goto(mobile,route,true);await assertNoError(mobile);
   assert.equal(await mobile.locator('.mo-header #demo-persona').count(),1);
   assert.ok(await mobile.locator('.mo-brandbar').first().evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  });
  await goto(mobile,'tasks',true);
  const count=await mobile.locator('.mo-task-main').count();
  if(count)await test(person,'mobile task detail',async()=>{
   await mobile.locator('.mo-task-main').first().click();
   const drawer=mobile.locator('.mo-drawer');await drawer.waitFor();
   assert.equal(await drawer.locator('.alt2-mobile-fields > div').count(),4);
   await drawer.locator('[data-a="closeDrawer"]').click();
  });
  if(person.role==='Guest')await test(person,'mobile guest create denied',async()=>assert.equal(await mobile.locator('.mo-fab').count(),0));
  console.log('Mobile '+person.title+' complete');
 }
 await mobile.close();
 const failed=results.filter(r=>r.status==='FAIL');
 const counts={roles:people.length,checks:results.length,passed:results.length-failed.length,failed:failed.length,errors,network,failures:failed};
 console.log(JSON.stringify(counts,null,2));
 if(process.env.ALT2_QA_REPORT)await fs.writeFile(process.env.ALT2_QA_REPORT,JSON.stringify({counts,results},null,2));
 if(failed.length||errors.length||network.length)process.exitCode=1;
}finally{await browser.close();server.close();}
