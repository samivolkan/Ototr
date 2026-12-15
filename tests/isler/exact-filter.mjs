import {chromium} from "playwright";
import fs from "node:fs";
const b=await chromium.launch({executablePath:'/usr/bin/chromium'}),p=await b.newPage({viewport:{width:1440,height:930}});
await p.route('**/*',route=>route.request().url().startsWith('http://127.0.0.1:43824/')?route.continue():route.abort());
await p.goto('http://127.0.0.1:43824/isler/app/?demo=task');
p.setDefaultTimeout(2200);
await p.locator('.sitem').first().waitFor();
await p.locator('.sitem[data-r="tasks"]').first().click()
const snap=async n=>{await p.waitForTimeout(400);await p.screenshot({path:'../../../exact/flow-'+n+'.png'})}
await p.locator('[data-a=setViewMode][data-v=table]').click();await snap(1);
await p.locator('[data-pop=cols]').click();await snap(2);await p.keyboard.press('Escape');
await p.locator('[data-a=setViewMode][data-v=board]').click();await snap(3);
let col=p.locator('.bcol[data-drop-col=todo]').first(), cards=col.locator('.kcard'),query=p.locator('#vq-tasks')
let ids=await cards.locator('.key').allTextContents(); console.log(ids);
await query.fill(ids[0]);await snap(4); console.log(await cards.count());
await col.locator('[data-ctx=column]').click();await snap(5);
await p.locator('[data-a=colDoneAll]').click();await snap(6);await query.fill('');await snap(7);
console.log('after',await cards.count(),await p.locator('[data-drop-col=done] .key').allTextContents()); await b.close();
