import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {operatingContext,scopedTasks,taskStage,overdue,istanbulDay,assignmentIssues} from '../../isler/gr8r/src/features/operations-context.mjs';
import {canReview,lifecycleBlockers,ensureLifecycle} from '../../isler/gr8r/src/features/task-lifecycle.mjs';
import {startFlow} from '../../isler/gr8r/src/features/workflow-engine.mjs';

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
const errors=[], network=[];
let accounts=0, clicks=0, details=0, nonempty=0, scopeChecks=0; const populatedKeys=new Set();
const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storage);
function expected(packet) {
 const d=packet.data, actor=d.members.find(p=>p.id===d.me), pref=packet.views?.operating?.[d.me]||{}, ctx=operatingContext(d,d.me,pref.profile);
 const tasks=scopedTasks(d,d.me,{...pref,profile:ctx.role,scope:pref.scope||ctx.scope});
 const open=tasks.filter(t=>taskStage(t)!=='closed'), manager=ctx.role!=='employee'&&actor.role!=='Guest', guest=actor.role==='Guest';
 const focus=manager||guest?open:open.filter(t=>t.assignee===d.me);
 const list={open:focus,today:focus.filter(t=>t.due===istanbulDay()),assigned:focus.filter(t=>taskStage(t)==='assigned'),review:focus.filter(t=>taskStage(t)==='review'),late:focus.filter(t=>overdue(t)),correction:focus.filter(t=>taskStage(t)==='correction'),closed:tasks.filter(t=>taskStage(t)==='closed'&&(manager||guest||t.assignee===d.me))};
 if(manager){list.mine=open.filter(t=>t.assignee===d.me);list.myReview=open.filter(t=>taskStage(t)==='review'&&t.reviewerId===d.me&&canReview(d,t,d.me));}else if(!guest)list.related=open;
 if(ctx.role==='executive')list.critical=open.filter(t=>['urgent','high'].includes(t.priority));
 if(ctx.role==='coordinator'){
  list.incoming=open.filter(t=>t.sourceType==='agent');
  list.agentPending=open.filter(t=>t.workflowMeta?.execution==='agent');
  list.evaluation=open.filter(t=>taskStage(t)==='evaluation');
  const issueIds=assignmentIssues(d,tasks).map(x=>x.task.id);
  list.blocked=open.filter(t=>issueIds.includes(t.id)||t.lifecycle&&lifecycleBlockers(d,t).length);
  list.escalated=open.filter(t=>(d.taskOperations?.escalations||[]).some(e=>e.state==='open'&&e.taskId===t.id));
 }
 return {list,ctx};
}
async function seedFixtures(page) {
 const packet=await read(page),d=packet.data,now=Date.now(),today=istanbulDay(now),yesterday=istanbulDay(now-86400000);
 const people=d.members.filter(p=>p.status==='active'&&p.role!=='Guest');
 const stages=['todo','progress','review','backlog','done'];
 for(const [index,person] of people.entries()){
  const context=operatingContext(d,person.id);
  const project=d.projects.find(p=>context.units.includes(p.team)&&p.members.includes(person.id))||d.projects.find(p=>p.members.includes(person.id))||d.projects[0];
  for(const [i,status] of (person.id==='demo-volkan'?[stages[index%stages.length],'todo','backlog']:[stages[index%stages.length],'todo']).entries()){
   const task={id:`home-qa-${index}-${i}`,key:`QA-HOME-${index}-${i}`,project:project.id,title:`Demo gösterge testi ${index}-${i}`,desc:'Yalnız geçici tarayıcı test kaydı',status,priority:i?'high':'urgent',assignee:person.id,creator:'demo-yonetici',reviewerId:person.id==='demo-yonetici'?'demo-coord':'demo-yonetici',due:i?today:yesterday,dueTime:'00:01',start:yesterday,labels:[],subtasks:[],attachments:[],deps:[],helpers:[],participants:[],observers:person.id==='demo-finance'?['demo-viewer']:[],estimate:null,recur:null,fav:false,order:d.tasks.length+1,created:now-3*86400000,updated:now,sourceType:i?'human':'agent',targetUnitId:project.team};
   ensureLifecycle(d,task,now-3*86400000);
   if(index%5===1&&i===0)task.lifecycle.stage='correction';
   d.tasks.push(task);
  }
 }
 // Exercise a genuine agent-execution step visible to the coordinator and its reviewer.
 startFlow(d,{plan:'franchise',sourceRef:'QA-HOME-AGENT',summary:'Geçici ajan göstergesi testi',origin:'agent',owners:['demo-volkan','demo-franchise','demo-finance','demo-volkan','demo-volkan','demo-worker'],reviewer:'demo-yonetici',observers:[]},'demo-yonetici',now);
 await page.evaluate(({storage,packet})=>localStorage.setItem(storage,JSON.stringify(packet)),{storage,packet});
 await page.reload();await page.locator('.alt2-home-dashboard').waitFor();
}
try {
 for(const mobile of [false,true]) {
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile,locale:'tr-TR',reducedMotion:'reduce'});
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/supabase\.co|\/api\/|\/functions\/v1\//.test(r.url()))network.push(r.url());});page.setDefaultTimeout(6000);
  await page.goto(url+'#home');await page.locator('.alt2-home-dashboard').waitFor();
  if(process.env.ALT2_HOME_FIXTURES==='1')await seedFixtures(page);
  const people=(await read(page)).data.members.filter(p=>p.status==='active');
  async function checkPerson(person) {
   await page.locator('#demo-persona').selectOption(person.id);
   try {await page.locator(`.alt2-home-dashboard[data-actor="${person.id}"]`).waitFor();} catch(e){console.log(await page.evaluate(()=>({hash:location.hash,role:document.querySelector("#demo-persona")?.value,root:document.querySelector(".alt2-home-dashboard")?.outerHTML.slice(0,250),keep:document.querySelector("#main-content")?.dataset.keep,body:document.querySelector("#main-content")?.innerText.slice(0,350)})),errors);throw e;}
   const packet=await read(page),{list,ctx}=expected(packet);
   const root=page.locator('.alt2-home-dashboard');assert.equal(await root.getAttribute('data-role'),ctx.role);
   const buttons=root.locator('[data-alt2-home-filter]');
   assert.deepEqual((await buttons.evaluateAll(nodes=>nodes.map(n=>n.dataset.alt2HomeFilter))).sort(),Object.keys(list).sort());
   for(const [key,items] of Object.entries(list)){
    const button=root.locator(`[data-alt2-home-filter="${key}"]`);
    assert.equal(Number(await button.locator('.v').innerText()),items.length,person.id+' '+key+' count');
    await button.click();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    assert.equal(await root.locator('[aria-pressed=true]').count(),1);
    const ids=await root.locator('.alt2-home-results [data-a=openTask]').evaluateAll(nodes=>nodes.map(n=>n.dataset.id).sort());
    assert.deepEqual(ids,items.map(t=>t.id).sort(),person.id+' '+key+' rows');
    assert.equal(Number(await root.locator('.alt2-home-results-header .badge').innerText()),items.length);
    assert.equal(await root.locator('.alt2-home-empty').count(),items.length?0:1);
        if(items.length){
     const firstId=ids[0],task=items.find(t=>t.id===firstId);
     assert.ok((await root.locator(`.alt2-home-task[data-id="${firstId}"]`).innerText()).includes(task.key));
     nonempty++;populatedKeys.add(key);
    }
    clicks++;
   }
   const first=Object.keys(list).find(key=>list[key].length);
   if(first){await root.locator(`[data-alt2-home-filter="${first}"]`).click();await root.locator('.alt2-home-task').first().click();const drawer=page.locator(mobile?'.mo-drawer':'.drawer');await drawer.waitFor();await drawer.locator('[data-a=closeDrawer]').click();details++;}
   assert.ok(await root.evaluate(el=>el.scrollWidth<=el.clientWidth+1),person.id+' overflow');
   accounts++;
   console.log(`${mobile?'Mobile':'Desktop'} ${person.id}: ${Object.keys(list).length} indicators PASS`);
  }
  for(const person of people)await checkPerson(person);
  await page.locator('#demo-persona').selectOption('demo-yonetici');await page.locator('.alt2-home-dashboard[data-actor=demo-yonetici]').waitFor();
  if(!mobile){await page.locator('[data-in=operatingProfile]').selectOption('administrator');await page.locator('.alt2-home-dashboard[data-role=administrator]').waitFor();const {list}=expected(await read(page));assert.equal(Number(await page.locator('[data-alt2-home-filter=open] .v').innerText()),list.open.length);await page.locator('[data-in=operatingProfile]').selectOption('executive');}
  for(const scope of ['mine','authorized']){
   await page.evaluate(()=>location.hash='tasks');await page.waitForFunction(()=>document.querySelector('#main-content')?.dataset.keep?.split(':')[1]==='tasks');
   await page.locator(mobile?'.mo-scope [data-in=operatingScope]':'.th-scope-select').selectOption(scope);
   await page.evaluate(()=>location.hash='home');await page.locator('.alt2-home-dashboard').waitFor();
   const {list}=expected(await read(page));assert.equal(Number(await page.locator('[data-alt2-home-filter=open] .v').innerText()),list.open.length);scopeChecks++;
  }
  if(process.env.ALT2_HOME_QA_SCREENSHOT)await page.screenshot({path:process.env.ALT2_HOME_QA_SCREENSHOT+(mobile?'-mobile.png':'-desktop.png'),fullPage:false,animations:'disabled'});
  await page.close();
 }
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
 if(process.env.ALT2_HOME_FIXTURES==='1')console.log('Populated indicators:',[...populatedKeys]);
 if(process.env.ALT2_HOME_FIXTURES==='1')for(const key of ['open','today','assigned','review','late','correction','mine','myReview','related','critical','incoming','agentPending','evaluation','blocked','escalated','closed'])assert.ok(populatedKeys.has(key),key+' fixture missing');
 console.log(JSON.stringify({accounts,clicks,nonempty,details,scopeChecks,populatedKeys:[...populatedKeys],errors,network}));
}finally{await browser.close();server.close();}
