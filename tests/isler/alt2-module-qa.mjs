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
 const current=(await state(page)).me;
 if(current!==id) {await page.locator('#demo-persona').selectOption(id);await page.waitForFunction(({k,id})=>JSON.parse(localStorage.getItem(k))?.data.me===id,{k:storage,id});}
 await page.evaluate(()=>location.hash='agent-center');
 await page.getByRole('heading',{name:'Ajan ve iş akışı merkezi'}).waitFor();
}
async function clickTask(page,id){
 await page.locator('.wf-row[data-id='+JSON.stringify(id)+']').click();
 await page.locator('.wf-detail[data-flow-task='+JSON.stringify(id)+']').waitFor();
}
async function act(page,name,note=''){
 const detail=page.locator('.wf-detail');
 if(note)await detail.locator('[data-flow-note]').fill(note);
 await detail.getByRole('button',{name,exact:true}).click();
}
try{
 const inventory=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});
 await inventory.goto(base+'#agent-center');
 await inventory.getByRole('button',{name:'Yeni iş akışı',exact:true}).click();
 const plans=await inventory.locator('select[name="plan"] option').evaluateAll(o=>o.map(e=>({id:e.value,label:e.textContent})));
 await inventory.close();
 for(const plan of plans) {
  const page=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});
  page.setDefaultTimeout(8000);
  page.on('pageerror',e=>errors.push(e.message));
  try {
   await page.goto(base+'#agent-center');
   await page.getByRole('button',{name:'Yeni iş akışı',exact:true}).click();
   await page.locator('select[name="plan"]').selectOption(plan.id);
   await page.locator('input[name="sourceRef"]').fill('QA-'+plan.id);
   await page.locator('textarea[name="summary"]').fill('Örnek kayıt; görev zinciri, kanıt ve bağımsız kapanış testi.');
   const owners=await page.locator('select[name="owner"]').evaluateAll(els=>els.map(e=>e.value));
   assert.ok(owners.length&&owners.every(Boolean));
   await page.getByRole('button',{name:'Akışı başlat',exact:true}).click();
   await page.locator('.wf-detail').waitFor();
   let id=await page.locator('.wf-detail').getAttribute('data-flow-task');
   for(let i=0;i<owners.length;i++){
    await persona(page,owners[i]);await clickTask(page,id);
    assert.equal(await page.locator('.wf-detail').getByRole('button',{name:'Onayla ve ilerlet',exact:true}).count(),0);
    await act(page,'Görevi kabul et');
    const isAgent=await page.locator('.wf-detail').getByRole('button',{name:'Demo ajan sonucunu gönder',exact:true}).count()>0;
    const submit=isAgent?'Demo ajan sonucunu gönder':'Teslimi onaya gönder';
    if(isAgent&&i===0){
      await act(page,'Ajan hatası kaydet','Sentetik kaynak zaman aşımı');
      await act(page,'Yeniden dene');
    }
    await act(page,submit,'Sentetik güncel teslim kanıtı '+(i+1));
    await persona(page,'demo-yonetici');await clickTask(page,id);
    if(i===0){
      await act(page,'Revizyon iste','Belge tarihi ve ek gerekçe gerekli.');
      await persona(page,owners[i]);await clickTask(page,id);
      await act(page,submit,'Düzeltme tamamlandı, güncel kanıt.');
      await persona(page,'demo-yonetici');await clickTask(page,id);
    }
    await act(page,'Onayla ve ilerlet','Bağımsız inceleme başarıyla tamamlandı.');
    id=await page.locator('.wf-detail').getAttribute('data-flow-task');
   }
   assert.equal(await page.locator('.wf-row .wf-done').count(),owners.length);
   await page.reload();await page.getByRole('heading',{name:'Ajan ve iş akışı merkezi'}).waitFor();
   assert.equal(await page.locator('.wf-row .wf-done').count(),owners.length);
   results.push({plan:plan.label,steps:owners.length,status:'PASS'});
   console.log(plan.label+' '+owners.length+' steps closed');
  }catch(e){results.push({plan:plan.label,status:'FAIL',error:String(e.message).slice(0,500)});console.log(plan.label+' FAIL '+String(e.message).slice(0,240));}
  finally{await page.close();}
 }
 console.log(JSON.stringify({results,errors},null,2));
 if(process.env.ALT2_MODULE_REPORT)await fs.writeFile(process.env.ALT2_MODULE_REPORT,JSON.stringify({results,errors},null,2));
 if(results.some(r=>r.status==='FAIL')||errors.length)process.exitCode=1;
}finally{await browser.close();server.close();}
