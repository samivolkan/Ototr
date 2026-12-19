import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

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
const errors=[];
const managers=new Set(['demo-yonetici','demo-coord','demo-volkan','demo-franchise','demo-finance','demo-hr','demo-reviews','demo-sales','demo-marketing','demo-worker','demo-nilufer','demo-osmangazi','demo-gebze']);
const readState=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)).data,storage);
const go=async(page,route)=>{await page.evaluate(route=>location.hash=route,route);await page.waitForFunction(route=>document.querySelector('#main-content')?.dataset.keep?.split(':')[1]===route,route);};
try {
 for(const mobile of [false,true]) {
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
  page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(5000);
  await page.goto(url+'#home');await page.locator('#demo-persona').waitFor();
  const people=(await readState(page)).members.filter(p=>p.status==='active');
  for(const person of people) {
   await page.locator('#demo-persona').selectOption(person.id);
   await page.waitForFunction(({storage,id})=>JSON.parse(localStorage.getItem(storage)).data.me===id,{storage,id:person.id});
   if(mobile) await page.locator('.mo-nav [data-a=mobileMenu]').click();
   const items=page.locator(mobile?'.mo-menu-items [data-r]:visible':'.side .sitem[data-r]:visible');
   const routes=await items.evaluateAll(nodes=>nodes.map(n=>n.dataset.r));
   for(const route of ['reports','drafts','activity'])assert.ok(!routes.includes(route),`${person.id} ${route}`);
   for(const route of ['coordination','approvals','organization','agent-center','pilot','timeline'])assert.equal(routes.includes(route),managers.has(person.id),`${person.id} ${route}`);
   assert.equal(routes.includes('rules'),['Owner','Admin'].includes(person.role),person.id+' rules');
   if(mobile) {
    assert.equal(await page.locator('.mo-nav [data-alt2-overview]').getAttribute('data-r'),managers.has(person.id)?'overview':'mytasks');
    await page.locator('button[data-a=mobileCloseSheet]').click();
   } else assert.equal(routes.includes('overview'),managers.has(person.id));
   console.log(`${mobile?'Mobile':'Desktop'} ${person.id}: PASS`);
  }
  await page.locator('#demo-persona').selectOption('demo-yonetici');
  await go(page,'overview');
  await page.locator('.alt2-section-nav [data-r=reports]').click();
  await page.waitForFunction(()=>document.querySelector('#main-content')?.dataset.keep?.split(':')[1]==='reports');
  await page.locator('.alt2-section-nav [data-alt2-pilot=workload]').click();
  await page.locator('[data-submit=saveTaskCapacity]').waitFor();
  assert.equal(await page.locator('[data-submit=createBranchRoutine]').isVisible(),false);
  await page.locator('.alt2-section-nav [data-alt2-pilot=templates]').click();
  await page.locator('[data-submit=createBranchRoutine]').waitFor();
  assert.equal(await page.locator('[data-submit=saveTaskCapacity]').isVisible(),false);
  await go(page,'home');
  await page.locator(mobile?'.mo-day [data-a=newTask]':'#main-content [data-a=newTask]').first().click();
  await page.locator('[data-alt2-drafts]').click();
  await page.waitForFunction(()=>document.querySelector('#main-content')?.dataset.keep?.split(':')[1]==='drafts');
  console.log(`${mobile?'Mobile':'Desktop'} grouped pages and drafts: PASS`);
  await page.close();
 }
 assert.deepEqual(errors,[]);
}finally{await browser.close();server.close();}
