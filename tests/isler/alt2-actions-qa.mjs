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
const storage='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
const base='http://127.0.0.1:'+server.address().port+'/?demo=task';
const results=[],errors=[];
async function state(page){return page.evaluate(k=>JSON.parse(localStorage.getItem(k)).data,storage);}
async function persona(page,id){
 if((await state(page)).me!==id) {await page.locator('#demo-persona').selectOption(id);await page.waitForFunction(({k,id})=>JSON.parse(localStorage.getItem(k))?.data.me===id,{k:storage,id});}
 await page.evaluate(()=>location.hash='tasks');
 await page.locator('.th-head').waitFor();
}
async function open(page,id){
 await page.locator('.th-scope-select').selectOption('authorized',{force:true});
 await page.locator('.task-table tr[data-id='+JSON.stringify(id)+'] .task-title').click();
 await page.locator('.drawer').waitFor();
}
async function close(page){await page.locator('.drawer [data-a="closeDrawer"]').click();}
async function stage(page,id,stage){
 await page.waitForFunction(({k,id,stage})=>JSON.parse(localStorage.getItem(k))?.data.tasks.find(t=>t.id===id)?.lifecycle?.stage===stage,{k:storage,id,stage});
}
async function act(page,action,note){
 const drawer=page.locator('.drawer');
 if(note)await drawer.locator('[data-in="lifecycleNote"]').fill(note);
 await drawer.locator('[data-a="lifecycleAction"][data-action='+JSON.stringify(action)+']').click();
}
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});
 page.setDefaultTimeout(6000);page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'#tasks');await page.locator('#demo-persona').waitFor();
 const people=(await state(page)).members.filter(m=>m.status==='active');
 for(const person of people){
  let id;
  try {
   await persona(page,person.id);
   if(person.role==='Guest') {
    assert.equal(await page.locator('#main-content [data-a="newTask"]:visible').count(),0);
    results.push({role:person.title,id:person.id,status:'PASS',test:'Read-only'});
    continue;
   }
   const title='QA ROLE '+person.id;
   await page.locator('#main-content [data-a="newTask"]:visible').first().click();
   await page.locator('#f-title').fill(title);
   await page.locator('#f-submit').click();
   try {await page.locator('.task-form').waitFor({state:'hidden',timeout:2500});}
   catch(e){throw Error('Create failed: '+await page.locator('#toasts').innerText());}
   const created=(await state(page)).tasks.find(t=>t.title===title);
   assert.ok(created);
   id=created.id;assert.equal(created.assignee,person.id);assert.equal(created.creator,person.id);
   await open(page,id);
   const drawer=page.locator('.drawer');
   if(!await drawer.locator('[data-action="accept"]').count()){
     const configure=drawer.locator('form[data-submit="lifecycleConfigure"]');
     await configure.locator('xpath=..').locator('summary').click();
     const reviewer=configure.locator('select[name="reviewer"]');
     const options=await reviewer.locator('option').evaluateAll(x=>x.map(o=>o.value).filter(Boolean));
     const candidate=options.includes('demo-yonetici')?'demo-yonetici':options[0];
     assert.ok(candidate,'Independent reviewer missing');
     await reviewer.selectOption(candidate);
     await configure.locator('button[type=submit]').click();
   }
   await act(page,'accept');await stage(page,id,'working');
   await act(page,'submit','Sentetik görev sonucu, kontrol ve teslim kanıtı.');
   const after=(await state(page)).tasks.find(t=>t.id===id);
   if(after.lifecycle.stage==='review'){
     assert.equal(await drawer.locator('[data-action="approve"]').count(),0);
     await close(page);await persona(page,after.reviewerId);await open(page,id);
     await act(page,'approve','Bağımsız yönetici incelemesi tamamlandı.');
     await stage(page,id,'closed');
   }else assert.equal(after.lifecycle.stage,'closed');
   await close(page);
   results.push({role:person.title,id:person.id,status:'PASS',test:'Create, accept, submit, close'});
   console.log(person.title+' '+person.id+' PASS');
  }catch(e){results.push({role:person.title,id:person.id,status:'FAIL',test:'Create, accept, submit, close',error:String(e.message).slice(0,500)});
   console.log(person.title+' '+person.id+' FAIL '+String(e.message).slice(0,180));
   if(await page.locator('.task-form').count())await page.locator('.modal [data-a="closeModal"]').first().click().catch(()=>{});
   if(await page.locator('.drawer').count())await close(page).catch(()=>{});
  }
 }
 console.log(JSON.stringify({results,errors},null,2));
 if(process.env.ALT2_ACTION_REPORT)await fs.writeFile(process.env.ALT2_ACTION_REPORT,JSON.stringify({results,errors},null,2));
 if(results.some(r=>r.status==='FAIL')||errors.length)process.exitCode=1;
}finally{await browser.close();server.close();}
