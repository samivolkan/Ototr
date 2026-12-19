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
const url='http://127.0.0.1:'+server.address().port+'/?demo=task#tasks';
const errors=[];
const key='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';

try{
 const p=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});
 await p.goto(url);await p.locator('#demo-persona').waitFor();await p.locator('#demo-persona').selectOption('demo-viewer');await p.evaluate(()=>location.hash='tasks');await p.locator('.th-head').waitFor();
 const before=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).data.tasks.length,key);
 for(const mode of ['table','list','due','board','calendar','gantt']){
  await p.locator('.th-view-select').selectOption(mode,{force:true});await p.waitForFunction(mode=>document.querySelector('.th-view-select').value===mode,mode);
  const actions=await p.locator('#main-content [data-a="newTask"],#main-content [data-a="startComposer"]').evaluateAll(els=>els.filter(x=>x.getBoundingClientRect().height>0).map(x=>[x.dataset.a,x.innerText,x.dataset.gb]));
  assert.equal(actions.length,0,mode); console.log(mode+' no creation controls');
  const composer=p.locator('#main-content [data-a="startComposer"]:visible').first();
  if(await composer.count()){
    await composer.click();await p.locator('#composer-in').fill('QA guest unauthorized '+mode);await p.locator('#composer-in').press('Enter');
    const after=await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).data.tasks.length,key);
    console.log('guest composer result',mode,before,after,await p.locator('#toasts').innerText());
    await p.keyboard.press('Escape');
  }
 }
 await p.evaluate(()=>location.hash='projects');await p.locator('.pcard').first().click();await p.locator('.board').waitFor();
 const add=p.locator('.board [data-a="startComposer"]:visible').first();
 assert.equal(await add.count(),0); console.log('guest project composer hidden');
 if(await add.count()){
   await add.click();await p.locator('#composer-in').fill('QA guest project unauthorized');await p.locator('#composer-in').press('Enter');
   await p.waitForTimeout(250);
   console.log('guest project result',before,await p.evaluate(key=>JSON.parse(localStorage.getItem(key)).data.tasks.length,key),await p.locator('#toasts').innerText());
 }
}finally{await browser.close();server.close();}
