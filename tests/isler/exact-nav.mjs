import {chromium} from "playwright";
import fs from "node:fs";
const b=await chromium.launch({executablePath:'/usr/bin/chromium'}),p=await b.newPage({viewport:{width:1440,height:930}});
await p.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:43824/')?route.continue():route.abort());
await p.goto('http://127.0.0.1:43824/isler/app/?demo=task');
p.setDefaultTimeout(2200);
await p.locator('.sitem').first().waitFor();
let arr=[]
async function check(l,k){
 try{
 if(!(await l.isVisible()))return
 let name=(await l.innerText()).split('\n')[0];
 await l.click(); await p.waitForTimeout(240);
 let a=await p.locator('body').innerText(), file='nav-'+k;
 await p.screenshot({path:'../../../exact/'+file+'.png'});
 let data=await p.locator('button:visible').evaluateAll(btn=>[btn.length,btn.filter(x=>!x.innerText.trim()&&!x.ariaLabel&&!x.title&&!x.getAttribute('aria-labelledby')).length])
 arr.push([file,name,...data,a.slice(0,1800)]); console.log(file,name,...data)
 }catch(e){console.log(k,e.message.slice(0,75))}
}
let routes=await p.locator('.sitem[data-r]').evaluateAll(items=>Array.from(new Set(items.map(x=>x.dataset.r))));
for(const r of routes){await check(p.locator('.sitem[data-r="'+r+'"]').first(),r);await p.keyboard.press('Escape')}
await p.locator('.sitem[data-r="tasks"]').first().click();
for(let r of ['filter','sort','group','cols','help','user','status','priority','assignee','due']){await check(p.locator('[data-pop="'+r+'"]:visible').first(),'pop-'+r);await p.keyboard.press('Escape')}
fs.writeFileSync('../../../exact-nav.json',JSON.stringify(arr));await b.close()
