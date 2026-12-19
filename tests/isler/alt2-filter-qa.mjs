import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {scopedTasks} from '../../isler/gr8r/src/features/operations-context.mjs';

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
const base='http://127.0.0.1:'+server.address().port+'/?demo=task#tasks';
const storage='ototr.alt2.feffb11.ototr.isler.public-task-demo.v1';
const results=[],errors=[];
const report=()=>{const fail=results.filter(r=>r.status==='FAIL');return {checks:results.length,passed:results.length-fail.length,failed:fail.length,failures:fail,errors};};
async function state(page){return page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storage);}
async function check(person,label,fn){try{await fn();results.push({role:person.id,test:label,status:'PASS'});}catch(e){results.push({role:person.id,test:label,status:'FAIL',error:String(e.message).slice(0,400)});}}
async function rows(page){return page.locator('.task-table tbody tr[data-id]').evaluateAll(els=>els.map(r=>r.dataset.id).sort());}
async function menu(page,field){await page.locator('.th-filterbar [data-a="hubMenu"][data-k='+JSON.stringify(field)+']').click();await page.locator('[data-pop-root] [data-a="hubPick"]').first().waitFor();}
async function choose(page,field,value){await menu(page,field);await page.locator('[data-pop-root] [data-a="hubPick"][data-v='+JSON.stringify(value)+']').click();}
try{
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});
 page.setDefaultTimeout(4000);page.on('pageerror',e=>errors.push(e.message));await page.goto(base);await page.locator('.th-head').waitFor();
 const people=(await state(page)).data.members.filter(m=>m.status==='active');
 for(const person of people){
   await page.locator('#demo-persona').selectOption(person.id);
   await page.waitForFunction(({key,id})=>JSON.parse(localStorage.getItem(key))?.data.me===id,{key:storage,id:person.id});
   await page.evaluate(()=>location.hash='tasks');await page.locator('.th-head').waitFor();
   await page.locator('.th-scope-select').selectOption('authorized',{force:true});
   for(const period of ['all','today','week','month'])await check(person,'period '+period,async()=>{
     await page.locator('.th-period-select').selectOption(period,{force:true});
     const packet=await state(page),pref=packet.views.operating?.[person.id]||{};
     assert.deepEqual(await rows(page),scopedTasks(packet.data,person.id,{...pref,scope:'authorized',period}).map(t=>t.id).sort());
   });
   await page.locator('.th-period-select').selectOption('all',{force:true});
   for(const field of ['role','status','project']){
     await menu(page,field);
     const choices=await page.locator('[data-pop-root] [data-a="hubPick"]').evaluateAll(els=>els.map(e=>({value:e.dataset.v,label:e.querySelector('.trunc').textContent,count:Number(e.querySelector('.r').textContent)})));
     await page.keyboard.press('Escape');
     for(const item of choices)await check(person,field+' '+item.label,async()=>{
       await choose(page,field,item.value);
       assert.equal((await rows(page)).length,item.count);
     });
     await choose(page,field,field==='project'?'':'all');
   }
   const roleResults=results.filter(r=>r.role===person.id);
   console.log(person.title+' filters '+roleResults.filter(r=>r.status==='PASS').length+'/'+roleResults.length);
 }
 console.log(JSON.stringify(report(),null,2));
 if(process.env.ALT2_FILTER_REPORT)await fs.writeFile(process.env.ALT2_FILTER_REPORT,JSON.stringify({counts:report(),results},null,2));
 if(report().failed||errors.length)process.exitCode=1;
}finally{await browser.close();server.close();}
