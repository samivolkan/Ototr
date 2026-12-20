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
  const file=path.resolve(root,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
  if(!file.startsWith(root)){res.writeHead(403).end();return;}
  try {res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream'});res.end(await fs.readFile(file));}
  catch {res.writeHead(404).end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const browser=await chromium.launch({channel:process.platform==='win32'?'msedge':undefined,headless:true});
const url='http://127.0.0.1:'+server.address().port+'/?demo=task';
const errors=[];
async function measure(page,selector,container) {
  return page.evaluate(({selector,container})=>{
    const list=[...document.querySelectorAll(selector)].filter(e=>e.getBoundingClientRect().height>0);
    const rects=list.map(e=>e.getBoundingClientRect());
    const bounds=document.querySelector(container).getBoundingClientRect();
    return {count:list.length,height:Math.round(rects[0].height),visible:rects.filter(r=>r.top>=bounds.top-1&&r.bottom<=Math.min(bounds.bottom,innerHeight)+1).length,top:Math.round(rects[0].top)};
  },{selector,container});
}
async function compare(page,selector,container) {
  const style=page.locator('link[href="./compact-density.css"]');
  await style.evaluate(el=>el.sheet.disabled=true);
  const before=await measure(page,selector,container);
  await style.evaluate(el=>el.sheet.disabled=false);
  const after=await measure(page,selector,container);
  assert.equal(after.count,before.count);
  assert.ok(after.height<before.height,JSON.stringify({selector,before,after}));
  assert.ok(after.visible>=before.visible,JSON.stringify({selector,before,after}));
  return {before,after};
}
try {
  const page=await browser.newPage({viewport:{width:1440,height:768},locale:'tr-TR',reducedMotion:'reduce'});
  page.on('pageerror',error=>errors.push(error.message));
  await page.goto(url+'#tasks');
  await page.locator('.task-table tbody tr[data-id]').first().waitFor();
  const table=await compare(page,'.task-table tbody tr[data-id]','.tbl-wrap');
  assert.ok(table.after.visible>table.before.visible);
  assert.ok(table.after.height<=44);
  if(process.env.ALT2_DENSITY_SCREENSHOT)await page.screenshot({path:process.env.ALT2_DENSITY_SCREENSHOT,animations:'disabled'});
    const search=page.locator('.th-search input[type="search"]');
  await search.fill('Haftalık');
  await page.waitForFunction(()=>document.querySelectorAll('.task-table tbody tr[data-id]').length===3);
  await search.fill('');
  await page.waitForFunction(()=>document.querySelectorAll('.task-table tbody tr[data-id]').length===9);
  await page.locator('.task-table .task-title').first().click();
  await page.locator('.drawer').waitFor();
  await page.keyboard.press('Escape');
  await page.goto(url+'#home');
  await page.locator('.oh-task').first().waitFor();
  const home=await compare(page,'.oh-task','#main-content');
  await page.goto(url+'#coordination');
  await page.locator('.op-queue-row').first().waitFor();
  const queue=await compare(page,'.op-queue-row','#main-content');
  await page.goto(url+'#projects');
  await page.locator('.pcard').first().waitFor();
  const projects=await compare(page,'.pcard','#main-content');
  const populatedProject=await page.evaluate(()=>JSON.parse(localStorage.getItem('ototr.alt2.feffb11.ototr.isler.public-task-demo.v1')).data.tasks.find(task=>!task.archived).project);
  await page.locator('.pcard[data-id='+JSON.stringify(populatedProject)+']').click();
  await page.locator('#main-content button[data-tab="board"]').click();
  await page.locator('.kcard').first().waitFor();
  const board=await compare(page,'.kcard','#main-content');
  await page.locator('.kcard').first().click();
  await page.locator('.drawer').waitFor();
  await page.keyboard.press('Escape');
  await page.locator('#main-content button[data-tab="list"]').click();
  await page.locator('.trow').first().waitFor();
  const list=await compare(page,'.trow','#main-content');
  await page.locator('.trow [data-a="openTask"]').first().click();
  await page.locator('.drawer').waitFor();
  const mobile=await browser.newPage({viewport:{width:390,height:844},locale:'tr-TR',isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  mobile.on('pageerror',error=>errors.push(error.message));
  await mobile.goto(url+'#tasks');
  await mobile.locator('.mo-task').first().waitFor();
  const touch=await compare(mobile,'.mo-task','.mo-content');
  assert.ok(await mobile.locator('.mo-task-main').first().evaluate(e=>e.getBoundingClientRect().height>=44));
  await mobile.locator('.mo-task-main').first().click();
  assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  assert.deepEqual(errors,[]);
    const loadPage=await browser.newPage({viewport:{width:1440,height:768},locale:'tr-TR',reducedMotion:'reduce'});
  await loadPage.goto(url+'#tasks');
  await loadPage.locator('.task-table tbody tr[data-id]').first().waitFor();
  await loadPage.evaluate(()=>{
    const key='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
    const state=JSON.parse(localStorage.getItem(key));
    const sample=state.data.tasks[0];
    for(let index=0;index<24;index++) {
      const task=structuredClone(sample);
      task.id='density-qa-'+index;
      task.key='QA-'+(index+1);
      task.title='Yoğunluk denemesi '+(index+1);
      state.data.tasks.push(task);
    }
    localStorage.setItem(key,JSON.stringify(state));
  });
  await loadPage.reload();
  await loadPage.waitForFunction(()=>document.querySelectorAll('.task-table tbody tr[data-id]').length>20);
  const workload=await compare(loadPage,'.task-table tbody tr[data-id]','.tbl-wrap');
  assert.ok(workload.after.visible>=workload.before.visible+3,JSON.stringify(workload));
  await loadPage.close();
  console.log(JSON.stringify({table,home,queue,projects,board,list,mobile:touch,workload,errors},null,2));
} finally {await browser.close();server.close();}
