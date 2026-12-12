import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';

const browser=await chromium.launch({channel:'msedge',headless:true});
try{
  const page=await browser.newPage({viewport:{width:1280,height:850}});
  page.setDefaultTimeout(9000);
  const picker=page.getByRole('combobox',{name:'Demo rolü'});
  const dialog=page.getByRole('dialog',{name:'Birimler arası işler'});
  const parent='Demo · Şube servis süreci '+randomUUID().slice(0,6);
  const child='Demo · Usta kontrolü '+randomUUID().slice(0,6);
  async function switchRole(label) {
    await picker.selectOption({label});
    await page.locator('.side').getByText(label,{exact:true}).waitFor();
  }
  async function openPanel() {
    await page.getByRole('button',{name:'Birimler arası işler'}).click();
    await dialog.getByLabel('Görev yönü').waitFor();
  }
  async function openTask(title) {
    await dialog.getByRole('button',{name:new RegExp(title)}).first().click();
    await dialog.getByRole('heading',{name:title,exact:true}).waitFor();
  }
  async function create(title,target,isChild=false) {
    await dialog.getByRole('button',{name:isChild?'Alt iş ata':'Yeni iş ata'}).click();
    await dialog.getByRole('checkbox',{name:new RegExp(target+' ·')}).check();
    await dialog.getByLabel('Görev başlığı').fill(title);
    await dialog.getByLabel('Beklenen sonuç ve açıklama').fill('Demo kontrolü tamamlanıp sonuç bildirilsin.');
    await dialog.getByLabel('Termin').fill('2030-01-30');
    await dialog.getByRole('button',{name:'Görevi ata'}).click();
    await dialog.getByRole('heading',{name:title,exact:true}).waitFor();
  }
  async function action(button,note) {
    await dialog.getByRole('button',{name:button,exact:true}).click();
    if(note)await dialog.locator('textarea[name="note"]').fill(note);
    await dialog.getByRole('button',{name:'İşlemi kaydet'}).click();
  }
  await page.goto('http://127.0.0.1:43825/hierarchy-demo/');
  await picker.waitFor();
  assert.equal(await picker.inputValue(),'gm');
  assert.equal(await page.locator('.topsearch + .hierarchy-demo-role').count(),1);
  assert.equal(await picker.locator('option').count(),15);
  await openPanel();
  await create(parent,'Şube Müdürü');

  await dialog.getByRole('button',{name:'Kapat',exact:true}).click();
  await switchRole('Şube Müdürü');
  await openPanel();
  await openTask(parent);
  await action('Kabul et');
  await create(child,'Ustalar',true);
  await dialog.getByRole('button',{name:'Kapat',exact:true}).click();

  await switchRole('Ustalar');
  await openPanel();
  await openTask(child);
  await action('Kabul et');
  await action('Sonucu teslim et','Kontrol tamamlandı. Demo sonuç kaydı hazır.');
  await dialog.getByText(/Onay bekliyor/).first().waitFor();
  await dialog.getByRole('button',{name:'Kapat',exact:true}).click();

  await switchRole('Şube Müdürü');
  await openPanel();
  await openTask(parent);
  await dialog.getByRole('button',{name:new RegExp(child)}).click();
  await action('Onayla ve kapat');
  await dialog.getByText(/Onaylandı ve kapandı/).waitFor();
  await dialog.getByRole('button',{name:'Listeye dön'}).click();
  await openTask(parent);
  await dialog.getByText('Alt işler · 0 açık / 1 toplam').waitFor();
  await action('Sonucu teslim et','Ustaların kontrolü tamamlandı. Alt işi inceledim ve kapattım.');
  await dialog.getByText(/Onay bekliyor/).first().waitFor();
  await dialog.getByRole('button',{name:'Kapat',exact:true}).click();

  await switchRole('Genel Müdür');
  await openPanel();
  await openTask(parent);
  await dialog.getByText('Alt işler · 0 açık / 1 toplam').waitFor();
  await dialog.getByText('Ustaların kontrolü tamamlandı. Alt işi inceledim ve kapattım.').waitFor();
  assert.equal(await dialog.getByRole('button',{name:new RegExp(child)}).count(),0);
  await action('Onayla ve kapat');
  await dialog.getByText(/Onaylandı ve kapandı/).waitFor();
  if(process.env.TASK2_HIERARCHY_SCREENSHOT)await page.screenshot({path:process.env.TASK2_HIERARCHY_SCREENSHOT});
  console.log('PASS: üst menüde on beş rol; Genel Müdür → Şube Müdürü → Ustalar → Şube Müdürü → Genel Müdür kapanışı.');
}finally{await browser.close();}
