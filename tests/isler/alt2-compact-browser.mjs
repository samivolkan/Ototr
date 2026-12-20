import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root=fileURLToPath(new URL('../../isler/alt2/',import.meta.url));
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.svg':'image/svg+xml'};
const server=http.createServer(async(req,res)=>{
  const pathname=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
  const file=path.resolve(root, '.'+pathname+(pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(root)) {res.writeHead(403).end();return;}
  try {res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(await fs.readFile(file));}
  catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true});
const url='http://127.0.0.1:'+server.address().port+'/?demo=task';
const errors=[];
try {
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});
 page.on('pageerror',error=>errors.push(error.message));
 await page.goto(url+'#home');
 await page.locator('.topbar #demo-persona').waitFor();
 async function compact(route) {
   await page.evaluate(hash=>location.hash=hash,route);
   await page.waitForFunction(route=>document.querySelector('#main-content')?.dataset.keep?.startsWith('c:'+route+':'),route);
   await page.locator('.topbar #demo-persona').waitFor();
   await page.waitForFunction(()=>document.querySelector('.topbar .op-connection'));
   const geometry=await page.evaluate(()=>{
     const bar=document.querySelector('.topbar').getBoundingClientRect();
     const persona=document.querySelector('#demo-persona').getBoundingClientRect();
     const search=document.querySelector('.topsearch').getBoundingClientRect();
     const content=document.querySelector('#main-content').getBoundingClientRect();
     return {height:bar.height,personaY:persona.y,searchY:search.y,personaX:persona.x,searchRight:search.right,gap:content.top-bar.bottom,overflow:document.querySelector('.topbar').scrollWidth>document.querySelector('.topbar').clientWidth+1};
   });
   assert.ok(geometry.height<=44,route);
   assert.ok(Math.abs(geometry.personaY-geometry.searchY)<=5,route);
   assert.ok(geometry.personaX>=geometry.searchRight-1,route);
   assert.ok(geometry.gap<=2,route);
   assert.equal(geometry.overflow,false,route);
 }
 for(const route of ['home','projects','tasks','mytasks','coordination','approvals','pilot','reports','rules','drafts','calendar','timeline','organization','agent-center','settings','inbox','favorites','notifications','overview','members','teams','activity','system','states','archive']) await compact(route);
 await compact('home');
 const hero=await page.locator('.oh-hero').boundingBox(),stats=await page.locator('.oh-stats').boundingBox();
 assert.ok(hero.height<100); assert.ok(stats.height<240); assert.ok(await page.locator(".oh-stats .stat").evaluateAll(cards=>cards.every(card=>card.getBoundingClientRect().height<100)));
 const selector=page.locator('#demo-persona');
 const original=await selector.inputValue();
 const alternatives=await selector.locator('option').evaluateAll(options=>options.map(o=>o.value));
 const next=alternatives.find(value=>value!==original);
 assert.ok(next);
 await selector.selectOption(next);
 await page.waitForFunction(value=>document.querySelector('#demo-persona')?.value===value && JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')).data.me===value,next);
 await page.locator('[data-a=demoReturn]').click();
 await page.waitForFunction(value=>document.querySelector('#demo-persona')?.value===value && JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')).data.me===value,original);
 await page.locator('.topsearch').click();
 await page.locator('.palette').waitFor();
 await page.keyboard.press('Escape');
 if(process.env.ALT2_SCREENSHOT) { await compact('home'); await page.locator('.oh-hero').waitFor(); await page.locator('.oh-stats .stat').first().waitFor(); await page.screenshot({path:process.env.ALT2_SCREENSHOT,fullPage:false,animations:'disabled'}); }
 console.log('Desktop: 25 screens; single header, role switch, return and search verified; hero '+hero.height+'px, stats '+stats.height+'px.');
  for (const width of [1280,1100,1024]) {
   await page.setViewportSize({width,height:900});
   await compact('rules');
 }
 await page.setViewportSize({width:390,height:844});
 await page.goto(url+'#home');
 await page.locator('.mo-header').waitFor();
 const mobile=await page.locator('.mo-header').boundingBox();
  await page.locator('.mo-brandbar #demo-persona').waitFor();
 await page.locator('.alt2-mobile-search').click();
 await page.locator('.palette').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('.mo-brandbar #demo-persona').selectOption(next);
 await page.waitForFunction(value=>document.querySelector('#demo-persona')?.value===value && JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')).data.me===value,next);
 await page.locator('.mo-brandbar #demo-persona').selectOption(original);
 await page.waitForFunction(value=>document.querySelector('#demo-persona')?.value===value && JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')).data.me===value,original);
 assert.ok(mobile.height<96);
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
 assert.equal(await page.locator('.mo-brandbar').evaluate(el=>el.scrollWidth>el.clientWidth+1),false);
 const freshMobile=await browser.newPage({viewport:{width:390,height:844},locale:'tr-TR'});
 await freshMobile.goto(url+'#home');
 await freshMobile.locator('.mo-brandbar #demo-persona').waitFor();
 assert.deepEqual(errors,[]);
 console.log('Mobile: responsive view, no horizontal overflow or JavaScript errors.');
} finally {await browser.close();server.close();}
