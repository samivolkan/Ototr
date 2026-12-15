import {chromium} from "playwright";
import fs from "node:fs";
const b=await chromium.launch({executablePath:'/usr/bin/chromium'}),p=await b.newPage({viewport:{width:1440,height:930}});
await p.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:43824/')?route.continue():route.abort());
await p.goto('http://127.0.0.1:43824/isler/app/?demo=task');
p.setDefaultTimeout(2200);
await p.locator('.sitem').first().waitFor();
const snap=async n=>{await p.waitForTimeout(250);await p.screenshot({path:'../../../exact/micro'+n+'.png'}); console.log(n,(await p.locator('body').innerText()).slice(-230))}
await p.locator('.sitem[data-r=tasks]').first().click()
await p.locator('[data-a=newTask]:visible').last().click()
await snap(1);await p.keyboard.press('Escape')
await p.locator('[data-a=openTask]:visible').first().click()
await snap(2);await p.locator('[data-a=toggleDrawerAdvanced]').click();await snap(3)
await p.locator('#d-cmt').fill('@');await snap(4)
await b.close()
