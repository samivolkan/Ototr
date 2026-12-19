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

async function assertRow(group,selector,labels) {
  const result=await group.locator(selector).evaluateAll(items=>items.map(item=>{
    const rect=item.getBoundingClientRect();
    return {label:item.querySelector('dt,.label')?.textContent.trim(),top:Math.round(rect.top),left:rect.left,right:rect.right,height:rect.height};
  }));
  assert.deepEqual(result.map(item=>item.label),labels);
  assert.ok(result.every(item=>Math.abs(item.top-result[0].top)<=1),JSON.stringify(result));
  for(let i=1;i<result.length;i++)assert.ok(result[i].left>=result[i-1].right-1,JSON.stringify(result));
  return result;
}
async function openDetail(page,mobile=false) {
  await page.goto(url);
  await page.locator(mobile?'.mo-task-main':'.task-table .task-title').first().click();
  await page.locator('.drawer').waitFor();
}
async function openEdit(page,mobile=false) {
  await page.locator(mobile?'.drawer [data-a="ctxBtn"]':'.drawer-h [data-a="ctxBtn"]').click();
  await page.locator('[data-a="editTask"]').filter({hasText:/Düzenle|Edit/}).first().click();
  await page.locator('.task-form').waitFor();
}
async function editAndVerify(page,suffix) {
  const form=page.locator('.task-form');
  await form.locator('.alt2-form-fields').waitFor();
  const group=form.locator('.alt2-form-fields');
  await assertRow(group,':scope > .field',['Sorumlu','Durum','Öncelik','Bitiş tarihi']);
  const title=form.locator('#f-title');
  const original=await title.inputValue();
  const previous=await page.evaluate(({key,title})=>{
    const data=JSON.parse(localStorage.getItem(key)).data;
    const task=data.tasks.find(t=>t.title===title);
    return {due:task.due,assignee:task.assignee,next:data.members.find(m=>m.name==='OTOTR Yönetim Uzmanı').id};
  },{key,title:original});
  await group.locator('[data-pop="assignee"]').click();
  await page.locator('[data-pop-root] [data-v='+JSON.stringify(previous.next)+']').click();
  await group.locator('[data-pop="assignee"]').getByText('OTOTR Yönetim Uzmanı',{exact:true}).waitFor();
  await group.locator('[data-pop="assignee"]').click();
  await page.locator('[data-pop-root] [data-v='+JSON.stringify(previous.assignee)+']').click();
  await group.locator('[data-pop="date"][data-field="due"]').click();
  await page.locator('[data-pop-root]').getByText('Bir hafta sonra',{exact:true}).click();
  await group.locator('[data-pop="priority"]').click();

  const high=page.getByText('Yüksek',{exact:true}).first();
  await high.waitFor();
  await high.click();
  await form.locator('.alt2-form-fields [data-pop="priority"]').getByText('Yüksek',{exact:true}).waitFor();
  await title.fill(original+' '+suffix);
  await form.locator('#f-title').blur();
  await page.locator('#f-submit').click();
  await page.locator('.task-form').waitFor({state:'hidden'});
  await page.waitForFunction(({key,title,previous})=>JSON.parse(localStorage.getItem(key))?.data.tasks.some(t=>t.title===title&&t.priority==='high'&&t.due!==previous.due&&t.assignee===previous.assignee),{key,title:original+' '+suffix,previous});
}
try {
  const base=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});
  await base.route('**/compact-detail.js',route=>route.fulfill({contentType:'text/javascript',body:''}));
  await base.route('**/compact-detail.css',route=>route.fulfill({contentType:'text/css',body:''}));
  await openDetail(base);
  const oldDetail=Math.round((await base.locator('.drawer .kv').boundingBox()).height);
  await openEdit(base);
  const oldForm=Math.round((await base.locator('.task-form-main').boundingBox()).height)+Math.round((await base.locator('.task-form-extra').boundingBox()).height);
  await base.close();

  const desktop=await browser.newPage({viewport:{width:1440,height:900},locale:'tr-TR',reducedMotion:'reduce'});
  desktop.on('pageerror',error=>errors.push(error.message));
  await openDetail(desktop);
  const detail=desktop.locator('.alt2-task-fields');
  await detail.waitFor();
  await assertRow(detail,':scope > .alt2-primary-field',['Sorumlu','Durum','Öncelik','Son tarih']);
  const newDetail=Math.round((await detail.boundingBox()).height);
  assert.ok(newDetail<oldDetail*0.65);
  if(process.env.ALT2_DETAIL_SCREENSHOT)await desktop.screenshot({path:process.env.ALT2_DETAIL_SCREENSHOT,animations:'disabled'});
  await desktop.locator('.drawer [data-a="toggleDrawerAdvanced"]').click();
  await desktop.locator('.alt2-task-fields').getByText('Başlangıç tarihi',{exact:true}).waitFor();
  await assertRow(detail,':scope > .alt2-primary-field',['Sorumlu','Durum','Öncelik','Son tarih']);
  await openEdit(desktop);
  const newForm=Math.round((await desktop.locator('.alt2-form-fields').boundingBox()).height)+Math.round((await desktop.locator('.alt2-form-extra').boundingBox()).height);
  assert.ok(newForm<oldForm);
  if(process.env.ALT2_EDIT_SCREENSHOT)await desktop.screenshot({path:process.env.ALT2_EDIT_SCREENSHOT,animations:'disabled'});
  await editAndVerify(desktop,'Masaüstü QA');
  await desktop.close();

  const mobile=await browser.newPage({viewport:{width:390,height:844},locale:'tr-TR',isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  mobile.on('pageerror',error=>errors.push(error.message));
  await openDetail(mobile,true);
  const mobileFields=mobile.locator('.alt2-mobile-fields');
  await assertRow(mobileFields,':scope > div',['Sorumlu','Durum','Öncelik','Son tarih']);
  assert.ok(await mobileFields.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(process.env.ALT2_MOBILE_DETAIL_SCREENSHOT)await mobile.screenshot({path:process.env.ALT2_MOBILE_DETAIL_SCREENSHOT,animations:'disabled'});
  await openEdit(mobile,true);
  await mobile.locator('.alt2-form-fields').waitFor();
  assert.ok(await mobile.locator('.alt2-form-fields').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  if(process.env.ALT2_MOBILE_EDIT_SCREENSHOT)await mobile.screenshot({path:process.env.ALT2_MOBILE_EDIT_SCREENSHOT,animations:'disabled'});
  await editAndVerify(mobile,'Mobil QA');
  const narrow=await browser.newPage({viewport:{width:320,height:720},locale:'tr-TR',isMobile:true,hasTouch:true,reducedMotion:'reduce'});
  await openDetail(narrow,true);
  await assertRow(narrow.locator('.alt2-mobile-fields'),':scope > div',['Sorumlu','Durum','Öncelik','Son tarih']);
  await openEdit(narrow,true);
  await assertRow(narrow.locator('.alt2-form-fields'),':scope > .field',['Sorumlu','Durum','Öncelik','Bitiş tarihi']);
  assert.ok(await narrow.locator('.alt2-form-fields').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await narrow.close();
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({oldDetail,newDetail,oldForm,newForm,mobileDetail:Math.round((await mobileFields.boundingBox())?.height||0),errors}));
}finally{await browser.close();server.close();}
