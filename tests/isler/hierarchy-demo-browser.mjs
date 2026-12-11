import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const browser=await chromium.launch({channel:'msedge',headless:true});
try{
  const page=await browser.newPage({viewport:{width:1280,height:850}});
  page.setDefaultTimeout(8000);
  const enter=async label=>{
    await page.goto('http://127.0.0.1:43825/hierarchy-demo/');
    await page.getByRole('button',{name:label,exact:true}).click();
    await page.waitForURL('**/isler/app/');
    await page.locator('.side').getByText(label,{exact:true}).waitFor();
  };
  await enter('Şube Müdürü');
  await page.getByRole('button',{name:'Birimler arası işler'}).click();
  const dialog=page.getByRole('dialog',{name:'Birimler arası işler'});
  await dialog.getByRole('button',{name:'Yeni iş ata'}).click();
  await dialog.getByRole('checkbox',{name:/Ustalar/}).check();
  const title='Demo şube müdüründen ustalara '+randomUUID().slice(0,8);
  await dialog.getByLabel('Görev başlığı').fill(title);
  await dialog.getByLabel('Termin').fill('2030-01-30');
  await dialog.getByRole('button',{name:'Görevi ata'}).click();
  await dialog.getByRole('heading',{name:title}).waitFor();
  await enter('Ustalar');
  await page.getByRole('button',{name:'Birimler arası işler'}).click();
  await dialog.getByRole('button',{name:new RegExp(title)}).click();
  await dialog.getByRole('button',{name:'Kabul et'}).click();
  await dialog.getByRole('button',{name:'İşlemi kaydet'}).click();
  assert.match(await dialog.getByText('Sorumlu · Ustalar',{exact:true}).first().innerText(),/Ustalar/);
  console.log('PASS: Şube Müdürü atadı; aynı tarayıcıda Ustalar rolüne geçilip görev kabul edildi.');
}finally{await browser.close();}
