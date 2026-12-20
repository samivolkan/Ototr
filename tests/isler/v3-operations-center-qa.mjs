import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {operatingContext,scopedTasks,taskStage,overdue,istanbulDay,assignmentIssues} from '../../isler/gr8r/src/features/operations-context.mjs';
import {canReview,lifecycleBlockers,ensureLifecycle} from '../../isler/gr8r/src/features/task-lifecycle.mjs';
import {startFlow} from '../../isler/gr8r/src/features/workflow-engine.mjs';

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
const errors=[], network=[];
let accounts=0, clicks=0, details=0, nonempty=0, scopeChecks=0; const populatedKeys=new Set();
const read=page=>page.evaluate(key=>JSON.parse(localStorage.getItem(key)),storage);
import {visibleTasks,intake,centerState,createSchedule,scanCenter,decision,caseTasks} from '../../isler/alt2/operations-center-core.mjs';
try {
for(const mobile of [false,true]){
 const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
 page.on('pageerror',e=>errors.push(e.message));await page.goto((process.env.ALT2_CENTER_URL||url)+'#home');
 await page.locator('.alt2-ops-entry').waitFor();
 const people=(await read(page)).data.members.filter(p=>p.status==='active');
 for(const person of people){
 await page.locator('#demo-persona').selectOption(person.id);
 await page.evaluate(()=>location.hash='home');
 await page.locator('.alt2-ops-entry').click();
 const center=page.locator('.alt2-operations-center[data-actor="'+person.id+'"]');await center.waitFor();
 for(const tab of ['summary','agents','recurring','alerts','performance','decisions']){
 await center.locator('[data-tab="'+tab+'"]').click();
 assert.equal(await center.locator('[aria-pressed=true]').first().getAttribute('data-tab'),tab);
 clicks++;
 }
 accounts++;
 console.log(mobile?'mobile':'desktop',person.id,'PASS');
 await page.evaluate(()=>location.hash='home');await page.locator('.alt2-ops-entry').waitFor();
 }
 if(!mobile){
 const d=(await read(page)).data,actor='demo-yonetici',branch=d.teams.find(t=>t.kind==='branch').id;
 for(const source of ['reviews','sales','complaints','finance','franchise','hr','legal','marketing','branch']){
 const p={source,reference:'QA-OPS-'+source,branch,priority:'high'};
 const r=intake(d,actor,p);assert.ok(caseTasks(d,r.record).length);assert.equal(intake(d,actor,p).duplicate,true);
 }
 for(const frequency of ['daily','weekly','monthly'])createSchedule(d,actor,{unit:'finance',frequency,title:'QA '+frequency});
 assert.equal(scanCenter(d,actor).generated,3);assert.equal(scanCenter(d,actor).generated,0);
 const c=centerState(d).cases[0];assert.ok(decision(d,actor,c.taskId,'QA karar').taskId);
 assert.ok(visibleTasks(d,actor).length);console.log('9 sources, 3 schedules, dedup and decision PASS');
 }
 await page.close();
}
assert.deepEqual(errors,[]);console.log(JSON.stringify({accounts,clicks,errors}));
}finally{await browser.close();server.close();}