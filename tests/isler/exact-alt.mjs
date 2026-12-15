import {chromium} from "playwright";
import fs from "node:fs";
const b=await chromium.launch({executablePath:'/usr/bin/chromium'}),p=await b.newPage({viewport:{width:1440,height:930}});
await p.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:43824/')?route.continue():route.abort());
await p.goto('http://127.0.0.1:43824/isler/app/?demo=task');
p.setDefaultTimeout(2200);
await p.locator('.sitem').first().waitFor();
const click=async a=>p.locator('[data-a='+a+']:visible').first().click()
const shot=async name=>{await p.waitForTimeout(260);await p.screenshot({path:'../../../exact/'+name+'.png'});console.log(name,(await p.locator('body').innerText()).slice(-310))}
 
await click('demoWorkflows'); 
for(let [j,k] of ['franchise','finance','coord'].entries())await p.selectOption('#franchise-stage-'+j,'demo-'+k)
await p.click('[data-submit=demoFranchiseApplication] button'); 
await p.keyboard.press('Escape');await p.selectOption('#demo-persona','demo-franchise');
const id=await p.locator('[data-a=openTask]').filter({hasText:'Başvuru ön değerlendirmesi'}).first().getAttribute('data-id')
await p.locator('[data-a=toggleDone][data-id="'+id+'"]').first().click()
await shot('08-shortcut');await click('demoWorkflows');await shot('09-conflict')
await p.keyboard.press('Escape');await p.selectOption('#demo-persona','demo-finance');await click('demoWorkflows');await shot('10-finance');await b.close()
